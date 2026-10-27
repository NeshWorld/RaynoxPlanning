import type { WeekEmployee } from '../../api';
import { formatDuration } from '../../lib/durations';
import { DepartmentTag, Duration } from '../common';
import type { WeekIndex } from './weekIndex';

/** Colonne salarié (L08 §2.3) : nom, rayon, contrat, totaux, écart. Les champs absents ne s'affichent pas. */
export function EmployeeHeader({ employee, index }: { employee: WeekEmployee; index: WeekIndex }) {
  const home = index.department(employee.homeDepartmentId);
  const warnings = index.alertsOf(employee.id).filter((a) => a.severity === 'WARNING').length;
  const { totals } = employee;

  return (
    <div className="emp">
      <div className="emp-name">
        <strong>{employee.displayName}</strong>
        {warnings > 0 && (
          <span className="alert-count" title={`${warnings} alerte(s)`}>
            <span aria-hidden="true">⚠</span> {warnings}
            <span className="sr-only"> alerte{warnings > 1 ? 's' : ''}</span>
          </span>
        )}
      </div>
      <div className="small">
        {home && <DepartmentTag department={home} />}
        {employee.membership === 'REINFORCEMENT_ONLY' && <span className="shift-tag"> · renfort</span>}
        {employee.weeklyContractMinutes !== undefined && (
          <span className="muted"> · contrat {formatDuration(employee.weeklyContractMinutes)}</span>
        )}
      </div>
      <div className="small muted">
        {totals.workedMinutes !== undefined ? (
          <>Planifié <strong className="text"><Duration minutes={totals.workedMinutes} /></strong></>
        ) : (
          <>Ce rayon <strong className="text"><Duration minutes={totals.workedMinutesThisDepartment} /></strong></>
        )}
        {' · '}pauses <Duration minutes={totals.breakMinutes} />
        {totals.contractDeltaStatus === 'NOT_COMPUTED_ABSENCE' && <> · congés / absence cette semaine</>}
        {totals.contractDeltaMinutes !== undefined && <ContractDelta minutes={totals.contractDeltaMinutes} />}
      </div>
    </div>
  );
}

function ContractDelta({ minutes }: { minutes: number }) {
  if (minutes === 0) return <span className="ok"> · ✓ = contrat</span>;
  if (minutes > 0) return <span className="alert-badge inline"> <span aria-hidden="true">⚠</span> +{formatDuration(minutes)}</span>;
  return <span> · {formatDuration(minutes)}</span>;
}
