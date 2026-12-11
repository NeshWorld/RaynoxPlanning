import type {
  AdminDepartment, AdminEmployee, AdminPermissions, AdminUser, ContractCreateInput, DraftSaveRequest,
  DraftSaveResponse, EmployeeCreateInput, Grant, GrantLevel, Me, MySchedule, OnCallMonth, OnCallSlot,
  PaletteColor, TemporaryPassword, UserCreated, UserCreateInput, WeekMode, WeekView, StoreOpeningDay, Absence, AbsenceCreateInput } from './types';

/**
 * Tout ce que l'interface peut demander au serveur. Les écrans ne connaissent QUE cette
 * interface : la simulation (mock/) et, plus tard, la vraie API (http.ts) l'implémentent.
 *
 * Écritures : seule la sauvegarde du brouillon existe pour l'instant. La publication et les
 * absences s'ajouteront ensuite, elles aussi avec leur clé d'idempotence (contrats §4.3).
 */
export interface ApiClient {
  /** GET /api/v1/health : réveille Render, ne touche pas la base. */
  health(): Promise<void>;
  /** GET /api/v1/health/db : réveille Neon (SELECT 1). */
  healthDb(): Promise<void>;
  /** GET /api/v1/me : 401 (ApiError UNAUTHENTICATED) si personne n'est connecté. */
  me(): Promise<Me>;
  /** allauth POST /auth/login. Jamais réessayée automatiquement. */
  login(username: string, password: string): Promise<void>;
  /** allauth DELETE /auth/session */
  logout(): Promise<void>;
  /** POST /absences (§3.7): SA or Edit on the employee's home department. Idempotency key required. */
  createAbsence(input: AbsenceCreateInput, idempotencyKey: string): Promise<Absence>;
  /** DELETE /absences/{id} (§3.7): "Annuler" right after a declaration. A second call answers 404. */
  deleteAbsence(absenceId: string): Promise<void>;
  /** allauth POST /account/password/change: required while me.user.mustChangePassword. Never retried. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** GET /api/v1/departments/{id}/weeks/{isoWeek}?mode= */
  getWeek(departmentId: string, isoWeek: string, mode?: WeekMode): Promise<WeekView>;
  /** GET /api/v1/me/schedule?week= */
  getMySchedule(isoWeek: string): Promise<MySchedule>;
  /**
   * POST /api/v1/departments/{id}/weeks/{isoWeek}/draft/save (contrats §3.4).
   * `idempotencyKey` : la même clé pour un réessai de la MÊME sauvegarde, une nouvelle sinon.
   * Jamais réessayée automatiquement.
   */
  saveDraft(departmentId: string, isoWeek: string, body: DraftSaveRequest, idempotencyKey: string): Promise<DraftSaveResponse>;
  /** GET /api/v1/on-call/{YYYY-MM} : les permanences du mois, pour tout utilisateur connecté. */
  getOnCallMonth(month: string): Promise<OnCallMonth>;
  /**
   * PUT /api/v1/on-call/{date}/{slot} : `userId` null = « à pourvoir ». Renvoie le mois recalculé.
   * 403 sans le droit « gérer les permanences ». Pas de clé d'idempotence : un PUT envoie la valeur
   * FINALE (« Camille le matin du 12 »), le rejouer donne le même résultat.
   */
  setOnCall(date: string, slot: OnCallSlot, userId: string | null): Promise<OnCallMonth>;

  // ----- Administration (contracts §3.9): SUPER_ADMIN only, anyone else gets 403. -----
  // Sensitive actions answer 403 REAUTH_REQUIRED without a recent re-authentication (5 min):
  // the screen then asks for the password and REPLAYS the same request (same idempotency key).

  /** allauth POST /auth/reauthenticate. Never retried automatically. */
  reauthenticate(password: string): Promise<void>;
  /** GET /admin/employees?includeInactive=true */
  adminListEmployees(): Promise<AdminEmployee[]>;
  /** POST /admin/employees (idempotency key required). */
  adminCreateEmployee(input: EmployeeCreateInput, idempotencyKey: string): Promise<AdminEmployee>;
  /** POST /admin/employees/{id}/contracts (re-auth, idempotency key required). */
  adminCreateContract(employeeId: string, input: ContractCreateInput, idempotencyKey: string): Promise<AdminEmployee>;
  /** POST /admin/employees/{id}/deactivate or /reactivate */
  adminSetEmployeeActive(employeeId: string, active: boolean): Promise<AdminEmployee>;
  /** GET /admin/users: never a password hash, MFA secret or e-mail. */
  adminListUsers(): Promise<AdminUser[]>;
  /** POST /admin/users (re-auth, idempotency key required): the passphrase is shown once. */
  adminCreateUser(input: UserCreateInput, idempotencyKey: string): Promise<UserCreated>;
  /** POST /admin/users/{id}/password-reset (re-auth). No idempotency key: replaying gives a new passphrase. */
  adminResetPassword(userId: string): Promise<TemporaryPassword>;
  /** POST /admin/users/{id}/deactivate or /reactivate */
  adminSetUserActive(userId: string, active: boolean): Promise<AdminUser>;
  /** GET /admin/permissions: people x departments. */
  adminGetPermissions(): Promise<AdminPermissions>;
  /**
   * PUT /admin/users/{userId}/permissions (re-auth): batch save for ONE person.
   * `expected` = the grants the screen loaded; if the database changed since, 409 VERSION_CONFLICT.
   */
  adminSaveUserPermissions(
    userId: string, expected: Grant[], grants: { departmentId: string; level: GrantLevel }[],
  ): Promise<Grant[]>;
  /** GET /admin/departments?includeInactive=true */
  adminListDepartments(): Promise<AdminDepartment[]>;
  /** PATCH /admin/departments/{id}: the color must come from the closed palette. */
  adminUpdateDepartment(departmentId: string, patch: { paletteColor: PaletteColor }): Promise<AdminDepartment>;
  /** GET /admin/store-openings: public holidays of the next 12 months, open or closed. */
  adminListStoreOpenings(): Promise<StoreOpeningDay[]>;
  /** PUT /admin/store-openings/{date}: open with hours, or closed (hours null). */
  adminSaveStoreOpening(day: StoreOpeningDay): Promise<StoreOpeningDay>;
}
