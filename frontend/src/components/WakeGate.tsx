import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { api, isSimulation } from '../api';
import { serverStatus } from '../api/serverStatus';
import { RaynoxLogo } from './RaynoxLogo';

const REWARM_AFTER_HIDDEN_MS = 10 * 60_000;
// Demo only: the fake server answers at once, so the wake screen is kept on screen
// long enough to be seen. The real version never waits on purpose.
const DEMO_MIN_WAKE_MS = 2_000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const useServerStatus = () => useSyncExternalStore(serverStatus.subscribe, serverStatus.get);

/** Préchauffage : /health puis /health/db AVANT toute autre requête (contrats §4.2, point 1). */
async function warmUp() {
  await api.health();
  await api.healthDb();
}

/**
 * Écran plein « Démarrage du serveur… » tant que le serveur n'a pas répondu
 * (maquette demarrage-connexion.html). Ensuite, l'application s'affiche.
 */
export function WakeGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = useServerStatus();

  const start = useCallback(() => {
    setFailed(false);
    const minimum = isSimulation ? pause(DEMO_MIN_WAKE_MS) : Promise.resolve();
    Promise.all([warmUp(), minimum]).then(() => setReady(true), () => setFailed(true));
  }, []);

  useEffect(start, [start]);

  // Onglet revenu au premier plan après plus de 10 min : on réveille à nouveau, sans bloquer l'écran.
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > REWARM_AFTER_HIDDEN_MS) {
        warmUp().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (ready) return <>{children}</>;

  return (
    <main className="wake-screen" aria-busy={!failed}>
      <div className="wake-card">
        <RaynoxLogo size={96} drawing={!failed} />
        <p className="brand">RaynoxPlanning</p>
        {failed ? (
          <>
            <h1>Le serveur ne répond pas</h1>
            <p className="muted">Vérifiez votre connexion, puis réessayez. Si le problème continue, prévenez l'administrateur.</p>
            <button className="btn btn-primary" onClick={start}>Réessayer</button>
          </>
        ) : (
          <>
            <h1>{status.kind === 'waking' ? 'Démarrage du serveur…' : 'Connexion au serveur…'}</h1>
            {status.kind === 'waking' && (
              <p className="muted">Cela peut prendre jusqu'à une minute après une période sans visite.</p>
            )}
            <div className="progress" role="progressbar" aria-label="Attente du serveur" />
            {status.kind === 'waking' && <p className="small muted">Essai n° {status.attempt}</p>}
          </>
        )}
      </div>
    </main>
  );
}

/** Bandeau d'attente une fois l'application affichée : on n'efface pas l'écran (L08 §12). */
export function ServerBanner() {
  const status = useServerStatus();
  if (status.kind === 'ok') return null;
  return (
    <div className={`server-banner ${status.kind}`} role="status">
      {status.kind === 'waking'
        ? 'Démarrage du serveur, cela peut prendre jusqu’à une minute…'
        : 'Le serveur ne répond pas. Vos données affichées restent à l’écran.'}
    </div>
  );
}
