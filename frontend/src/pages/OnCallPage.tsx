import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type OnCallMonth, type OnCallPerson, type OnCallSlot } from '../api';
import { ErrorState } from '../components/common';
import { Chevron } from '../components/WeekNavigator';
import { formatDayShort, todayInParis } from '../lib/dates';
import { useAsync } from '../lib/useAsync';

// Permanences du magasin (L11 F-8) : un responsable le matin, un l'après-midi.
// Tout le monde consulte ; seule la personne qui a le droit « gérer les permanences » modifie.

const monthTitle = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** « 2026-11 » décalé de `delta` mois. */
function shiftMonth(month: string, delta: number): string {
  const [y = 2026, m = 1] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function OnCallPage() {
  const current = todayInParis().slice(0, 7);
  const { month = current } = useParams();
  const [state, retry, replace] = useAsync(() => api.getOnCallMonth(month), [month]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const shown = state.status === 'success' ? state.data : state.status === 'loading' ? state.previous : undefined;

  async function assign(date: string, slot: OnCallSlot, userId: string | null) {
    setSaveError(null);
    try {
      replace(await api.setOnCall(date, slot, userId));
    } catch {
      setSaveError('La permanence n’a pas été enregistrée. Réessayez.');
    }
  }

  return (
    <section className="on-call">
      <h1>Permanences</h1>
      <div className="week-nav">
        <Link className="btn btn-icon" to={`/permanences/${shiftMonth(month, -1)}`} aria-label="Mois précédent"><Chevron direction="left" /></Link>
        <div className="week-title"><strong className="capitalize">{monthTitle.format(new Date(`${month}-01T00:00:00Z`))}</strong></div>
        <Link className="btn btn-icon" to={`/permanences/${shiftMonth(month, 1)}`} aria-label="Mois suivant"><Chevron direction="right" /></Link>
        {month !== current && <Link className="btn" to={`/permanences/${current}`}>Ce mois-ci</Link>}
      </div>
      <p className="small muted">Matin : habituellement 6 h – 14 h · Après-midi : 14 h – 20 h</p>
      {saveError && <div className="save-error" role="alert">{saveError}</div>}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={retry} />}
      {!shown && state.status === 'loading' && <div className="skeleton" aria-label="Chargement" />}
      {shown && <MonthList data={shown} onAssign={assign} />}
    </section>
  );
}

function MonthList({ data, onAssign }: { data: OnCallMonth; onAssign: (date: string, slot: OnCallSlot, userId: string | null) => void }) {
  const today = todayInParis();
  return (
    // Sur téléphone, les listes déroulantes de l'éditeur peuvent dépasser : la table défile seule.
    <div className="on-call-scroll">
    <table className="on-call-table">
      <thead>
        <tr><th scope="col">Jour</th><th scope="col">Matin</th><th scope="col">Après-midi</th><th scope="col" className="on-call-absent-col">Responsables absents</th></tr>
      </thead>
      <tbody>
        {data.days.map((d) => (
          <tr key={d.date} className={d.date === today ? 'today' : undefined}>
            <th scope="row">
              {d.date === today && <span className="small">Aujourd’hui · </span>}
              {formatDayShort(d.date)}
              {d.holiday && <span className="pill" title={d.holiday.label}>Férié</span>}
              {/* Sur téléphone, la colonne « Responsables absents » est masquée : on l'affiche ici. */}
              {d.absentManagers.length > 0 && (
                <span className="on-call-absent-inline">
                  {d.absentManagers.map((a) => `${a.displayName} (${a.kind === 'LEAVE' ? 'congés' : 'absent'})`).join(', ')}
                </span>
              )}
            </th>
            {(['MORNING', 'AFTERNOON'] as const).map((slot) => {
              const person = slot === 'MORNING' ? d.morning : d.afternoon;
              // Alerte NON bloquante : la personne de permanence est en congés ou absente ce jour-là.
              const away = person && d.absentManagers.find((a) => a.userId === person.userId);
              return (
                <td key={slot} className={away ? 'on-call-conflict' : undefined}>
                  {data.canEdit && data.candidates ? (
                    <SlotSelect
                      label={`${slot === 'MORNING' ? 'Matin' : 'Après-midi'} du ${formatDayShort(d.date)}`}
                      value={person}
                      candidates={data.candidates}
                      onChange={(id) => onAssign(d.date, slot, id)}
                    />
                  ) : person ? (
                    person.displayName
                  ) : (
                    <span className="to-fill">à pourvoir</span>
                  )}
                  {away && (
                    <span className="on-call-warning" role="note">
                      <span aria-hidden="true">⚠ </span>{away.kind === 'LEAVE' ? 'en congés' : 'absent'} ce jour-là
                    </span>
                  )}
                </td>
              );
            })}
            <td className="on-call-absent-col">
              <div className="on-call-absent">
              {d.absentManagers.map((a) => (
                <span key={a.userId} className={`absence absence-${a.kind.toLowerCase()}`}>
                  {a.displayName} · {a.kind === 'LEAVE' ? 'congés' : 'absent'}
                </span>
              ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function SlotSelect({ label, value, candidates, onChange }: {
  label: string; value: OnCallPerson | null; candidates: OnCallPerson[]; onChange: (userId: string | null) => void;
}) {
  return (
    <select
      className={value ? undefined : 'to-fill'}
      aria-label={label}
      value={value?.userId ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">— à pourvoir</option>
      {candidates.map((p) => <option key={p.userId} value={p.userId}>{p.displayName}</option>)}
    </select>
  );
}
