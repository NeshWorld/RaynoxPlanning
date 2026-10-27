// Point d'entrée unique : les écrans importent `api` d'ici, jamais un client précis.

import type { ApiClient } from './client';
import { MockApiClient } from './mock/mockClient';
import { withWakeHandling } from './resilient';

function createBaseClient(): ApiClient {
  const mode = import.meta.env.VITE_API_MODE ?? 'mock';
  if (mode === 'mock') return new MockApiClient();
  // La vraie API (http.ts : fetch, jeton CSRF, Idempotency-Key) arrive avec le backend.
  throw new Error(`VITE_API_MODE=${mode} : client HTTP pas encore écrit (phase 2-3).`);
}

export const api: ApiClient = withWakeHandling(createBaseClient());
export const isSimulation = (import.meta.env.VITE_API_MODE ?? 'mock') === 'mock';

export { ApiError, ServerGaveUpError, ServerUnavailableError } from './errors';
export type * from './types';
