import { useState } from 'react';
import { api, type StoreOpeningDay } from '../../api';
import { ErrorState } from '../../components/common';
import { formatDayLong } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';
import { errorText, SuccessNotice } from './shared';

/** Hours suggested when a closed day is switched to open; the administrator adjusts them. */
const DEFAULT_HOURS = { opensAt: '09:00', closesAt: '13:00' };

/** French dates: capital on the first word only (« Vendredi 25 décembre », not « Décembre »). */
const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Public holidays: is the store open, and if so, from when to when. Each change is saved at once. */
export function StoreOpeningPage() {
  const [state, retry, replace] = useAsync(() => api.adminListStoreOpenings(), []);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'error') return <ErrorState error={state.error} onRetry={retry} />;
  if (state.status === 'loading') return <div className="skeleton" aria-label="Chargement" />;
  const days = state.data;

  async function save(next: StoreOpeningDay) {
    setError(null);
    // Hours in the wrong order: shown under the row, nothing is sent.
    if (next.open && next.opensAt! >= next.closesAt!) {
      replace(days.map((d) => (d.date === next.date ? next : d)));
      return;
    }
    try {
      const saved = await api.adminSaveStoreOpening(next);
      replace(days.map((d) => (d.date === saved.date ? saved : d)));
      setNotice(saved.open
        ? `${saved.label} : ouvert de ${saved.opensAt} à ${saved.closesAt}.`
        : `${saved.label} : fermé.`);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <h2>Ouverture du magasin</h2>
          <p className="small muted">Jours fériés des 12 prochains mois. Cochez « Ouvert » si le magasin ouvre ce jour-là.</p>
        </div>
      </div>
      {error && <div className="save-error" role="alert">{error}</div>}

      <table className="store-openings">
        <thead>
          <tr><th scope="col">Date</th><th scope="col">Ouvert</th><th scope="col">Horaires</th></tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const wrongOrder = d.open && d.opensAt! >= d.closesAt!;
            return (
              <tr key={d.date}>
                <th scope="row">
                  {sentenceCase(formatDayLong(d.date))} {d.date.slice(0, 4)}
                  <span className="small muted"> · {d.label}</span>
                </th>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`${d.label} : magasin ouvert`}
                    checked={d.open}
                    onChange={(e) => void save(e.target.checked
                      ? { ...d, open: true, ...DEFAULT_HOURS }
                      : { ...d, open: false, opensAt: null, closesAt: null })}
                  />
                </td>
                <td>
                  {d.open ? (
                    <span className="opening-hours">
                      <input type="time" aria-label={`${d.label} : ouverture`} value={d.opensAt ?? ''}
                        onChange={(e) => e.target.value && void save({ ...d, opensAt: e.target.value })} />
                      <span aria-hidden="true">→</span>
                      <input type="time" aria-label={`${d.label} : fermeture`} value={d.closesAt ?? ''}
                        onChange={(e) => e.target.value && void save({ ...d, closesAt: e.target.value })} />
                      {wrongOrder && <span className="field-error">La fermeture doit être après l’ouverture.</span>}
                    </span>
                  ) : (
                    <span className="muted">Fermé</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <SuccessNotice text={notice} onClose={() => setNotice(null)} />
    </>
  );
}
