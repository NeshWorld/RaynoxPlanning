import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { api, ApiError, type Absence } from '../api';
import { useMe } from '../app/session';
import { ErrorState, PlanningStatus } from '../components/common';
import { DepartmentIcon } from '../components/DepartmentIcon';
import { AlertSummary } from '../components/planning/AlertSummary';
import { DayPanel } from '../components/planning/DayPanel';
import { DayView } from '../components/planning/DayView';
import { useDraftEditor } from '../components/planning/useDraftEditor';
import { WeekGrid } from '../components/planning/WeekGrid';
import { indexWeek } from '../components/planning/weekIndex';
import { WeekNavigator } from '../components/WeekNavigator';
import { formatDayShort, isoWeekOf, todayInParis } from '../lib/dates';
import { newIdempotencyKey } from './admin/shared';
import { useAsync } from '../lib/useAsync';
import { useIsPhone } from '../lib/useMediaQuery';

/** /planning → premier rayon accessible, semaine en cours. */
export function PlanningRedirect() {
  const me = useMe();
  const first = me.departments.filter((d) => d.level).sort((a, b) => a.sortOrder - b.sortOrder)[0];
  if (!first) return <Navigate to="/mon-planning" replace />;
  return <Navigate to={`/planning/${first.id}/${isoWeekOf(todayInParis())}`} replace />;
}

