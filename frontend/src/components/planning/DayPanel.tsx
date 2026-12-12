import { useEffect, useRef } from 'react';
import type { Absence, Shift } from '../../api';
import { formatDayLong, formatDayShort } from '../../lib/dates';
import { shiftMinutes } from '../../lib/durations';
import { Duration } from '../common';
import type { WeekIndex } from './weekIndex';

interface Props {
  employeeId: string;
  date: string;
  shifts: Shift[];
  index: WeekIndex;
  breakMinutesPerHour: number;
  onChange: (id: string, field: 'start' | 'end', value: string) => void;
  onDelete: (id: string) => void;
  onAdd: () => void;
  onClose: () => void;
  /** Present when the user may manage absences: "the employee just called in". */
  onDeclareAbsent?: () => void;
  /** Present when the user may manage absences: undo an absence entered by mistake. */
  onRemoveAbsence?: (absence: Absence) => void;
}

/** Panneau « journée » (L08 §3.4, option A) : les créneaux d'un salarié pour un jour. */
export function DayPanel({ employeeId, date, shifts, index, breakMinutesPerHour, onChange, onDelete, onAdd, onClose, onDeclareAbsent, onRemoveAbsence }: Props) {
  const panel = useRef<HTMLElement>(null);
  const name = index.nameOf(employeeId);
  const absence = index.absenceOn(employeeId, date);
  const sorted = [...shifts].sort((a, b) => a.start.localeCompare(b.start));
  const valid = sorted.filter((s) => s.end > s.start);
  const worked = absence ? 0 : valid.reduce((t, s) => t + shiftMinutes(s.start, s.end, false), 0);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input, button')?.focus();
  }, [employeeId, date]);

  const problem = (s: Shift, i: number) => {
    if (s.end <= s.start) return 'La fin doit être après le début.';
    const previous = sorted[i - 1];
    if (previous && s.start < previous.end) return `Chevauche ${previous.start}–${previous.end}.`;
    return null;
  };

  return (
    <aside
      ref={panel}
      className="day-panel"
      aria-label={`Journée de ${name}`}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header className="day-panel-head">
        <div>
          <strong>{name}</strong>
          <div className="day-title small muted">{formatDayLong(date)}</div>
        </div>
        <button className="btn btn-quiet btn-icon" onClick={onClose} aria-label="Fermer le panneau">×</button>
      </header>

      {!absence && onDeclareAbsent && (
        <button className="btn absent-today" onClick={onDeclareAbsent}>
          Absent ce jour
          <span className="small muted">le salarié a prévenu qu’il ne viendra pas</span>
        </button>
      )}
      {absence && (
        <p className="info-banner small">
          {absence.kind === 'LEAVE' ? 'En congés' : 'Absent'} ce jour : un créneau sera affiché mais pas compté.
        </p>
      )}
      {absence && onRemoveAbsence && (
        <button className="btn" onClick={() => onRemoveAbsence(absence)}>
          {absence.kind === 'LEAVE' ? 'Retirer les congés' : 'Retirer l’absence'}
          {absence.startDate !== absence.endDate && ` (${formatDayShort(absence.startDate)} → ${formatDayShort(absence.endDate)})`}
        </button>
      )}

      {sorted.length === 0 && <p className="muted">Repos : aucun créneau.</p>}
      <ul className="panel-shifts">
        {sorted.map((s, i) => {
          const error = problem(s, i);
          return (
            <li key={s.id} className={error ? 'has-error' : undefined}>
              <label>
                <span className="small muted">Début</span>
                <input type="time" step={300} value={s.start} required onChange={(e) => e.target.value && onChange(s.id, 'start', e.target.value)} />
              </label>
              <label>
                <span className="small muted">Fin</span>
                <input type="time" step={300} value={s.end} required onChange={(e) => e.target.value && onChange(s.id, 'end', e.target.value)} />
              </label>
              <button className="btn btn-quiet" onClick={() => onDelete(s.id)} aria-label={`Supprimer le créneau ${s.start}–${s.end}`}>
                Supprimer
              </button>
              {error && <span className="field-error" role="alert">{error}</span>}
            </li>
          );
        })}
      </ul>

      <button className="btn" onClick={onAdd}>+ Ajouter un créneau</button>

      <p className="day-panel-total">
        Total du jour : <strong><Duration minutes={worked} /></strong>
        {' · '}pause <Duration minutes={Math.floor(worked / 60) * breakMinutesPerHour} />
      </p>
      <p className="small muted">Les modifications s’affichent tout de suite. Elles ne sont enregistrées qu’avec « Sauvegarder ».</p>
    </aside>
  );
}
