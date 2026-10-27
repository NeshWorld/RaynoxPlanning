import { useCallback, useMemo } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useMe } from '../app/session';
import { ErrorState, PlanningStatus } from '../components/common';
import { AlertSummary } from '../components/planning/AlertSummary';
import { DayView } from '../components/planning/DayView';
import { WeekGrid } from '../components/planning/WeekGrid';
import { indexWeek } from '../components/planning/weekIndex';
import { WeekNavigator } from '../components/WeekNavigator';
import { isoWeekOf, todayInParis } from '../lib/dates';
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

  const [state, retry] = useAsync(
    () => api.getWeek(departmentId, isoWeek, teamView ? 'published' : undefined),
    [departmentId, isoWeek, teamView],
  );
  const week = state.status === 'success' ? state.data : state.status === 'loading' ? state.previous : undefined;
  const index = useMemo(() => week && indexWeek(week, me.departments), [week, me.departments]);
  const hrefFor = useCallback((w: string) => `/planning/${departmentId}/${w}`, [departmentId]);

  const isEditor = week?.permissions.canEdit ?? false;

  return (
    <section className="planning">
      <div className="toolbar">
        <WeekNavigator isoWeek={isoWeek} hrefFor={hrefFor} />
        {accessible.length > 1 && (
          <nav className="dept-tabs" aria-label="Rayons">
            {accessible.map((d) => (
              <Link
                key={d.id}
                to={`/planning/${d.id}/${isoWeek}`}
                className={`palette-${d.paletteColor} ${d.id === departmentId ? 'active' : ''}`}
                aria-current={d.id === departmentId ? 'page' : undefined}
              >
                <span className="dot" aria-hidden="true" />
                {d.name}
                {d.level === 'READ' && <span className="small muted"> · lecture</span>}
              </Link>
            ))}
          </nav>
        )}
        {week && (
          <div className="toolbar-status">
            <PlanningStatus week={week} />
            {isEditor && week.planning.lastPublication && (
              <button className="link" onClick={() => setSearch(teamView ? {} : { vue: 'equipe' })}>
                {teamView ? 'Revenir au brouillon' : 'Voir ce que voit l’équipe'}
              </button>
            )}
          </div>
        )}
        {isEditor && !isPhone && !teamView && (
          <div className="toolbar-actions">
            <button className="btn" disabled title="Édition : phase 3">Sauvegarder</button>
            <button className="btn btn-primary" disabled title="Édition : phase 3">Publier…</button>
          </div>
        )}
      </div>

      {teamView && <p className="info-banner">Vous voyez la version publiée, telle que l’équipe la voit.</p>}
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
            <WeekGrid week={week} index={index} />
          )}
        </div>
      )}
    </section>
  );
}
