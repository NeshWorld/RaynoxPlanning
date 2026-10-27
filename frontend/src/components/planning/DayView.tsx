import { useState } from 'react';
import type { WeekView } from '../../api';
import { formatDayLong, parseDate } from '../../lib/dates';
import { DayCell } from './DayCell';
import type { WeekIndex } from './weekIndex';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Vue « Jour » sur téléphone (L08 §8.2) : la même réponse que la grille, filtrée par jour. */
export function DayView({ week, index }: { week: WeekView; index: WeekIndex }) {
  const days = week.week.days;
  const today = week.settings.today;
  const [selected, setSelected] = useState(days.some((d) => d.date === today) ? today : days[0]!.date);
  const day = days.find((d) => d.date === selected)!;

  const working = week.employees.filter(
    (e) => index.shiftsOn(e.id, selected).length > 0 || index.externalOn(e.id, selected).length > 0,
  );
  const absent = week.employees.filter((e) => index.absenceOn(e.id, selected));
  const resting = week.employees.filter((e) => !working.includes(e) && !absent.includes(e));

  return (
    <div className="day-view">
      <div className="day-strip" role="tablist" aria-label="Jours de la semaine">
        {days.map((d, i) => (
          <button
            key={d.date}
            role="tab"
            aria-selected={d.date === selected}
            className={d.date === selected ? 'selected' : undefined}
            onClick={() => setSelected(d.date)}
          >
            <span>{LETTERS[i]}</span>
            <strong>{parseDate(d.date).getUTCDate()}</strong>
            {d.holiday ? <span className="small">férié</span> : index.notesOn(d.date).length > 0 ? <span className="small">note</span> : <span className="small">&nbsp;</span>}
          </button>
        ))}
      </div>

      <h2 className="day-title">{formatDayLong(selected)}</h2>
      {day.holiday && <p className="pill">Férié · {day.holiday.label}</p>}
      {index.notesOn(selected).map((n) => (
        <details key={n.id} className="note-pop phone">
          <summary className="pill">{n.scope === 'STORE' ? 'Note du magasin' : 'Note du jour'}</summary>
          <p>{n.body}</p>
        </details>
      ))}

      <p className="small muted">{week.department.name} · {working.length} présent{working.length > 1 ? 's' : ''}</p>
      {working.map((e) => (
        <article key={e.id} className="day-card">
          <strong>{e.displayName}</strong>
          <DayCell week={week} index={index} employeeId={e.id} homeDepartmentId={e.homeDepartmentId} date={selected} />
        </article>
      ))}
      {absent.length > 0 && (
        <p className="small">
          <strong>Absents :</strong>{' '}
          {absent.map((e) => `${e.displayName} (${index.absenceOn(e.id, selected)!.kind === 'LEAVE' ? 'congés' : 'absent'})`).join(', ')}
        </p>
      )}
      {resting.length > 0 && (
        <p className="small muted"><strong>Repos ce jour :</strong> {resting.map((e) => e.displayName).join(', ')}</p>
      )}
    </div>
  );
}
