import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { useMe, useSession } from '../app/session';

const MIN_LENGTH = 12;

/** First login with a temporary passphrase: a new password is required before anything else (L08, D-019). */
export function ChoosePasswordPage() {
  const me = useMe();
  const { reload, logout } = useSession();
  const [passphrase, setPassphrase] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Shown while typing, so the person knows before pressing the button.
  const tooShort = next.length > 0 && next.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== next;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next.length < MIN_LENGTH || confirm !== next) return;
    setBusy(true);
    setError(null);
    try {
      await api.changePassword(passphrase, next);
      reload(); // /me now says mustChangePassword: false, the app opens
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Le serveur ne répond pas. Réessayez dans un instant.');
      setBusy(false);
    }
  }

  const type = visible ? 'text' : 'password';
  return (
    <main className="wake-screen">
      <form className="wake-card login" onSubmit={submit} aria-labelledby="t-newpw">
        <h1 id="t-newpw">Choisissez votre mot de passe</h1>
        <p className="small muted">
          Bonjour {me.user.displayName}. Vous vous êtes connecté avec une phrase de passe provisoire : remplacez-la avant de continuer.
        </p>
        {/* Lets password managers save the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" value={me.user.username} readOnly hidden />
        <label>
          Phrase de passe provisoire
          <input type={type} autoComplete="current-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} required />
        </label>
        <label>
          Nouveau mot de passe
          <input type={type} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)}
            aria-invalid={tooShort || undefined} aria-describedby="pw-rule" required />
        </label>
        <p id="pw-rule" className={tooShort ? 'field-error' : 'small muted'}>
          Au moins {MIN_LENGTH} caractères{tooShort ? ` (encore ${MIN_LENGTH - next.length})` : ''}. Une phrase de plusieurs mots est plus facile à retenir.
        </p>
        <label>
          Confirmer le nouveau mot de passe
          <input type={type} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'pw-mismatch' : undefined} required />
        </label>
        {mismatch && <p id="pw-mismatch" className="field-error">Les deux mots de passe ne sont pas identiques.</p>}
        <label className="inline-check">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Afficher les mots de passe
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy || tooShort || mismatch}>
          {busy ? 'Enregistrement…' : 'Enregistrer et continuer'}
        </button>
        <button type="button" className="link" onClick={() => void logout()}>Se déconnecter</button>
      </form>
    </main>
  );
}
