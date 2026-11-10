import type { WeekView } from '../../api';
import { formatDayShort, formatWeekTitle } from '../../lib/dates';
import { Duration } from '../common';
import { DayCell } from './DayCell';
import { EditableCell, type CellEditor } from './EditableCell';
import { EmployeeHeader } from './EmployeeHeader';
import type { WeekIndex } from './weekIndex';

/**
 * Grille salariés × jours, ordinateur (L08 §2). Un vrai <table> pour les lecteurs d'écran (§13).
 * Avec `editor`, les cases deviennent modifiables (L08 §4).
 */
export function WeekGrid({ week, index, editor }: { week: WeekView; index: WeekIndex; editor?: CellEditor }) {
  const days = week.week.days;
  if (week.employees.length === 0) {
    return <div className="empty-state"><p>Aucun salarié rattaché à ce rayon.</p></div>;
  }
  return (
    <div className="grid-scroll">
      <table className="week-grid">
        <caption className="sr-only">
          Planning {week.department.name}, {formatWeekTitle(week.week.isoWeek)}
        </caption>
        <thead>
          <tr>
            <th scope="col" className="emp-col">Salarié</th>
            {days.map((d) => (
              <th scope="col" key={d.date} className={d.holiday ? 'holiday' : undefined}>
                <span className="day-label">{formatDayShort(d.date)}</span>
                {d.holiday && <span className="pill">Férié · {d.holiday.label}</span>}
                {index.notesOn(d.date).map((n) => (
                  <details key={n.id} className="note-pop">
                    <summary className="pill">{n.scope === 'STORE' ? 'Note magasin' : 'Note'}</summary>
                    <p>{n.body}</p>
                  </details>
                ))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {week.employees.map((e) => (
            <tr key={e.id}>
              <th scope="row" className="emp-col">
                <EmployeeHeader employee={e} index={index} />
              </th>
              {days.map((d) => (
                <td key={d.date} className={[d.holiday && 'holiday', editor && 'editable'].filter(Boolean).join(' ') || undefined}>
                  {editor
                    ? <EditableCell week={week} index={index} employeeId={e.id} homeDepartmentId={e.homeDepartmentId} date={d.date} editor={editor} />
                    : <DayCell week={week} index={index} employeeId={e.id} homeDepartmentId={e.homeDepartmentId} date={d.date} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="emp-col">Total du jour · ce rayon</th>
            {days.map((d) => {
              const worked = week.employees.reduce((s, e) => s + (e.days.find((x) => x.date === d.date)?.workedMinutes ?? 0), 0);
              const present = week.employees.filter((e) => (e.days.find((x) => x.date === d.date)?.workedMinutes ?? 0) > 0).length;
              return (
                <td key={d.date}>
                  <strong><Duration minutes={worked} /></strong>
                  <span className="small muted"> · {present} pers.</span>
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
