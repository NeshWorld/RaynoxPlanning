import { useState } from 'react';
import { api, type AdminDepartment } from '../../api';
import { useSession } from '../../app/session';
import { DepartmentTag, ErrorState } from '../../components/common';
import { DepartmentIcon } from '../../components/DepartmentIcon';
import { PALETTE, paletteLabel } from '../../lib/palette';
import { useAsync } from '../../lib/useAsync';
import { errorText, SuccessNotice } from './shared';

/** Departments and their color (contracts §3.9.5): one color from the closed palette. */
export function DepartmentsPage() {
  const [state, retry, replace] = useAsync(() => api.adminListDepartments(), []);
  const { reload } = useSession();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'error') return <ErrorState error={state.error} onRetry={retry} />;
  if (state.status === 'loading') return <div className="skeleton" aria-label="Chargement" />;
  const departments = state.data;

  async function changeColor(department: AdminDepartment, paletteColor: string) {
    setError(null);
    try {
      const updated = await api.adminUpdateDepartment(department.id, { paletteColor });
      replace(departments.map((d) => (d.id === updated.id ? updated : d)));
      reload(); // the planning and the menus read the colors from /me
      setNotice(`Couleur enregistrée : ${department.name} est maintenant en ${paletteLabel(paletteColor).toLowerCase()}.`);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="admin-head">
        <div>
          <h2>Rayons et couleurs</h2>
          <p className="small muted">
            La couleur aide à repérer un rayon dans le planning. Elle est toujours accompagnée du nom du rayon :
            personne ne dépend de la couleur seule.
          </p>
        </div>
      </div>
      {error && <div className="save-error" role="alert">{error}</div>}

      <ul className="departments">
        {departments.map((d) => {
          const usedBy = (color: string) => departments.find((o) => o.id !== d.id && o.paletteColor === color);
          const twin = usedBy(d.paletteColor);
          return (
            <li key={d.id} className={`department-row palette-${d.paletteColor}`}>
              <div className="department-name">
                <span className="department-icon"><DepartmentIcon name={d.icon} size={22} /></span>
                <DepartmentTag department={d} />
              </div>
              <fieldset className="swatches">
                <legend className="sr-only">Couleur du rayon {d.name}</legend>
                {PALETTE.map((p) => {
                  const other = usedBy(p.id);
                  return (
                    <label key={p.id} className={`swatch palette-${p.id}`} data-tooltip={other ? `${p.label} · déjà prise par ${other.name}` : p.label}>
                      <input
                        type="radio"
                        name={`color-${d.id}`}
                        checked={d.paletteColor === p.id}
                        onChange={() => void changeColor(d, p.id)}
                      />
                      <span className="sr-only">{p.label}{other ? `, déjà prise par ${other.name}` : ''}</span>
                      {other && <span className="swatch-taken" aria-hidden="true" />}
                    </label>
                  );
                })}
              </fieldset>
              {twin && (
                <p className="department-warning small" role="note">
                  ⚠ Même couleur que {twin.name} : les deux rayons seront plus difficiles à distinguer.
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <SuccessNotice text={notice} onClose={() => setNotice(null)} />
    </>
  );
}
