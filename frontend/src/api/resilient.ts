import type { ApiClient } from './client';
import { withWakeRetry } from './retry';

/**
 * Enveloppe un client : les LECTURES sont réessayées pendant le réveil du serveur.
 * La connexion et la déconnexion ne le sont pas (pas de clé d'idempotence, contrats §4.2 point 4).
 * La sauvegarde non plus : c'est l'utilisateur qui relance, avec la même clé d'idempotence.
 */
export function withWakeHandling(base: ApiClient): ApiClient {
  return {
    health: () => withWakeRetry(() => base.health()),
    healthDb: () => withWakeRetry(() => base.healthDb()),
    me: () => withWakeRetry(() => base.me()),
    getWeek: (departmentId, isoWeek, mode) =>
      withWakeRetry(() => base.getWeek(departmentId, isoWeek, mode)),
    getMySchedule: (isoWeek) => withWakeRetry(() => base.getMySchedule(isoWeek)),
    login: (username, password) => base.login(username, password),
    logout: () => base.logout(),
    saveDraft: (departmentId, isoWeek, body, key) => base.saveDraft(departmentId, isoWeek, body, key),
    getOnCallMonth: (month) => withWakeRetry(() => base.getOnCallMonth(month)),
    setOnCall: (date, slot, userId) => base.setOnCall(date, slot, userId),
  };
}
