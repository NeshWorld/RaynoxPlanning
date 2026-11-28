import { useRef, useState, type FormEvent } from 'react';
import { api, type AdminDepartment, type AdminEmployee } from '../../api';
import { DepartmentTag, Duration, ErrorState } from '../../components/common';
import { todayInParis } from '../../lib/dates';
import { hoursToMinutes } from '../../lib/hours';
import { contractEndError } from '../../lib/contractDates';
import { nameError } from '../../lib/names';
import { useAsync } from '../../lib/useAsync';
import { errorText, Modal, newIdempotencyKey, SuccessNotice, useReauth } from './shared';

interface Data {
  employees: AdminEmployee[];
  departments: AdminDepartment[];
}

const fullName = (e: AdminEmployee) => `${e.firstName} ${e.lastName}`;

/** Employees and contracts (contracts §3.9.1, E-03, E-07). */
export function EmployeesPage() {
  const [state, retry, replace] = useAsync(async (): Promise<Data> => {
    const [employees, departments] = await Promise.all([api.adminListEmployees(), api.adminListDepartments()]);
    return { employees, departments };
  }, []);
  const [adding, setAdding] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [toDeactivate, setToDeactivate] = useState<AdminEmployee | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (state.status === 'error') return <ErrorState error={state.error} onRetry={retry} />;
  if (state.status === 'loading') return <div className="skeleton" aria-label="Chargement" />;
  const data = state.data;

  const upsert = (employee: AdminEmployee) => replace({
    ...data,
    employees: data.employees.some((e) => e.id === employee.id)
      ? data.employees.map((e) => (e.id === employee.id ? employee : e))
      : [...data.employees, employee],
  });

  async function setActive(employee: AdminEmployee, active: boolean) {
    setActionError(null);
    try {
      upsert(await api.adminSetEmployeeActive(employee.id, active));
      setNotice(active ? `Fiche réactivée : ${fullName(employee)}.` : `Fiche désactivée : ${fullName(employee)}.`);
    } catch (error) {
      setActionError(errorText(error));
    }
  }

  const departmentOf = (id: string) => data.departments.find((d) => d.id === id);
  const order = new Map(data.departments.map((d) => [d.id, d.sortOrder]));
  const shown = data.employees
    .filter((e) => showInactive || e.isActive)
    .sort((a, b) => (order.get(a.homeDepartmentId) ?? 99) - (order.get(b.homeDepartmentId) ?? 99)
      || a.lastName.localeCompare(b.lastName, 'fr'));
  const activeCount = data.employees.filter((e) => e.isActive).length;

  return (
    <>
      <div className="admin-head">
        <div>
          <h2>Salariés et contrats</h2>
          <p className="small muted">{activeCount} salariés actifs. Un salarié n’a pas besoin de compte pour apparaître dans le planning.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Ajouter un salarié</button>
      </div>

      <label className="check small">
        <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
        Afficher aussi les salariés désactivés
      </label>
      {actionError && <div className="save-error" role="alert">{actionError}</div>}

      <table className="admin-table">
        <thead>
          <tr><th scope="col">Salarié</th><th scope="col">Rayon habituel</th><th scope="col">Contrat</th><th scope="col">Compte</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {shown.map((e) => {
            const department = departmentOf(e.homeDepartmentId);
            return (
              <tr key={e.id} className={e.isActive ? undefined : 'inactive'}>
                <th scope="row">
                  {fullName(e)}
                  {!e.isActive && <span className="pill">Désactivé</span>}
                </th>
                <td data-label="Rayon">{department ? <DepartmentTag department={department} /> : '—'}</td>
                <td data-label="Contrat">
                  {e.currentContract
                    ? <><Duration minutes={e.currentContract.weeklyMinutes} /> par semaine</>
                    : <span className="to-fill">à saisir</span>}
                </td>
                <td data-label="Compte">{e.hasAccount ? 'Oui' : <span className="muted">Pas de compte</span>}</td>
                <td className="actions">
                  {e.isActive
                    ? <button className="btn btn-quiet" onClick={() => setToDeactivate(e)}>Désactiver</button>
                    : <button className="btn" onClick={() => void setActive(e, true)}>Réactiver</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {adding && (
        <AddEmployeeDialog
          departments={data.departments}
          onClose={() => setAdding(false)}
          onCreated={(employee) => {
            upsert(employee);
            setAdding(false);
            const name = departmentOf(employee.homeDepartmentId)?.name ?? '';
            setNotice(`Fiche enregistrée : ${fullName(employee)}, rayon ${name}. Elle apparaît maintenant dans le planning du rayon.`);
          }}
        />
      )}

      {toDeactivate && (
        <Modal title={`Désactiver ${fullName(toDeactivate)} ?`} onClose={() => setToDeactivate(null)}>
          <div className="modal-form">
            <ul>
              <li>Il ou elle n’apparaîtra plus dans les nouveaux plannings.</li>
              <li>Son compte, s’il existe, est désactivé et ses sessions sont fermées.</li>
              <li>Ses créneaux déjà planifiés restent en place et sont signalés.</li>
              <li>Rien n’est supprimé : vous pourrez le réactiver.</li>
            </ul>
            <div className="modal-actions">
              <button className="btn" onClick={() => setToDeactivate(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={() => { void setActive(toDeactivate, false); setToDeactivate(null); }}>Désactiver</button>
            </div>
          </div>
        </Modal>
      )}

      <SuccessNotice text={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function AddEmployeeDialog({ departments, onClose, onCreated }: {
  departments: AdminDepartment[]; onClose: () => void; onCreated: (employee: AdminEmployee) => void;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [hours, setHours] = useState('35');
  const [validFrom, setValidFrom] = useState(todayInParis());
  const [validTo, setValidTo] = useState(''); // '' = permanent contract, nothing to check
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Kept across retries of the SAME submission, so a replay never creates a second employee.
  const keys = useRef({ employee: newIdempotencyKey(), contract: newIdempotencyKey() });
  const { run, dialog } = useReauth();

  const minutes = hoursToMinutes(hours);
  const hoursError = minutes === null || minutes < 60 || minutes > 2880 ? 'Entre 1 et 48 heures par semaine.' : null;
  const endDateError = contractEndError(validFrom, validTo);
  const firstNameError = nameError(firstName, 'prénom');
  const lastNameError = nameError(lastName, 'nom');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (hoursError || endDateError || minutes === null) return;
    setBusy(true);
    setError(null);
    try {
      const employee = await api.adminCreateEmployee({ firstName, lastName, homeDepartmentId: departmentId }, keys.current.employee);
      const withContract = await run(() => api.adminCreateContract(employee.id, { weeklyMinutes: minutes, validFrom, validTo: validTo || null }, keys.current.contract));
      // Identity not confirmed: the record exists, without a contract ("à saisir" in the list).
      onCreated(withContract ?? employee);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Ajouter un salarié" onClose={onClose}>
      <form className="modal-form" onSubmit={submit} noValidate>
        <p className="small muted">Données fictives uniquement pendant l’alpha.</p>
        <div className="form-2col">
          <label>
            Prénom
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required maxLength={80} autoFocus
              aria-invalid={firstNameError ? true : undefined} aria-describedby={firstNameError ? 'first-name-error' : undefined} />
            {firstNameError && <span id="first-name-error" className="field-error">{firstNameError}</span>}
          </label>
          <label>
            Nom
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} required maxLength={80}
              aria-invalid={lastNameError ? true : undefined} aria-describedby={lastNameError ? 'last-name-error' : undefined} />
            {lastNameError && <span id="last-name-error" className="field-error">{lastNameError}</span>}
          </label>
        </div>
        <label>
          Rayon habituel
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <div className="form-2col">
          <label>
            Heures par semaine (contrat)
            <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} aria-invalid={hoursError ? true : undefined} aria-describedby="hours-hint" />
            <span id="hours-hint" className={hoursError ? 'field-error' : 'small muted'}>{hoursError ?? 'Exemple : 35 ou 24,5'}</span>
          </label>
          <label>Contrat à partir du<input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} required /></label>
        </div>
        <label>
          Fin de contrat <span className="muted">(optionnel, pour un CDD)</span>
          <input type="date" value={validTo} min={validFrom || undefined} onChange={(e) => setValidTo(e.target.value)}
            aria-invalid={endDateError ? true : undefined} aria-describedby="end-hint" />
          <span id="end-hint" className={endDateError ? 'field-error' : 'small muted'}>
            {endDateError ?? 'Dernier jour travaillé inclus. Laisser vide pour un CDI.'}
          </span>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !firstName.trim() || !lastName.trim() || Boolean(firstNameError || lastNameError || hoursError || endDateError)}>
            Enregistrer le salarié
          </button>
        </div>
      </form>
      {dialog}
    </Modal>
  );
}
