import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDayMonth, formatWeekTitle, isoWeekOf, shiftIsoWeek, todayInParis, weekStart, addDays } from '../lib/dates';

/** « ‹ Semaine 44 · 2026 › » + dates + « Cette semaine » ; Alt+← / Alt+→ (L08 §2.2). */
export function WeekNavigator({ isoWeek, hrefFor }: { isoWeek: string; hrefFor: (isoWeek: string) => string }) {
  const navigate = useNavigate();
  const current = isoWeekOf(todayInParis());
  const start = weekStart(isoWeek);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowLeft') navigate(hrefFor(shiftIsoWeek(isoWeek, -1)));
      if (e.key === 'ArrowRight') navigate(hrefFor(shiftIsoWeek(isoWeek, 1)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isoWeek, hrefFor, navigate]);

  return (
    <div className="week-nav">
      <Link className="btn btn-icon" to={hrefFor(shiftIsoWeek(isoWeek, -1))} aria-label="Semaine précédente" title="Semaine précédente (Alt+←)"><Chevron direction="left" /></Link>
      <div className="week-title">
        <strong>{formatWeekTitle(isoWeek)}</strong>
        <span className="small muted">{formatDayMonth(start)} → {formatDayMonth(addDays(start, 6))}</span>
      </div>
      <Link className="btn btn-icon" to={hrefFor(shiftIsoWeek(isoWeek, 1))} aria-label="Semaine suivante" title="Semaine suivante (Alt+→)"><Chevron direction="right" /></Link>
      {isoWeek !== current && <Link className="btn" to={hrefFor(current)}>Cette semaine</Link>}
    </div>
  );
}

/** Chevron dessiné : contrairement aux caractères ‹ ›, il reste centré quelle que soit la police. */
export function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d={direction === 'left' ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'}
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}
