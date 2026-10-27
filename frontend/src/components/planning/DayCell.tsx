import type { WeekView } from '../../api';
import { alertLong, alertShort, isCellAlert } from '../../lib/alertText';
import { formatDayLong } from '../../lib/dates';
import { formatDuration, timeToMinutes } from '../../lib/durations';
import { Duration } from '../common';
import type { WeekIndex } from './weekIndex';

interface Props {
  week: WeekView;
  index: WeekIndex;
  employeeId: string;
  homeDepartmentId: string;
  date: string;
}

/** Cellule jour (L08 §2.4) : alertes, créneaux, coupure, renforts, pied « 7 h · pause 21 min ». */
export function DayCell({ week, index, employeeId, homeDepartmentId, date }: Props) {
  const absence = index.absenceOn(employeeId, date);
  const shifts = index.shiftsOn(employeeId, date);
  const external = index.externalOn(employeeId, date);
  const alerts = index.alertsOn(employeeId, date).filter(isCellAlert);
  const day = week.employees.find((e) => e.id === employeeId)?.days.find((d) => d.date === date);
  const name = index.nameOf(employeeId);
  const planningDept = week.department;

  if (!absence && shifts.length === 0 && external.length === 0) {
    return <span className="cell-empty" aria-label={`${name}, ${formatDayLong(date)} : repos`}>—</span>;
  }

  return (
    <div className="cell">
      <span className="sr-only">{name}, {formatDayLong(date)} :</span>
      {absence && (
        <span className={`absence absence-${absence.kind.toLowerCase()}`}>
          {absence.kind === 'LEAVE' ? 'Congés' : 'Absent'}
        </span>
      )}
      {alerts.map((a, i) => (
        <span key={i} className={`alert-badge ${a.severity === 'INFO' ? 'info' : ''} ${a.code === 'SHORT_NOTICE_CHANGE' ? 'clock' : ''}`} title={alertLong(a, name)}>
          <span aria-hidden="true">{a.code === 'SHORT_NOTICE_CHANGE' ? '◷' : a.severity === 'INFO' ? 'ⓘ' : '⚠'}</span> {alertShort(a)}
          <span className="sr-only">. {alertLong(a, name)}</span>
        </span>
      ))}
      {shifts.map((s, i) => {
        const previous = shifts[i - 1];
        const gap = previous ? timeToMinutes(s.start) - timeToMinutes(previous.end) : 0;
        const reinforcement = planningDept.id !== homeDepartmentId;
        return (
          <div key={s.id}>
            {gap > 0 && <span className="split">✂ coupure {formatDuration(gap)}</span>}
            <div className={`shift palette-${planningDept.paletteColor} ${reinforcement ? 'reinforcement' : ''} ${s.neutralized ? 'neutralized' : ''}`}>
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
