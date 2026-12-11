import { useState, type FormEvent } from 'react';
import { ApiError, isSimulation } from '../api';
import { useSession } from '../app/session';
import { IconCarousel } from '../components/IconCarousel';

export function LoginPage() {
  const { login } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgotten, setForgotten] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Le serveur ne répond pas. Réessayez dans un instant.');
    } finally {
      setBusy(false);
      setPassword('');
    }
  }

  return (
    <main className="wake-screen">
      <form className="wake-card login" onSubmit={submit}>
        <IconCarousel />
        <h1>Connexion</h1>
        <label>
          Identifiant
          <input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label>
          Mot de passe
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <button type="button" className="link" onClick={() => setForgotten(true)}>Mot de passe oublié ?</button>
        {forgotten && <p className="small muted">Adressez-vous à l’administrateur : il peut réinitialiser votre accès.</p>}
        {isSimulation && (
          <aside className="hint">
            <p className="hint-fictif">Simulation : tous les noms et les données sont fictifs.</p>
            Comptes de test (n’importe quel mot de passe) :
            <ul>
              <li><code>admin</code> : administrateur, tous les rayons</li>
              <li><code>c.rolland</code> : Édition sur Caisses, Lecture sur Fruits et légumes, gère les permanences</li>
              <li><code>h.perrin</code> : responsable Boucherie</li>
              <li><code>t.bellanger</code> : salarié, Lecture sur Caisses</li>
            </ul>
            Un compte créé dans l’Administration se connecte avec sa phrase provisoire.
          </aside>
        )}
      </form>
    </main>
  );
}
