import type { DragEvent } from 'react';
import type { Shift, WeekView } from '../../api';
import { alertExplain, alertLong, alertShort, isCellAlert } from '../../lib/alertText';
import { formatDayLong } from '../../lib/dates';
import { formatDuration, timeToMinutes } from '../../lib/durations';
import { Duration } from '../common';
import type { WeekIndex } from './weekIndex';

/** Alerts that describe a real conflict (two places at once, work during an absence), not a mere warning. */
const CONFLICT_CODES = new Set(['SHIFT_OVERLAP_OTHER_DEPARTMENT', 'SHIFT_DURING_ABSENCE', 'EMPLOYEE_INACTIVE_SHIFT']);

interface Props {
  week: WeekView;
  index: WeekIndex;
  employeeId: string;
  homeDepartmentId: string;
  date: string;
  /** En édition : les créneaux du rayon se prennent à la souris pour les glisser (L08 §4). */
  onShiftDragStart?: (e: DragEvent, shift: Shift) => void;
}

// Un toucher ou un clic ailleurs referme la bulle d'alerte ouverte (le clic sur une alerte,
// lui, ne remonte pas jusqu'ici : voir stopPropagation plus bas).
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.alert-pop[open]').forEach((d) => {
    if (!d.contains(e.target as Node)) d.removeAttribute('open');
  });
});

/** Cellule jour (L08 §2.4) : alertes, créneaux, coupure, renforts, pied « 7 h · pause 21 min ». */
export function DayCell({ week, index, employeeId, homeDepartmentId, date, onShiftDragStart }: Props) {
  const absence = index.absenceOn(employeeId, date);
  const shifts = index.shiftsOn(employeeId, date);
  const external = index.externalOn(employeeId, date);
  const alerts = index.alertsOn(employeeId, date).filter(isCellAlert);
  // Display only: the "calm" look tints a cell that holds a real conflict (see styles/calm.css).
  const hasConflict = alerts.some((a) => CONFLICT_CODES.has(a.code));
  const day = week.employees.find((e) => e.id === employeeId)?.days.find((d) => d.date === date);
  const name = index.nameOf(employeeId);
  const planningDept = week.department;

  if (!absence && shifts.length === 0 && external.length === 0) {
    return <span className="cell-empty" aria-label={`${name}, ${formatDayLong(date)} : repos`}>—</span>;
  }

  return (
    <div className={hasConflict ? 'cell has-conflict' : 'cell'}>
      <span className="sr-only">{name}, {formatDayLong(date)} :</span>
      {absence && (
        <span className={`absence absence-${absence.kind.toLowerCase()}`}>
          {absence.kind === 'LEAVE' ? 'Congés' : 'Absent'}
        </span>
      )}
      {alerts.map((a, i) => {
        const explain = alertExplain(a);
        return (
          // Clic sur l'alerte → détail. Le clic et les touches ne remontent pas à la case
          // (sinon ils ouvriraient aussi le panneau ou la saisie rapide).
          // name commun : le navigateur n'en laisse qu'une ouverte à la fois (accordéon exclusif).
          <details key={i} name="alerte" className="alert-pop" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <summary className={`alert-badge ${a.severity === 'INFO' ? 'info' : ''} ${CONFLICT_CODES.has(a.code) ? 'conflict' : ''} ${a.code === 'SHORT_NOTICE_CHANGE' ? 'clock' : ''}`}>
              <span aria-hidden="true">{a.code === 'SHORT_NOTICE_CHANGE' ? '◷' : a.severity === 'INFO' ? 'ⓘ' : '⚠'}</span> {alertShort(a)}
            </summary>
            <div className="alert-pop-body" role="note">
              <p><strong>{alertLong(a, name)}</strong></p>
              <p>{explain.why}</p>
              <p><span className="muted">Que faire ?</span> {explain.todo}</p>
              <p className="small muted">Alerte non bloquante : vous pouvez sauvegarder et publier quand même.</p>
            </div>
          </details>
        );
      })}
      {shifts.map((s, i) => {
        const previous = shifts[i - 1];
        const gap = previous ? timeToMinutes(s.start) - timeToMinutes(previous.end) : 0;
        const reinforcement = planningDept.id !== homeDepartmentId;
        return (
          <div key={s.id}>
            {gap > 0 && <span className="split">✂ coupure {formatDuration(gap)}</span>}
            <div
              className={`shift palette-${planningDept.paletteColor} ${reinforcement ? 'reinforcement' : ''} ${s.neutralized ? 'neutralized' : ''}`}
              draggable={onShiftDragStart ? true : undefined}
              onDragStart={onShiftDragStart && ((e) => onShiftDragStart(e, s))}
              title={onShiftDragStart ? 'Glisser vers un autre jour ou un autre salarié (Ctrl : copier)' : undefined}
            >
              <span className="time">{s.start}–{s.end}</span>
              {reinforcement && <span className="shift-tag">Renfort</span>}
              {s.neutralized && <span className="shift-tag">non compté</span>}
            </div>
          </div>
        );
      })}
      {external.map((x, i) => {
        const dept = index.department(x.departmentId);
        return (
          <div key={`x${i}`} className={`shift external palette-${dept?.paletteColor ?? 'neutral'}`}>
            <span className="time">{x.start}–{x.end}</span>
            <span className="shift-tag">{x.kind === 'OUTGOING_REINFORCEMENT' ? 'Renfort' : 'Autre rayon'} · {dept?.name ?? 'autre rayon'}</span>
          </div>
        );
      })}
      {index.isChanged(employeeId, date) && <span className="modified">modifié</span>}
      {day && day.workedMinutes > 0 && (
        <span className="cell-foot">
          <strong><Duration minutes={day.workedMinutes} /></strong> · pause <Duration minutes={day.breakMinutes} />
        </span>
      )}
    </div>
  );
}
