import { useEffect, useState } from 'react';

export type AsyncState<T> =
  | { status: 'loading'; previous?: T }
  | { status: 'success'; data: T }
  | { status: 'error'; error: unknown };

/**
 * Charge une donnée quand `deps` change. Pendant un rechargement, l'ancienne donnée reste
 * disponible (`previous`) : on n'efface pas l'écran pendant le réveil du serveur (contrats §4.2).
 * Renvoie aussi `replace`, pour remplacer la donnée par une réponse d'écriture (la vue
 * recalculée renvoyée par une sauvegarde) sans refaire de lecture.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): [AsyncState<T>, () => void, (data: T) => void] {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({
      status: 'loading',
      previous: s.status === 'success' ? s.data : s.status === 'loading' ? s.previous : undefined,
    }));
    load().then(
      (data) => !cancelled && setState({ status: 'success', data }),
      (error) => !cancelled && setState({ status: 'error', error }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  return [state, () => setAttempt((n) => n + 1), (data: T) => setState({ status: 'success', data })];
}
