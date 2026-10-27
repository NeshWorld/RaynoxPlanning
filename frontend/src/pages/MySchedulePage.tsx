import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { api, type MyScheduleWeek } from '../api';
import { DepartmentTag, Duration, ErrorState } from '../components/common';
import { WeekNavigator } from '../components/WeekNavigator';
import { formatDayShort, formatTimestamp, isoWeekOf, todayInParis } from '../lib/dates';
import { formatDuration } from '../lib/durations';
import { useAsync } from '../lib/useAsync';

/** « Mon planning » (L08 §8.3) : toujours la version PUBLIÉE (D-009). */
export function MySchedulePage() {
  const { isoWeek = isoWeekOf(todayInParis()) } = useParams();
  const [state, retry] = useAsync(() => api.getMySchedule(isoWeek), [isoWeek]);
  const hrefFor = useCallback((w: string) => `/mon-planning/${w}`, []);

  return (
    <section className="my-schedule">
      <h1>Mon planning</h1>
      <WeekNavigator isoWeek={isoWeek} hrefFor={hrefFor} />
      {state.status === 'loading' && <div className="skeleton" aria-label="Chargement" />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={retry} />}
      {state.status === 'success' && !state.data.hasEmployeeProfile && (
        <div className="empty-state"><p>Votre compte n’est pas relié à une fiche salarié.</p></div>
      )}
      {state.status === 'success' && state.data.weeks[0] && state.data.employee && (
        <WeekList week={state.data.weeks[0]} homeId={state.data.employee.homeDepartment.id} />
      )}
    </section>
  );
}

function WeekList({ week, homeId }: { week: MyScheduleWeek; homeId: string }) {
  const home = week.publicationStatus.find((p) => p.departmentId === homeId);
  if (!home?.published) {
    return <div className="empty-state"><p>Le planning de la semaine {Number(week.isoWeek.slice(6))} n’est pas encore publié.</p></div>;
  }
  const today = todayInParis();
  const { totals } = week;

  return (
    <>
      {home.publishedAt && <p className="small muted">Publié le {formatTimestamp(home.publishedAt)}</p>}
      <ul className="my-days">
        {week.days.map((d) => {
          const shifts = week.shifts.filter((s) => s.workDate === d.date).sort((a, b) => a.start.localeCompare(b.start));
          const absence = week.absences.find((a) => a.startDate <= d.date && d.date <= a.endDate);
          return (
            <li key={d.date} className={d.date === today ? 'today' : undefined}>
              <span className="my-day">
                {d.date === today && <span className="small">Aujourd’hui · </span>}
                {formatDayShort(d.date)}
                {d.holiday && <span className="pill">Férié</span>}
                {d.changedInLatestPublication && <span className="modified">modifié</span>}
              </span>
              <span className="my-shifts">
                {absence && <span className={`absence absence-${absence.kind.toLowerCase()}`}>{absence.kind === 'LEAVE' ? 'Congés' : 'Absent'}</span>}
                {shifts.length === 0 && !absence && <span className="muted">Repos</span>}
                {shifts.map((s) => (
                  <span key={s.id} className={`shift palette-${s.department.paletteColor} ${s.isReinforcement ? 'reinforcement' : ''} ${s.neutralized ? 'neutralized' : ''}`}>
                    <span className="time">{s.start}–{s.end}</span>
                    {s.isReinforcement && <DepartmentTag department={s.department} label={`Renfort · ${s.department.name}`} />}
                  </span>
                ))}
              </span>
              <span className="my-total">{d.workedMinutes > 0 && <Duration minutes={d.workedMinutes} />}</span>
            </li>
          );
        })}
      </ul>
      <p>
        Total semaine : <strong><Duration minutes={totals.workedMinutes} /></strong> · pauses <Duration minutes={totals.breakMinutes} />
        {totals.contractDeltaMinutes !== undefined && totals.weeklyContractMinutes !== undefined && (
          <span className="muted">
            {' '}· contrat {formatDuration(totals.weeklyContractMinutes)}
            {totals.contractDeltaMinutes === 0 ? ' (✓)' : ` (${totals.contractDeltaMinutes > 0 ? '+' : ''}${formatDuration(totals.contractDeltaMinutes)})`}
          </span>
        )}
      </p>
      {week.notes.map((n, i) => (
        <p key={i} className="small"><strong>Note du {formatDayShort(n.date)} :</strong> {n.body}</p>
      ))}
    </>
  );
}
