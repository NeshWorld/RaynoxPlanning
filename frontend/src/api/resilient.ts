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
    createAbsence: (input, key) => base.createAbsence(input, key),
    deleteAbsence: (id) => base.deleteAbsence(id),
    changePassword: (current, next) => base.changePassword(current, next),
    saveDraft: (departmentId, isoWeek, body, key) => base.saveDraft(departmentId, isoWeek, body, key),
    getOnCallMonth: (month) => withWakeRetry(() => base.getOnCallMonth(month)),
    setOnCall: (date, slot, userId) => base.setOnCall(date, slot, userId),
    // Administration: reads are retried while the server wakes up, writes never are.
    reauthenticate: (password) => base.reauthenticate(password),
    adminListEmployees: () => withWakeRetry(() => base.adminListEmployees()),
    adminCreateEmployee: (input, key) => base.adminCreateEmployee(input, key),
    adminCreateContract: (id, input, key) => base.adminCreateContract(id, input, key),
    adminSetEmployeeActive: (id, active) => base.adminSetEmployeeActive(id, active),
    adminListUsers: () => withWakeRetry(() => base.adminListUsers()),
    adminCreateUser: (input, key) => base.adminCreateUser(input, key),
    adminResetPassword: (id) => base.adminResetPassword(id),
    adminSetUserActive: (id, active) => base.adminSetUserActive(id, active),
    adminGetPermissions: () => withWakeRetry(() => base.adminGetPermissions()),
    adminSaveUserPermissions: (id, expected, grants) => base.adminSaveUserPermissions(id, expected, grants),
    adminListDepartments: () => withWakeRetry(() => base.adminListDepartments()),
    adminUpdateDepartment: (id, patch) => base.adminUpdateDepartment(id, patch),
    adminListStoreOpenings: () => withWakeRetry(() => base.adminListStoreOpenings()),
    adminSaveStoreOpening: (day) => base.adminSaveStoreOpening(day),
  };
}
