import { useRef, useState, type FormEvent } from 'react';
import {
  api, type AdminEmployee, type AdminPermissions, type AdminUser, type DepartmentRef, type Grant, type GrantLevel,
  type Level, type TemporaryPassword,
} from '../../api';
import { DepartmentTag, ErrorState } from '../../components/common';
import { useAsync } from '../../lib/useAsync';
import { errorText, Modal, newIdempotencyKey, PassphraseDialog, SuccessNotice, useReauth } from './shared';

interface Data {
  permissions: AdminPermissions;
  users: AdminUser[];
  employees: AdminEmployee[];
}

const LEVELS: { value: GrantLevel; label: string }[] = [
  { value: 'NONE', label: 'Aucun' },
  { value: 'READ', label: 'Lecture' },
  { value: 'EDIT', label: 'Édition' },
];
const levelLabel = (level: GrantLevel) => LEVELS.find((l) => l.value === level)!.label;

/** Unsaved choices: "userId|departmentId" -> new level. */
type Pending = Map<string, GrantLevel>;
const pendingKey = (userId: string, departmentId: string) => `${userId}|${departmentId}`;

/** Accounts and rights per department (contracts §3.9.3 and §3.9.4, mockup admin-droits.html). */
export function PeoplePage() {
  const [state, retry, replace] = useAsync(async (): Promise<Data> => {
    const [permissions, users, employees] = await Promise.all([
      api.adminGetPermissions(), api.adminListUsers(), api.adminListEmployees(),
    ]);
    return { permissions, users, employees };
  }, []);
  const [pending, setPending] = useState<Pending>(new Map());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ employeeId?: string } | null>(null);
  const [toReset, setToReset] = useState<AdminUser | null>(null);
  const [passphrase, setPassphrase] = useState<{ title: string; personName: string; value: TemporaryPassword } | null>(null);
  const { run, dialog } = useReauth();

  if (state.status === 'error') return <ErrorState error={state.error} onRetry={retry} />;
  if (state.status === 'loading') return <div className="skeleton" aria-label="Chargement" />;
  const data = state.data;
  const { departments } = data.permissions;

  const savedLevel = (userId: string, departmentId: string): GrantLevel =>
    data.permissions.grants.find((g) => g.userId === userId && g.departmentId === departmentId)?.level ?? 'NONE';
  const shownLevel = (userId: string, departmentId: string) =>
    pending.get(pendingKey(userId, departmentId)) ?? savedLevel(userId, departmentId);

  function choose(userId: string, departmentId: string, level: GrantLevel) {
    const next = new Map(pending);
    if (level === savedLevel(userId, departmentId)) next.delete(pendingKey(userId, departmentId));
    else next.set(pendingKey(userId, departmentId), level);
    setPending(next);
  }

  const userName = (id: string) => data.users.find((u) => u.id === id)?.displayName ?? '';
  const departmentName = (id: string) => departments.find((d) => d.id === id)?.name ?? '';
  const changes = [...pending].map(([key, level]) => {
    const [userId = '', departmentId = ''] = key.split('|');
    return { userId, departmentId, from: savedLevel(userId, departmentId), to: level };
  });
  const givesEdit = changes.some((c) => c.to === 'EDIT');

  async function saveRights() {
    setSaving(true);
    setSaveError(null);
    try {
      // One batch request per person (PUT /admin/users/{id}/permissions).
      for (const userId of new Set(changes.map((c) => c.userId))) {
        const expected: Grant[] = data.permissions.grants
          .filter((g) => g.userId === userId)
          .map(({ departmentId, level }) => ({ departmentId, level }));
        const grants = changes.filter((c) => c.userId === userId).map((c) => ({ departmentId: c.departmentId, level: c.to }));
        const saved = await run(() => api.adminSaveUserPermissions(userId, expected, grants));
        if (saved === undefined) return; // identity not confirmed: nothing more is sent
      }
      replace({ ...data, permissions: await api.adminGetPermissions() });
      setPending(new Map());
      setNotice(`Droits enregistrés (${changes.length} changement${changes.length > 1 ? 's' : ''}). Effet immédiat.`);
    } catch (error) {
      setSaveError(errorText(error));
      // Reload what the server really has: a partial save must not stay hidden.
      replace({ ...data, permissions: await api.adminGetPermissions().catch(() => data.permissions) });
    } finally {
      setSaving(false);
    }
  }

  async function setUserActive(user: AdminUser, active: boolean) {
    try {
      const updated = await api.adminSetUserActive(user.id, active);
      replace({ ...data, users: data.users.map((u) => (u.id === updated.id ? updated : u)) });
      setNotice(active ? `Compte réactivé : ${user.displayName}.` : `Compte désactivé : ${user.displayName}. Ses sessions sont fermées.`);
    } catch (error) {
      setSaveError(errorText(error));
    }
  }

  async function resetPassword(user: AdminUser) {
    setToReset(null);
    try {
      const result = await run(() => api.adminResetPassword(user.id));
      if (!result) return;
      replace({ ...data, users: data.users.map((u) => (u.id === user.id ? { ...u, mustChangePassword: true } : u)) });
      setPassphrase({ title: 'Mot de passe réinitialisé', personName: user.displayName, value: result });
    } catch (error) {
      setSaveError(errorText(error));
    }
  }

  const superAdmins = data.users.filter((u) => u.globalRole === 'SUPER_ADMIN');
  const people = data.users.filter((u) => u.globalRole !== 'SUPER_ADMIN');
  const withoutAccount = data.employees.filter((e) => e.isActive && !e.hasAccount);

  return (
    <>
      <div className="admin-head">
        <div>
          <h2>Comptes et droits par rayon</h2>
          <p className="small muted">
            Trois niveaux par personne et par rayon : <strong>Aucun</strong> (ne voit pas le rayon), <strong>Lecture</strong> (voit
            la dernière version publiée), <strong>Édition</strong> (modifie, sauvegarde et publie). Vous seul attribuez les droits.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating({})}>+ Créer un compte</button>
      </div>

      {saveError && <div className="save-error" role="alert">{saveError}</div>}

      <div className="people">
        {superAdmins.map((u) => (
          <article key={u.id} className="person-card">
            <header className="person-head">
              <div>
                <strong>{u.displayName}</strong> <span className="pill">Administrateur · compte unique</span>
                <div className="small muted">Identifiant : {u.username}</div>
              </div>
            </header>
            <p className="small">Tous les droits sur tous les rayons. Non modifiable ici.</p>
          </article>
        ))}

        {people.map((u) => (
          <PersonCard
            key={u.id}
            user={u}
            departments={departments}
            employee={data.employees.find((e) => e.id === u.employeeId)}
            levelOf={(departmentId) => shownLevel(u.id, departmentId)}
            isChanged={(departmentId) => pending.has(pendingKey(u.id, departmentId))}
            onChoose={(departmentId, level) => choose(u.id, departmentId, level)}
            onReset={() => setToReset(u)}
            onSetActive={(active) => void setUserActive(u, active)}
          />
        ))}

        {withoutAccount.length > 0 && (
          <article className="person-card muted-card">
            <h3>Salariés sans compte ({withoutAccount.length})</h3>
            <p className="small muted">Sans compte, ils n’ont accès à rien. Ils apparaissent quand même dans le planning de leur rayon.</p>
            <ul className="no-account">
              {withoutAccount.map((e) => (
                <li key={e.id}>
                  {e.firstName} {e.lastName}
                  <button className="btn btn-quiet" onClick={() => setCreating({ employeeId: e.id })}>Créer son compte</button>
                </li>
              ))}
            </ul>
          </article>
        )}
      </div>

      {changes.length > 0 && (
        <div className="save-bar" role="region" aria-label="Changements non enregistrés">
          <div>
            <strong>{changes.length} changement{changes.length > 1 ? 's' : ''} non enregistré{changes.length > 1 ? 's' : ''}</strong>
            <ul className="small">
              {changes.map((c) => (
                <li key={`${c.userId}|${c.departmentId}`}>
                  {userName(c.userId)}, {departmentName(c.departmentId)} : {levelLabel(c.from)} → {levelLabel(c.to)}
                </li>
              ))}
            </ul>
            <p className="small">
              Effet immédiat après enregistrement. Vous devrez d’abord confirmer votre mot de passe.
              {givesEdit && ' Donner Édition permet de modifier et publier le planning du rayon, et oblige la personne à activer la vérification en deux étapes.'}
            </p>
          </div>
          <div className="save-bar-actions">
            <button className="btn" onClick={() => setPending(new Map())} disabled={saving}>Annuler</button>
            <button className="btn btn-primary" onClick={() => void saveRights()} disabled={saving}>Enregistrer les droits</button>
          </div>
        </div>
      )}

      {creating && (
        <CreateAccountDialog
          employees={data.employees.filter((e) => e.isActive && !e.hasAccount)}
          departments={departments}
          initialEmployeeId={creating.employeeId}
          onClose={() => setCreating(null)}
          onCreated={async (result) => {
            setCreating(null);
            const [permissions, users, employees] = await Promise.all([
              api.adminGetPermissions(), api.adminListUsers(), api.adminListEmployees(),
            ]);
            replace({ permissions, users, employees });
            setPassphrase({ title: `Compte « ${result.username} » créé`, personName: result.displayName, value: result.passphrase });
          }}
        />
      )}

      {toReset && (
        <Modal title={`Réinitialiser le mot de passe de ${toReset.displayName} ?`} onClose={() => setToReset(null)}>
          <div className="modal-form">
            <ul>
              <li>Son mot de passe actuel cessera de fonctionner immédiatement.</li>
              <li>Ses sessions ouvertes (téléphone, ordinateur) seront fermées.</li>
              <li>Une nouvelle phrase de passe provisoire s’affichera <strong>une seule fois</strong>.</li>
              <li>Sa vérification en deux étapes n’est pas touchée.</li>
            </ul>
            <p className="small muted">Il n’y a pas d’e-mail : c’est vous qui réinitialisez, à la demande de la personne.</p>
            <div className="modal-actions">
              <button className="btn" onClick={() => setToReset(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={() => void resetPassword(toReset)}>Réinitialiser</button>
            </div>
          </div>
        </Modal>
      )}

      {passphrase && (
        <PassphraseDialog
          title={passphrase.title}
          personName={passphrase.personName}
          passphrase={passphrase.value.temporaryPassword}
          expiresAt={passphrase.value.expiresAt}
          onClose={() => setPassphrase(null)}
        />
      )}

      {dialog}
      <SuccessNotice text={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function PersonCard({ user, departments, employee, levelOf, isChanged, onChoose, onReset, onSetActive }: {
  user: AdminUser;
  departments: DepartmentRef[];
  employee?: AdminEmployee;
  levelOf: (departmentId: string) => GrantLevel;
  isChanged: (departmentId: string) => boolean;
  onChoose: (departmentId: string, level: GrantLevel) => void;
  onReset: () => void;
  onSetActive: (active: boolean) => void;
}) {
  const home = departments.find((d) => d.id === employee?.homeDepartmentId);
  return (
    <article className={`person-card${user.isActive ? '' : ' inactive'}`}>
      <header className="person-head">
        <div>
          <strong>{user.displayName}</strong>
          <div className="small muted">
            Identifiant : {user.username}
            {home ? <> · rayon habituel {home.name}</> : ' · pas de fiche salarié'}
          </div>
          <div className="person-flags">
            <span className={`pill${user.isActive ? '' : ' pill-off'}`}>{user.isActive ? 'Compte actif' : 'Compte désactivé'}</span>
            {user.mustChangePassword && <span className="pill">Doit choisir son mot de passe</span>}
            {!user.mfaEnrolled && <span className="pill">Vérification en deux étapes à activer</span>}
          </div>
        </div>
        <div className="person-actions">
          {user.isActive && <button className="btn" onClick={onReset}>Réinitialiser le mot de passe</button>}
          <button className="btn btn-quiet" onClick={() => onSetActive(!user.isActive)}>{user.isActive ? 'Désactiver' : 'Réactiver'}</button>
        </div>
      </header>
      <div className="grants">
        {departments.map((d) => (
          <fieldset key={d.id} className={`grant${isChanged(d.id) ? ' changed' : ''}`}>
            <legend><DepartmentTag department={d} /></legend>
            <div className="segmented">
              {LEVELS.map((l) => (
                <label key={l.value}>
                  <input
                    type="radio"
                    name={`${user.id}-${d.id}`}
                    checked={levelOf(d.id) === l.value}
                    onChange={() => onChoose(d.id, l.value)}
                  />
                  <span>{l.label}</span>
                </label>
              ))}
            </div>
            {isChanged(d.id) && <span className="unsaved-dot">modifié, non enregistré</span>}
          </fieldset>
        ))}
      </div>
    </article>
  );
}

function CreateAccountDialog({ employees, departments, initialEmployeeId, onClose, onCreated }: {
  employees: AdminEmployee[];
  departments: DepartmentRef[];
  initialEmployeeId?: string;
  onClose: () => void;
  onCreated: (result: { username: string; displayName: string; passphrase: TemporaryPassword }) => void;
}) {
  const initial = employees.find((e) => e.id === initialEmployeeId);
  const [employeeId, setEmployeeId] = useState(initial?.id ?? '');
  const [displayName, setDisplayName] = useState(initial ? `${initial.firstName} ${initial.lastName}` : '');
  const [username, setUsername] = useState('');
  const [departmentId, setDepartmentId] = useState(initial?.homeDepartmentId ?? '');
  const [level, setLevel] = useState<Level>('READ');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey());
  const { run, dialog } = useReauth();

  function pickEmployee(id: string) {
    setEmployeeId(id);
    const employee = employees.find((e) => e.id === id);
    if (employee) {
      setDisplayName(`${employee.firstName} ${employee.lastName}`);
      setDepartmentId(employee.homeDepartmentId);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await run(() => api.adminCreateUser({
        username,
        displayName: displayName.trim() || undefined,
        employeeId: employeeId || undefined,
        permissions: departmentId ? [{ departmentId, level }] : [],
      }, key.current));
      if (!result) {
        setBusy(false);
        return;
      }
      onCreated({
        username: result.user.username,
        displayName: result.user.displayName,
        passphrase: { temporaryPassword: result.temporaryPassword, expiresAt: result.expiresAt },
      });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
      key.current = newIdempotencyKey(); // the next try is a different request (e.g. a new username)
    }
  }

  return (
    <Modal title="Créer un compte" onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <p className="small muted">Données fictives uniquement pendant l’alpha. Utilisez des identifiants neutres (ex. testeur1).</p>
        <label>
          Salarié associé (facultatif)
          <select value={employeeId} onChange={(e) => pickEmployee(e.target.value)}>
            <option value="">Aucun (ex. : le directeur, sans planning)</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
          </select>
        </label>
        <div className="form-2col">
          <label>Nom affiché<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} /></label>
          <label>
            Identifiant
            <input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="off" spellCheck={false} />
            <span className="small muted">Lettres sans accent, chiffres, point ou tiret.</span>
          </label>
        </div>
        <div className="form-2col">
          <label>
            Droit initial sur le rayon
            <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Aucun rayon pour l’instant</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label>
            Niveau
            <select value={level} onChange={(e) => setLevel(e.target.value as Level)} disabled={!departmentId}>
              <option value="READ">Lecture</option>
              <option value="EDIT">Édition</option>
            </select>
          </label>
        </div>
        <p className="small muted">Une phrase de passe provisoire sera affichée une seule fois. Vous devrez d’abord confirmer votre mot de passe.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={busy || username.trim().length === 0}>Créer le compte</button>
        </div>
      </form>
      {dialog}
    </Modal>
  );
}
