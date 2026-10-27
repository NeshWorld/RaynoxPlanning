// État global « le serveur répond-il ? », lu par l'écran de démarrage et le bandeau d'attente.
// Petit magasin observable, utilisable avec useSyncExternalStore de React.

export type ServerStatus =
  | { kind: 'ok' }
  | { kind: 'waking'; attempt: number } // réessais en cours (L08 §12 « Réveil du serveur »)
  | { kind: 'down' }; // abandon après 90 s : « Le serveur ne répond pas »

let current: ServerStatus = { kind: 'ok' };
const listeners = new Set<() => void>();

export const serverStatus = {
  get: () => current,
  set(next: ServerStatus) {
    current = next;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
