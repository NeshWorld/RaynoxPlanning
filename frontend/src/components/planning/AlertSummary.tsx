import type { WeekView } from '../../api';
import { alertLong } from '../../lib/alertText';
import type { WeekIndex } from './weekIndex';

/** Barre récapitulative des alertes, non bloquantes (L08 §6). Court délai en tête (D-022). */
export function AlertSummary({ week, index }: { week: WeekView; index: WeekIndex }) {
  const warnings = week.alerts.filter((a) => a.severity === 'WARNING');
  if (warnings.length === 0) return null;
  const shortNotice = warnings.filter((a) => a.code === 'SHORT_NOTICE_CHANGE');
  const others = warnings.filter((a) => a.code !== 'SHORT_NOTICE_CHANGE');

  return (
    <details className="alert-summary">
      <summary>
        <span aria-hidden="true">⚠</span> {warnings.length} alerte{warnings.length > 1 ? 's' : ''} à vérifier (non bloquantes)
        <span className="toggle-hint" aria-hidden="true" />
      </summary>
      {shortNotice.length > 0 && (
        <>
          <h3>Changements à court délai (moins de {week.settings.shortNoticeDays} jours)</h3>
          <ul>{shortNotice.map((a, i) => <li key={i}>{alertLong(a, index.nameOf(a.employeeId))}</li>)}</ul>
        </>
      )}
      {others.length > 0 && (
        <ul>{others.map((a, i) => <li key={i}>{alertLong(a, index.nameOf(a.employeeId))}</li>)}</ul>
      )}
    </details>
  );
}
