// Réessais pendant le réveil de Render (contrats-api.md §4.2, point 3, qui fait foi) :
// attentes de 1 s, 2 s, 4 s, 8 s, puis toutes les 10 s, et arrêt à 90 s depuis le premier échec.

import { ServerGaveUpError, ServerUnavailableError } from './errors';
import { serverStatus } from './serverStatus';

export const RETRY_WINDOW_MS = 90_000;
/** Au-delà de 3 s sans réponse, on annonce « Démarrage du serveur… » (§4.2, point 2). */
export const SLOW_RESPONSE_MS = 3_000;

/**
 * Délai d'attente avant le prochain essai, ou `null` pour abandonner.
 *
 * @param failures  nombre d'échecs déjà subis (1 après le premier échec)
 * @param elapsedMs temps écoulé depuis le premier échec
 */
export function nextRetryDelayMs(failures: number, elapsedMs: number): number | null {
  if (elapsedMs >= RETRY_WINDOW_MS) return null;
  const delay = failures <= 4 ? 1_000 * 2 ** (failures - 1) : 10_000;
  // Ne pas dépasser la fenêtre : un dernier essai juste à 90 s plutôt qu'à 95 s.
  return Math.min(delay, RETRY_WINDOW_MS - elapsedMs);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Exécute une LECTURE en la réessayant tant que le serveur est « indisponible ».
 * Les erreurs de l'API (ApiError : 401, 403, 404…) remontent tout de suite, sans réessai.
 */
export async function withWakeRetry<T>(request: () => Promise<T>): Promise<T> {
  let failures = 0;
  let firstFailureAt = 0;
  for (;;) {
    const slowTimer = setTimeout(
      () => serverStatus.set({ kind: 'waking', attempt: failures + 1 }),
      SLOW_RESPONSE_MS,
    );
    try {
      const result = await request();
      serverStatus.set({ kind: 'ok' });
      return result;
    } catch (error) {
      if (!(error instanceof ServerUnavailableError)) throw error;
      failures += 1;
      if (failures === 1) firstFailureAt = Date.now();
      const delay = nextRetryDelayMs(failures, Date.now() - firstFailureAt);
      if (delay === null) {
        serverStatus.set({ kind: 'down' });
        throw new ServerGaveUpError();
      }
      serverStatus.set({ kind: 'waking', attempt: failures + 1 });
      await sleep(delay);
    } finally {
      clearTimeout(slowTimer);
    }
  }
}
