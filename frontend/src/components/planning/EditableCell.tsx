import { useEffect, useRef, useState } from 'react';
import type { WeekView } from '../../api';
import { formatDayLong } from '../../lib/dates';
import { formatQuickEntry, parseQuickEntry, type TimeRange } from '../../lib/quickEntry';
import { DayCell } from './DayCell';
import type { WeekIndex } from './weekIndex';

export interface CellEditor {
  selectedKey: string | null;
  unsaved: Set<string>;
  onOpen: (employeeId: string, date: string) => void;
  onReplace: (employeeId: string, date: string, ranges: TimeRange[]) => void;
  onMove: (shiftId: string, employeeId: string, date: string, copy: boolean) => void;
}

/** Type de donnée du glisser-déposer : seuls nos créneaux sont acceptés par les cases. */
const SHIFT_DRAG = 'application/x-raynox-shift';

interface Props {
  week: WeekView;
  index: WeekIndex;
  employeeId: string;
  homeDepartmentId: string;
  date: string;
  editor: CellEditor;
}

/**
 * Case modifiable de la grille (L08 §4) :
 * clic ou Espace → panneau journée ; double-clic, Entrée ou un chiffre → saisie rapide « 9-12 16-20 » ;
 * Suppr → vider la journée (annulable) ; glisser un créneau → le déplacer (Ctrl : le copier).
 */
export function EditableCell({ week, index, employeeId, homeDepartmentId, date, editor }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const cell = useRef<HTMLDivElement>(null);
  const key = `${employeeId}|${date}`;
  const current = formatQuickEntry(index.shiftsOn(employeeId, date));
  const label = `${index.nameOf(employeeId)}, ${formatDayLong(date)}`;

  const stopTyping = () => {
    setTyping(null);
    setError(null);
  };
  // Après la saisie, le focus revient sur la case pour enchaîner au clavier.
  const wasTyping = useRef(false);
  useEffect(() => {
    if (wasTyping.current && typing === null) cell.current?.focus();
    wasTyping.current = typing !== null;
  }, [typing]);

  if (typing !== null) {
    const submit = () => {
      const result = parseQuickEntry(typing);
      if (!result.ok) return setError(result.error);
      if (typing.trim() !== current) editor.onReplace(employeeId, date, result.ranges);
      stopTyping();
    };
    return (
      <div className="quick-entry">
        <input
          autoFocus
          aria-label={`Horaires de ${label}`}
          aria-invalid={error ? true : undefined}
          value={typing}
          placeholder="9-12 16-20"
          onChange={(e) => { setTyping(e.target.value); setError(null); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              // IME (Japanese, Chinese...): Enter confirms a character, it must not submit.
              // keyCode 229 covers Safari, where isComposing is already false here.
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
              submit();
            }
            if (e.key === 'Escape') { e.preventDefault(); stopTyping(); }
          }}
          onBlur={stopTyping}
        />
        {error
          ? <span className="field-error" role="alert">{error}</span>
          : <span className="small muted">Entrée : valider · Échap : annuler</span>}
      </div>
    );
  }

  return (
    <div
      ref={cell}
      role="button"
      tabIndex={0}
      aria-label={`${label}. Entrée pour saisir les horaires, Espace pour le détail.`}
      className={`cell-edit ${editor.selectedKey === key ? 'selected' : ''} ${dropping ? 'drop-target' : ''}`}
      onClick={() => editor.onOpen(employeeId, date)}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(SHIFT_DRAG)) return;
        e.preventDefault(); // autorise le dépôt ici
        e.dataTransfer.dropEffect = e.ctrlKey || e.metaKey ? 'copy' : 'move';
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        const shiftId = e.dataTransfer.getData(SHIFT_DRAG);
        setDropping(false);
        if (!shiftId) return;
        e.preventDefault();
        editor.onMove(shiftId, employeeId, date, e.ctrlKey || e.metaKey);
      }}
      onDoubleClick={() => setTyping(current)}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); setTyping(current); }
        else if (e.key === ' ') { e.preventDefault(); editor.onOpen(employeeId, date); }
        else if (/^\d$/.test(e.key)) { e.preventDefault(); setTyping(e.key); }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && current) { e.preventDefault(); editor.onReplace(employeeId, date, []); }
      }}
    >
      <DayCell
        week={week} index={index} employeeId={employeeId} homeDepartmentId={homeDepartmentId} date={date}
        onShiftDragStart={(e, shift) => {
          e.dataTransfer.setData(SHIFT_DRAG, shift.id);
          e.dataTransfer.effectAllowed = 'copyMove';
        }}
      />
      {editor.unsaved.has(key) && <span className="unsaved-dot" title="Modification non sauvegardée">● non sauvegardé</span>}
    </div>
  );
}
