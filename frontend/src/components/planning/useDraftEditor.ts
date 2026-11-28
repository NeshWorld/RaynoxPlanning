import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Shift, type WeekView } from '../../api';
import { shiftMinutes } from '../../lib/durations';
import { minutesToTime, type TimeRange } from '../../lib/quickEntry';
import { formatDayLong } from '../../lib/dates';
import { dayKey, diffChanges, makeShift, moveShift, newTempId, replaceDay, unsavedDays, withLocalShifts } from './localDraft';

interface HistoryEntry {
  shifts: Shift[];
  /** Deux modifications de suite avec la même étiquette n'en font qu'une dans « Annuler ». */
  mergeKey?: string;
}

export interface Toast {
  text: string;
  undo: boolean;
}

/**
 * Édition locale du brouillon d'une semaine (L08 §4 et §5) : modifications immédiates,
 * annulation (Ctrl+Z), puis envoi par lot avec « Sauvegarder » (Ctrl+S).
 */
export function useDraftEditor(
  serverWeek: WeekView | undefined,
  enabled: boolean,
  onSaved: (week: WeekView) => void,
) {
  const [local, setLocal] = useState<Shift[] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selected, setSelected] = useState<{ employeeId: string; date: string } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  // Même clé pour un réessai de la même sauvegarde ; nouvelle clé dès que l'écran change (contrats §4.3).
  const idempotencyKey = useRef<string | null>(null);

  // Another week, another mode, or a saved draft (new version): start again from the server.
  // A same-version refresh (an absence just declared) keeps the unsaved edits on screen.
  const draftKey = serverWeek
    ? `${serverWeek.department.id}|${serverWeek.week.isoWeek}|${serverWeek.mode}|${serverWeek.planning.draftVersion ?? 0}`
    : '';
  useEffect(() => {
    setLocal(null);
    setHistory([]);
    setSaveError(null);
    idempotencyKey.current = null;
  }, [draftKey]);
  useEffect(() => {
    if (!enabled) setSelected(null);
  }, [enabled]);

  const serverShifts = serverWeek?.shifts ?? [];
  const shifts = local ?? serverShifts;
  const changes = useMemo(() => diffChanges(serverShifts, shifts), [serverShifts, shifts]);
  const changeCount = changes.create.length + changes.update.length + changes.delete.length;
  const unsaved = useMemo(() => unsavedDays(serverShifts, shifts), [serverShifts, shifts]);
  const displayWeek = serverWeek && local ? withLocalShifts(serverWeek, local) : serverWeek;

  const apply = useCallback((next: Shift[], mergeKey?: string) => {
    setHistory((h) => (mergeKey && h.at(-1)?.mergeKey === mergeKey ? h : [...h, { shifts, mergeKey }]));
    setLocal(next);
    setSaveError(null);
    idempotencyKey.current = null;
  }, [shifts]);

  const undo = useCallback(() => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory((h) => h.slice(0, -1));
    setLocal(previous.shifts);
    setToast(null);
    idempotencyKey.current = null;
  }, [history]);

  const replace = (employeeId: string, date: string, ranges: TimeRange[]) => {
    const before = shifts.filter((s) => s.employeeId === employeeId && s.workDate === date).length;
    apply(replaceDay(shifts, employeeId, date, ranges));
    if (before > 0 && ranges.length === 0) setToast({ text: 'Journée vidée.', undo: true });
  };

  const changeTime = (id: string, field: 'start' | 'end', value: string) =>
    apply(
      shifts.map((s) => (s.id === id ? { ...s, [field]: value, workedMinutes: shiftMinutes(field === 'start' ? value : s.start, field === 'end' ? value : s.end, false) } : s)),
      `${id}|${field}`,
    );

  const remove = (id: string) => {
    apply(shifts.filter((s) => s.id !== id));
    setToast({ text: 'Créneau supprimé.', undo: true });
  };

  const move = (shiftId: string, employeeId: string, date: string, copy: boolean) => {
    const next = moveShift(shifts, shiftId, employeeId, date, copy);
    if (next === shifts) return;
    apply(next);
    setToast({ text: `Créneau ${copy ? 'copié' : 'déplacé'} au ${formatDayLong(date)}.`, undo: true });
  };

  /** Nouveau créneau : 09:00–17:00 un jour vide, sinon 2 h après la fin du dernier (si la journée le permet). */
  const add = (employeeId: string, date: string) => {
    const day = shifts.filter((s) => s.employeeId === employeeId && s.workDate === date);
    const lastEnd = Math.max(0, ...day.map((s) => shiftMinutes('00:00', s.end, false)));
    const start = day.length === 0 ? 9 * 60 : Math.min(lastEnd + 60, 21 * 60);
    const end = day.length === 0 ? 17 * 60 : Math.min(start + 120, 23 * 60 + 55);
    apply([...shifts, makeShift(newTempId(), employeeId, date, { start: minutesToTime(start), end: minutesToTime(end) })]);
  };

  const save = useCallback(async () => {
    if (!serverWeek || changeCount === 0 || saving) return;
    idempotencyKey.current ??= crypto.randomUUID();
    setSaving(true);
    setSaveError(null);
    try {
      const response = await api.saveDraft(
        serverWeek.department.id,
        serverWeek.week.isoWeek,
        { expectedDraftVersion: serverWeek.planning.draftVersion ?? 0, changes },
        idempotencyKey.current,
      );
      onSaved(response.week);
      const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
      setToast({ text: `Sauvegardé à ${time}.`, undo: false });
    } catch (error) {
      setSaveError(error); // les modifications restent à l'écran (L08 §5.2)
    } finally {
      setSaving(false);
    }
  }, [serverWeek, changeCount, saving, changes, onSaved]);

  // Raccourcis : Ctrl+S (sauvegarder), Ctrl+Z (annuler) hors des champs de saisie.
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') { e.preventDefault(); void save(); }
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (key === 'z' && !e.shiftKey && !inField) { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, save, undo]);

  // Message éphémère : 8 s pour pouvoir annuler (L08 §4 « Supprimer »), 3 s sinon.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 8_000 : 3_000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Modifications non sauvegardées : avertir avant de quitter la page ou de suivre un lien.
  useEffect(() => {
    if (changeCount === 0) return;
    const message = `Vous avez ${changeCount} modification(s) non sauvegardée(s). Quitter sans sauvegarder ?`;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]');
      if (link && !window.confirm(message)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [changeCount]);

  return {
    displayWeek,
    shifts,
    changeCount,
    unsaved,
    canUndo: history.length > 0,
    selected,
    select: (employeeId: string, date: string) => setSelected({ employeeId, date }),
    closePanel: () => setSelected(null),
    selectedKey: selected ? dayKey(selected.employeeId, selected.date) : null,
    replace, changeTime, remove, add, move, undo, save,
    saving, saveError, toast, dismissToast: () => setToast(null),
  };
}
