// Deux familles d'échec, traitées très différemment (contrats-api.md §1.5 et §4.2) :
//  - ApiError : notre API a répondu avec son format d'erreur JSON (401, 403, 404, 409, 422…).
//    Jamais de réessai automatique : on montre le problème à l'utilisateur.
//  - ServerUnavailableError : erreur réseau, 502/503/504 du proxy, ou corps non JSON.
//    C'est le cas « le serveur se réveille » : réessai automatique pour les lectures.

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Code stable en majuscules : c'est lui que l'interface teste, jamais le message. */
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ServerUnavailableError extends Error {
  constructor(readonly status?: number) {
    super('Serveur indisponible');
    this.name = 'ServerUnavailableError';
  }
}

/** Abandon après la fenêtre de réessai (90 s) : « Le serveur ne répond pas ». */
export class ServerGaveUpError extends Error {
  constructor() {
    super('Le serveur ne répond pas');
    this.name = 'ServerGaveUpError';
  }
}
