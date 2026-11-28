import { useEffect, useState } from 'react';
import type { WeekView } from '../../api';
import { formatDayLong, formatDayShort, formatWeekTitle } from '../../lib/dates';
import { Duration } from '../common';
import { DayCell } from './DayCell';
import { EditableCell, type CellEditor } from './EditableCell';
import { EmployeeHeader } from './EmployeeHeader';
import type { WeekIndex } from './weekIndex';

/**
 * Grille salariés × jours, ordinateur (L08 §2). Un vrai <table> pour les lecteurs d'écran (§13).
 * Avec `editor`, les cases deviennent modifiables (L08 §4).
 */
/** "Absence mode": a click marks one day, a drag along one employee's row marks several days. */
export interface AbsencePicker {
  onPick: (employeeId: string, from: string, to: string) => void;
}

export function WeekGrid({ week, index, editor, absencePicker }: {
  week: WeekView; index: WeekIndex; editor?: CellEditor; absencePicker?: AbsencePicker;
}) {
  const days = week.week.days;
  // Drag in progress: one employee, from the day pressed to the day under the pointer.
  const [drag, setDrag] = useState<{ employeeId: string; anchor: string; current: string } | null>(null);
  useEffect(() => {
    if (!drag || !absencePicker) return;
    const finish = () => {
      const [from, to] = [drag.anchor, drag.current].sort();
      absencePicker.onPick(drag.employeeId, from!, to!);
      setDrag(null);
    };
    window.addEventListener('pointerup', finish, { once: true });
    return () => window.removeEventListener('pointerup', finish);
  }, [drag, absencePicker]);
  const inDrag = (employeeId: string, date: string) => {
    if (!drag || drag.employeeId !== employeeId) return false;
    const [from, to] = [drag.anchor, drag.current].sort();
    return from! <= date && date <= to!;
  };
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
                <td key={d.date} className={[d.holiday && 'holiday', (editor || absencePicker) && 'editable', inDrag(e.id, d.date) && 'picking'].filter(Boolean).join(' ') || undefined}>
                  {absencePicker ? (
                    <div
                      className="absence-pick"
                      role="button"
                      tabIndex={0}
                      aria-label={`Déclarer ${index.nameOf(e.id)} absent le ${formatDayLong(d.date)}`}
                      onPointerDown={(ev) => {
                        ev.preventDefault();
                        // Touch screens capture the pointer on the first cell: release it so the drag can cross cells.
                        ev.currentTarget.releasePointerCapture?.(ev.pointerId);
                        setDrag({ employeeId: e.id, anchor: d.date, current: d.date });
                      }}
                      onPointerEnter={() => drag?.employeeId === e.id && setDrag({ ...drag, current: d.date })}
                      onKeyDown={(ev) => {
                        if (ev.key !== 'Enter' && ev.key !== ' ') return;
                        ev.preventDefault();
                        absencePicker.onPick(e.id, d.date, d.date);
                      }}
                    >
                      <DayCell week={week} index={index} employeeId={e.id} homeDepartmentId={e.homeDepartmentId} date={d.date} />
                    </div>
                  ) : editor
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