/** /planning/:departmentId/:isoWeek — l'URL reflète la semaine (L08 §2.2). */
export function PlanningPage() {
  const me = useMe();
  const { departmentId = '', isoWeek = '' } = useParams();
  const [search, setSearch] = useSearchParams();
  const isPhone = useIsPhone();
  const teamView = search.get('vue') === 'equipe'; // « Voir ce que voit l'équipe » (mode=published)
  const accessible = me.departments.filter((d) => d.level).sort((a, b) => a.sortOrder - b.sortOrder);
  const currentDept = accessible.find((d) => d.id === departmentId);

  const [state, retry, replaceWeek] = useAsync(
    () => api.getWeek(departmentId, isoWeek, teamView ? 'published' : undefined),
    [departmentId, isoWeek, teamView],
  );
  const serverWeek = state.status === 'success' ? state.data : state.status === 'loading' ? state.previous : undefined;
  const isEditor = serverWeek?.permissions.canEdit ?? false;
  // Édition : ordinateur seulement, sur le brouillon (L08 §8 : le téléphone consulte).
  const editable = isEditor && !isPhone && !teamView && serverWeek?.mode === 'DRAFT' && state.status === 'success';
  const editor = useDraftEditor(serverWeek, editable, replaceWeek);
  const week = editor.displayWeek;
  const index = useMemo(() => week && indexWeek(week, me.departments), [week, me.departments]);
  const hrefFor = useCallback((w: string) => `/planning/${departmentId}/${w}`, [departmentId]);
  // ---------- Absence in one click (D-012): button in the day panel (A) and "absence mode" (C) ----------
  const canDeclare = editable && (serverWeek?.permissions.canManageAbsences ?? false);
  const [absenceMode, setAbsenceMode] = useState(false);
  const [absenceNotice, setAbsenceNotice] = useState<{ text: string; absenceId?: string } | null>(null);
  // Leave the mode only when declaring becomes impossible, not during the reload that follows each absence.
  const mayDeclare = isEditor && !isPhone && !teamView && (serverWeek?.permissions.canManageAbsences ?? false);
  useEffect(() => { if (!mayDeclare) setAbsenceMode(false); }, [mayDeclare]);
  useEffect(() => {
    if (!absenceMode) return;
    const leave = (e: KeyboardEvent) => e.key === 'Escape' && setAbsenceMode(false);
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [absenceMode]);
  const declareAbsence = useCallback(async (employeeId: string, from: string, to: string) => {
    const name = index?.nameOf(employeeId) ?? 'Le salarié';
    const when = from === to ? formatDayShort(from) : `${formatDayShort(from)} → ${formatDayShort(to)}`;
    try {
      const absence = await api.createAbsence({ employeeId, kind: 'ABSENT', startDate: from, endDate: to }, newIdempotencyKey());
      retry(); // the server recomputes neutralized shifts and alerts; unsaved edits stay on screen
      setAbsenceNotice({ text: `${name} noté absent : ${when}. Ses créneaux ne sont plus comptés.`, absenceId: absence.id });
    } catch (err) {
      setAbsenceNotice({ text: err instanceof ApiError ? err.message : 'Le serveur ne répond pas. Réessayez.' });
    }
  }, [index, retry]);
  const undoAbsence = async (absenceId: string) => {
    try {
      await api.deleteAbsence(absenceId);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) { setAbsenceNotice({ text: 'Annulation impossible pour le moment.' }); return; }
    }
    retry();
    setAbsenceNotice({ text: 'Absence annulée.' });
  };
  const removeAbsence = async (absence: Absence) => {
    const name = index?.nameOf(absence.employeeId) ?? 'Le salarié';
    const label = absence.kind === 'LEAVE' ? 'les congés' : 'l’absence';
    // Several days: the whole absence goes, so say which days before doing it.
    if (absence.startDate !== absence.endDate) {
      const days = `du ${formatDayShort(absence.startDate)} au ${formatDayShort(absence.endDate)}`;
      if (!window.confirm(`Retirer ${label} de ${name} ${days} ? Tous ces jours seront retirés.`)) return;
    }
    try {
      await api.deleteAbsence(absence.id);
    } catch (err) {
      // 404: already gone (another tab, a double click). The reload below shows the truth.
      if (!(err instanceof ApiError && err.status === 404)) {
        setAbsenceNotice({ text: err instanceof ApiError ? err.message : 'Le serveur ne répond pas. Réessayez.' });
        return;
      }
    }
    retry();
    const done = absence.kind === 'LEAVE' ? 'Congés retirés' : 'Absence retirée';
    setAbsenceNotice({ text: `${done} pour ${name}. Ses créneaux comptent de nouveau.` });
  };

  const toggleTeamView = () => {
    if (editor.changeCount > 0 && !window.confirm('Vos modifications non sauvegardées seront perdues. Continuer ?')) return;
    setSearch(teamView ? {} : { vue: 'equipe' });
  };

  return (
    <section className="planning">
      <div className="toolbar">
        <WeekNavigator isoWeek={isoWeek} hrefFor={hrefFor} />
        {accessible.length > 1 && (isPhone ? (
          // Téléphone : pas de survol possible, donc un menu « Rayons » avec les noms en toutes lettres.
          <details key={departmentId} className="dept-menu">
            <summary className={`btn palette-${currentDept?.paletteColor ?? 'neutral'}`}>
              <span className="dept-tint"><DepartmentIcon name={currentDept?.icon} size={24} /></span>
              {currentDept?.name ?? 'Rayons'}
              <span aria-hidden="true">▾</span>
            </summary>
            <nav aria-label="Rayons">
              {accessible.map((d) => (
                <Link
                  key={d.id}
                  to={`/planning/${d.id}/${isoWeek}`}
                  className={`palette-${d.paletteColor} ${d.id === departmentId ? 'active' : ''}`}
                  aria-current={d.id === departmentId ? 'page' : undefined}
                >
                  <span className="dept-tint"><DepartmentIcon name={d.icon} size={24} /></span>
                  {d.name}
                  {d.level === 'READ' && <span className="small muted"> · lecture</span>}
                </Link>
              ))}
            </nav>
          </details>
        ) : (
          // Ordinateur : une icône par rayon, le nom apparaît au survol (et pour les lecteurs d'écran).
          <nav className="dept-icons" aria-label="Rayons">
            {accessible.map((d) => {
              const label = d.level === 'READ' ? `${d.name} (lecture seule)` : d.name;
              return (
                <Link
                  key={d.id}
                  to={`/planning/${d.id}/${isoWeek}`}
                  className={`palette-${d.paletteColor} ${d.id === departmentId ? 'active' : ''}`}
                  aria-current={d.id === departmentId ? 'page' : undefined}
                  aria-label={label}
                  data-tooltip={label}
                >
                  <DepartmentIcon name={d.icon} size={32} />
                </Link>
              );
            })}
          </nav>
        ))}
        {week && (
          <div className="toolbar-status">
            <PlanningStatus week={week} />
            {isEditor && week.planning.lastPublication && (
              <button className="link" onClick={toggleTeamView}>
                {teamView ? 'Revenir au brouillon' : 'Voir ce que voit l’équipe'}
              </button>
            )}
            {editor.changeCount > 0 && (
              <span className="unsaved-count">● {editor.changeCount} modification{editor.changeCount > 1 ? 's' : ''} non sauvegardée{editor.changeCount > 1 ? 's' : ''}</span>
            )}
          </div>
        )}
        {isEditor && !isPhone && !teamView && (
          <div className="toolbar-actions">
            {canDeclare && (
              <button
                className={`btn ${absenceMode ? 'btn-primary' : ''}`}
                aria-pressed={absenceMode}
                onClick={() => { setAbsenceMode((on) => !on); editor.closePanel(); }}
                title="Cliquer un jour, ou glisser sur plusieurs jours d’un même salarié (Échap pour sortir)"
              >
                {absenceMode ? 'Terminer les absences' : 'Absence'}
              </button>
            )}
            {editable && <EditHelp />}
            <button className="btn" onClick={editor.undo} disabled={!editor.canUndo} title="Annuler (Ctrl+Z)" aria-label="Annuler la dernière modification">↶ Annuler</button>
            <button className="btn" onClick={() => void editor.save()} disabled={editor.changeCount === 0 || editor.saving} title="Ctrl+S">
              {editor.saving ? 'Sauvegarde…' : 'Sauvegarder'}
            </button>
            <button className="btn btn-primary" disabled title="Publication : étape suivante">Publier…</button>
          </div>
        )}
      </div>

      {teamView && <p className="info-banner">Vous voyez la version publiée, telle que l’équipe la voit.</p>}
      {editor.saveError != null && (
        <div className="save-error" role="alert">
          <span>
            <strong>Non sauvegardé.</strong>{' '}
            {editor.saveError instanceof ApiError ? editor.saveError.message : 'Le serveur ne répond pas. Vos modifications sont toujours à l’écran.'}
          </span>
          {!(editor.saveError instanceof ApiError) && <button className="btn" onClick={() => void editor.save()}>Réessayer</button>}
        </div>
      )}
      {state.status === 'loading' && !week && <div className="skeleton" aria-label="Chargement du planning" />}
      {state.status === 'error' && (
        <ErrorState error={state.error} onRetry={retry}>
          <Link className="btn" to="/">Revenir à mon planning</Link>
        </ErrorState>
      )}
      {week && index && state.status !== 'error' && (
        <div aria-busy={state.status === 'loading'}>
          <AlertSummary week={week} index={index} />
          {week.planning.state === 'NEVER_SAVED' && (
            <p className="info-banner">Aucun créneau pour la {`semaine ${Number(isoWeek.slice(6))}`}.</p>
          )}
          {week.planning.state === 'NOT_PUBLISHED' ? (
            <div className="empty-state"><p>Le planning de la semaine {Number(isoWeek.slice(6))} n’est pas encore publié.</p></div>
          ) : isPhone ? (
            <DayView key={week.week.isoWeek} week={week} index={index} />
          ) : (
            <div className={editor.selected ? 'grid-with-panel' : undefined}>
              {absenceMode && (
                <p className="info-banner absence-mode-hint" role="status">
                  <strong>Mode absence.</strong> Cliquez sur le jour où le salarié sera absent, ou glissez sur plusieurs jours de sa ligne. Échap pour terminer.
                </p>
              )}
              <WeekGrid
                week={week}
                index={index}
                absencePicker={absenceMode ? { onPick: (id, from, to) => void declareAbsence(id, from, to) } : undefined}
                editor={editable ? {
                  selectedKey: editor.selectedKey,
                  unsaved: editor.unsaved,
                  onOpen: editor.select,
                  onReplace: editor.replace,
                  onMove: editor.move,
                } : undefined}
              />
              {editable && editor.selected && (
                <DayPanel
                  employeeId={editor.selected.employeeId}
                  date={editor.selected.date}
                  shifts={editor.shifts.filter((s) => s.employeeId === editor.selected!.employeeId && s.workDate === editor.selected!.date)}
                  index={index}
                  breakMinutesPerHour={week.settings.breakMinutesPerHour}
                  onChange={editor.changeTime}
                  onDelete={editor.remove}
                  onAdd={() => editor.add(editor.selected!.employeeId, editor.selected!.date)}
                  onClose={editor.closePanel}
                  onDeclareAbsent={canDeclare ? () => void declareAbsence(editor.selected!.employeeId, editor.selected!.date, editor.selected!.date) : undefined}
                  onRemoveAbsence={canDeclare ? (a) => void removeAbsence(a) : undefined}
                />
              )}
            </div>
          )}
        </div>
      )}
      {absenceNotice && (
        <div className="toast" role="status">
          {absenceNotice.text}
          {absenceNotice.absenceId && <button className="link" onClick={() => void undoAbsence(absenceNotice.absenceId!)}>Annuler</button>}
          <button className="btn-quiet toast-close" onClick={() => setAbsenceNotice(null)} aria-label="Fermer le message">×</button>
        </div>
      )}
      {editor.toast && (
        <div className="toast" role="status">
          {editor.toast.text}
          {editor.toast.undo && <button className="link" onClick={editor.undo}>Annuler</button>}
          <button className="btn-quiet toast-close" onClick={editor.dismissToast} aria-label="Fermer le message">×</button>
        </div>
      )}
    </section>
  );
}

/** Editing tips, behind a small button: a native popover (closes on outside click or Escape). */
function EditHelp() {
  return (
    <>
      <button className="btn help-trigger" popoverTarget="edit-help" aria-label="Astuces pour modifier le planning">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z"
            fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Astuces
      </button>
      <div id="edit-help" popover="auto" className="edit-help-pop">
        <strong>Astuces</strong>
        <ul>
          <li><b>Clic</b> sur une case : détail du jour</li>
          <li><b>Double-clic</b> : saisie rapide <kbd>9-12 16-20</kbd></li>
          <li><b>Glisser</b> un créneau : le déplacer (<kbd>Ctrl</kbd> : copier)</li>
          <li><kbd>Suppr</kbd> : vider la case</li>
          <li><kbd>Ctrl+Z</kbd> : annuler</li>
          <li><kbd>Ctrl+S</kbd> : sauvegarder</li>
        </ul>
      </div>
    </>
  );
}
