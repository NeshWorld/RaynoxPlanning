// API SIMULÉE dans le navigateur, conforme aux contrats (docs/conception/contrats-api.md).
//
// Elle reproduit aussi les projections de droits (D-015, L04) pour que les écrans soient
// construits dès maintenant avec les bons champs absents. Ses calculs (durées, pauses,
// repos, alertes) sont SIMPLIFIÉS : ce ne sont pas les règles officielles, qui seront dans
// packages/rules-ts (affichage) et dans le backend Python (qui fait foi).
//
// Scénarios, à ajouter à l'adresse : ?simulation=reveil (serveur endormi 8 s) ou
// ?simulation=panne (serveur qui ne répond jamais). ?simulation=normal pour revenir.

import type { ApiClient } from '../client';
import { ApiError, ServerUnavailableError } from '../errors';
import type {
  Absence, AdminDepartment, AdminEmployee, AdminPermissions, AdminUser, Alert, ContractCreateInput, DayNote,
  DraftSaveRequest, DraftSaveResponse, EmployeeCreateInput, ExternalShift, Grant, GrantLevel, Level, Me, MySchedule,
  MyScheduleWeek, OnCallMonth, OnCallPerson, OnCallSlot, PaletteColor, Shift, ShiftInput, TemporaryPassword,
  UserCreated, UserCreateInput, WeekDay, WeekEmployee, WeekMode, WeekView,
  StoreOpeningDay, AbsenceCreateInput,
} from '../types';
import * as admin from './admin';
import { addDays, daysBetween, isValidIsoWeek, todayInParis, weekDates, weekStart } from '../../lib/dates';
import { shiftMinutes } from '../../lib/durations';
import { contractAlert, restAlerts as sharedRestAlerts, shiftIdsByDay, type TimedEntry } from '../../lib/rules';
import {
  BASE_WEEK, SETTINGS, absences as allAbsences, departments, draftOverrides, employees, holidays,
  lastPublishedWeek, lastSavedWeek, notes as allNotes, rotatingEmployees, templates, users,
  type MockEmployee, type MockUser,
} from './data';

// La « session » simulée est gardée dans sessionStorage pour survivre à un rechargement.
// SIMULATION SEULEMENT : la vraie session est un cookie HttpOnly que le JavaScript ne lit
// jamais (contrats §2.5). Aucun mot de passe n'est stocké.
const SESSION_KEY = 'raynox-simulation-utilisateur';
const SCENARIO_KEY = 'raynox-simulation-scenario';

type Scenario = 'normal' | 'reveil' | 'panne';

function readScenario(): Scenario {
  const fromUrl = new URLSearchParams(window.location.search).get('simulation');
  if (fromUrl === 'normal' || fromUrl === 'reveil' || fromUrl === 'panne') {
    sessionStorage.setItem(SCENARIO_KEY, fromUrl);
    return fromUrl;
  }
  const saved = sessionStorage.getItem(SCENARIO_KEY);
  return saved === 'reveil' || saved === 'panne' ? saved : 'normal';
}

const latency = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 230));

export class MockApiClient implements ApiClient {
  private readonly scenario = readScenario();
  private readonly asleepUntil = this.scenario === 'reveil' ? Date.now() + 8_000 : 0;

  /** Simule le trajet réseau : un serveur endormi répond 504, comme le proxy Netlify. */
  private async network() {
    await latency();
    if (this.scenario === 'panne' || Date.now() < this.asleepUntil) {
      throw new ServerUnavailableError(504);
    }
  }

  /** allowPendingPassword: only /me and the password change itself work before the first password (contracts §324). */
  private currentUser(allowPendingPassword = false): MockUser {
    const id = sessionStorage.getItem(SESSION_KEY);
    const user = users.find((u) => u.id === id);
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Vous devez vous connecter.', { reason: 'NO_SESSION' });
    if (user.mustChangePassword && !allowPendingPassword) {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Choisissez votre mot de passe avant de continuer.');
    }
    return user;
  }

  async health() {
    await this.network();
  }

  async healthDb() {
    await this.network();
  }

  async me(): Promise<Me> {
    await this.network();
    return buildMe(this.currentUser(true));
  }

  async login(username: string, password: string) {
    await this.network();
    const user = users.find((u) => u.username === username.trim().toLowerCase());
    // Même message que le compte existe ou non (L05 §4.7). A deactivated account cannot log in.
    if (!user || user.isActive === false || !admin.passwordMatches(user, password)) {
      throw new ApiError(400, 'INVALID_CREDENTIALS', 'Identifiant ou mot de passe incorrect.');
    }
    sessionStorage.setItem(SESSION_KEY, user.id);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    await this.network();
    admin.changeOwnPassword(this.currentUser(true), currentPassword, newPassword);
  }

  async createAbsence(input: AbsenceCreateInput, idempotencyKey: string): Promise<Absence> {
    await this.network();
    return createAbsence(this.currentUser(), input, idempotencyKey);
  }

  async deleteAbsence(absenceId: string): Promise<void> {
    await this.network();
    deleteAbsence(this.currentUser(), absenceId);
  }

  async logout() {
    await this.network();
    sessionStorage.removeItem(SESSION_KEY);
  }

  async getWeek(departmentId: string, isoWeek: string, mode?: WeekMode): Promise<WeekView> {
    await this.network();
    return buildWeek(this.currentUser(), departmentId, isoWeek, mode);
  }

  async getMySchedule(isoWeek: string): Promise<MySchedule> {
    await this.network();
    return buildMySchedule(this.currentUser(), isoWeek);
  }

  async saveDraft(departmentId: string, isoWeek: string, body: DraftSaveRequest, idempotencyKey: string): Promise<DraftSaveResponse> {
    await this.network();
    return saveDraft(this.currentUser(), departmentId, isoWeek, body, idempotencyKey);
  }

  async getOnCallMonth(month: string): Promise<OnCallMonth> {
    await this.network();
    return buildOnCallMonth(this.currentUser(), month);
  }

  async setOnCall(date: string, slot: OnCallSlot, userId: string | null): Promise<OnCallMonth> {
    await this.network();
    return setOnCall(this.currentUser(), date, slot, userId);
  }

  // ----- Administration (simulated in admin.ts) -----

  async reauthenticate(password: string): Promise<void> {
    await this.network();
    this.currentUser();
    admin.reauthenticate(password);
  }

  async adminListEmployees(): Promise<AdminEmployee[]> {
    await this.network();
    return admin.listEmployees(this.currentUser());
  }

  async adminCreateEmployee(input: EmployeeCreateInput, idempotencyKey: string): Promise<AdminEmployee> {
    await this.network();
    return admin.createEmployee(this.currentUser(), input, idempotencyKey);
  }

  async adminCreateContract(employeeId: string, input: ContractCreateInput, idempotencyKey: string): Promise<AdminEmployee> {
    await this.network();
    return admin.createContract(this.currentUser(), employeeId, input, idempotencyKey);
  }

  async adminSetEmployeeActive(employeeId: string, active: boolean): Promise<AdminEmployee> {
    await this.network();
    return admin.setEmployeeActive(this.currentUser(), employeeId, active);
  }

  async adminListUsers(): Promise<AdminUser[]> {
    await this.network();
    return admin.listUsers(this.currentUser());
  }

  async adminCreateUser(input: UserCreateInput, idempotencyKey: string): Promise<UserCreated> {
    await this.network();
    return admin.createUser(this.currentUser(), input, idempotencyKey);
  }

  async adminResetPassword(userId: string): Promise<TemporaryPassword> {
    await this.network();
    return admin.resetPassword(this.currentUser(), userId);
  }

  async adminSetUserActive(userId: string, active: boolean): Promise<AdminUser> {
    await this.network();
    return admin.setUserActive(this.currentUser(), userId, active);
  }

  async adminGetPermissions(): Promise<AdminPermissions> {
    await this.network();
    return admin.getPermissions(this.currentUser());
  }

  async adminSaveUserPermissions(
    userId: string, expected: Grant[], grants: { departmentId: string; level: GrantLevel }[],
  ): Promise<Grant[]> {
    await this.network();
    return admin.saveUserPermissions(this.currentUser(), userId, expected, grants);
  }

  async adminListDepartments(): Promise<AdminDepartment[]> {
    await this.network();
    return admin.listDepartments(this.currentUser());
  }

  async adminUpdateDepartment(departmentId: string, patch: { paletteColor: PaletteColor }): Promise<AdminDepartment> {
    await this.network();
    return admin.updateDepartment(this.currentUser(), departmentId, patch.paletteColor);
  }

  async adminListStoreOpenings(): Promise<StoreOpeningDay[]> {
    await this.network();
    return admin.listStoreOpenings(this.currentUser());
  }

  async adminSaveStoreOpening(day: StoreOpeningDay): Promise<StoreOpeningDay> {
    await this.network();
    return admin.saveStoreOpening(this.currentUser(), day);
  }
}

// ---------------------------------------------------------------------------
// Droits
// ---------------------------------------------------------------------------

// ---------- Absences (§3.7) ----------

const absenceAnswers = new Map<string, Absence>();
let absenceCount = 0;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Who may declare: SA, or Edit on the employee's home department. Unknown or invisible employee: 404. */
function absenceEmployee(user: MockUser, employeeId: string): MockEmployee {
  const employee = employees.find((e) => e.id === employeeId);
  if (!employee || !levelOn(user, employee.homeDepartmentId)) throw new ApiError(404, 'NOT_FOUND', 'Salarié introuvable.');
  if (levelOn(user, employee.homeDepartmentId) !== 'EDIT') {
    throw new ApiError(403, 'FORBIDDEN_DEPARTMENT', 'Seul un éditeur du rayon peut déclarer une absence.');
  }
  return employee;
}

function createAbsence(user: MockUser, input: AbsenceCreateInput, idempotencyKey: string): Absence {
  const known = absenceAnswers.get(idempotencyKey);
  if (known) return known; // a retry of the same declaration never creates a second one
  const employee = absenceEmployee(user, input.employeeId);
  const invalidField = (path: string, message: string) =>
    new ApiError(422, 'VALIDATION_ERROR', message, { fields: [{ path, code: 'INVALID' }] });
  if (input.kind !== 'ABSENT' && input.kind !== 'LEAVE') throw invalidField('kind', 'Type d’absence inconnu.');
  if (!ISO_DATE.test(input.startDate) || !ISO_DATE.test(input.endDate)) throw invalidField('startDate', 'Date invalide.');
  if (input.endDate < input.startDate) throw invalidField('endDate', 'La fin est avant le début.');
  if (daysBetween(input.startDate, input.endDate) > 366) throw invalidField('endDate', 'Une absence dure au plus 366 jours.');
  const overlap = allAbsences.some((a) => a.employeeId === employee.id && a.startDate <= input.endDate && input.startDate <= a.endDate);
  if (overlap) throw new ApiError(422, 'ABSENCE_OVERLAP', 'Une absence est déjà notée sur ces dates.');
  const absence: Absence = { id: `a-new-${++absenceCount}`, employeeId: employee.id, kind: input.kind, startDate: input.startDate, endDate: input.endDate };
  allAbsences.push(absence);
  absenceAnswers.set(idempotencyKey, absence);
  return absence;
}

function deleteAbsence(user: MockUser, absenceId: string): void {
  const i = allAbsences.findIndex((a) => a.id === absenceId);
  if (i < 0) throw new ApiError(404, 'NOT_FOUND', 'Cette absence n’existe plus.');
  absenceEmployee(user, allAbsences[i]!.employeeId);
  allAbsences.splice(i, 1);
}

function levelOn(user: MockUser, departmentId: string): Level | null {
  if (user.globalRole === 'SUPER_ADMIN') return 'EDIT';
  return user.levels[departmentId] ?? null;
}

/** Version d'un rayon que cet utilisateur peut voir : jamais le brouillon sans Édition (C4). */
function visibleVersion(user: MockUser, departmentId: string): WeekMode {
  return levelOn(user, departmentId) === 'EDIT' ? 'draft' : 'published';
}

function buildMe(user: MockUser): Me {
  const isSA = user.globalRole === 'SUPER_ADMIN';
  return {
    user: {
      id: user.id, username: user.username, displayName: user.displayName,
      globalRole: user.globalRole, employeeId: user.employeeId, mustChangePassword: user.mustChangePassword === true,
    },
    security: {
      mfaRequired: isSA || Object.values(user.levels).includes('EDIT'),
      mfaEnrolled: true,
      mfaVerified: true,
      recentlyReauthenticatedUntil: null,
      session: { idleTimeoutSeconds: isSA ? 900 : 1800, absoluteExpiresAt: new Date(Date.now() + 12 * 3600_000).toISOString() },
    },
    departments: departments.map((dep) => {
      const level = levelOn(user, dep.id);
      const edit = level === 'EDIT';
      return {
        ...dep,
        level,
        can: level
          ? { readPublished: true, readDraft: edit, edit, publish: edit, manageAbsences: edit, manageNotes: edit, seeContracts: edit }
          : { readPublished: false },
      };
    }),
    capabilities: { isSuperAdmin: isSA, searchEmployees: isSA || Object.values(user.levels).includes('EDIT'), administration: isSA, preview: false },
    preview: null,
  };
}

// ---------------------------------------------------------------------------
// Créneaux simulés
// ---------------------------------------------------------------------------

/**
 * Brouillons sauvegardés pendant la visite (§3.4), en mémoire seulement : un rechargement
 * de la page revient aux données de départ. Clé « rayon|semaine ».
 */
interface SavedDraft {
  shifts: Shift[];
  version: number;
  lastSaveKey: string;
  updatedAt: string;
  updatedBy: string;
}
const savedDrafts = new Map<string, SavedDraft>();
const draftKey = (departmentId: string, isoWeek: string) => `${departmentId}|${isoWeek}`;
let createdCount = 0;

function weekInfo(departmentId: string, isoWeek: string) {
  // Les semaines « YYYY-Www » se comparent correctement comme des chaînes.
  return {
    published: isoWeek <= (lastPublishedWeek[departmentId] ?? ''),
    saved: isoWeek <= (lastSavedWeek[departmentId] ?? '') || savedDrafts.has(draftKey(departmentId, isoWeek)),
  };
}

function planningShifts(departmentId: string, isoWeek: string, version: WeekMode): Shift[] {
  const saved = version === 'draft' ? savedDrafts.get(draftKey(departmentId, isoWeek)) : undefined;
  if (saved) return saved.shifts.map((s) => ({ ...s }));
  return templateShifts(departmentId, isoWeek, version);
}

/** Version du brouillon : celle de la dernière sauvegarde, sinon une valeur fictive stable. */
function currentDraftVersion(departmentId: string, isoWeek: string): number {
  const saved = savedDrafts.get(draftKey(departmentId, isoWeek));
  if (saved) return saved.version;
  if (isoWeek > (lastSavedWeek[departmentId] ?? '')) return 0;
  const draft = dayKeys(templateShifts(departmentId, isoWeek, 'draft'));
  const published = dayKeys(templateShifts(departmentId, isoWeek, 'published'));
  const differs = [...new Set([...draft.keys(), ...published.keys()])].some((k) => draft.get(k) !== published.get(k));
  return differs ? 7 : 5;
}

/** Créneaux tirés des modèles de semaine (data.ts), avant toute sauvegarde. */
function templateShifts(departmentId: string, isoWeek: string, version: WeekMode): Shift[] {
  const published = isoWeek <= (lastPublishedWeek[departmentId] ?? '');
  const saved = isoWeek <= (lastSavedWeek[departmentId] ?? '');
  if (version === 'published' ? !published : !saved) return [];
  const overrides = version === 'draft' ? (draftOverrides[departmentId]?.[isoWeek] ?? {}) : {};
  const dates = weekDates(isoWeek);
  const result: Shift[] = [];
  const oddWeek = Number(isoWeek.slice(-2)) % 2 === 1;
  for (const [employeeId, template] of Object.entries(templates[departmentId] ?? {})) {
    // Semaine impaire : certains temps partiels décalent leurs jours d'un cran (data.ts).
    const week = oddWeek && rotatingEmployees.has(employeeId) ? [...template.slice(1), template[0]] : template;
    dates.forEach((date, i) => {
      // Données plus réalistes : un manager ne planifie pas quelqu'un pendant ses congés.
      // (Les absences imprévues, elles, laissent le créneau en place, « neutralisé ».)
      if (absenceOn(employeeId, date)?.kind === 'LEAVE') return;
      const slots = overrides[`${employeeId}|${date}`] ?? week[i] ?? [];
      slots.forEach(([start, end], k) => {
        result.push({
          id: `s-${departmentId}-${employeeId}-${date}-${k}`,
          employeeId, workDate: date, start, end, endsNextDay: false,
          workedMinutes: shiftMinutes(start, end, false), neutralized: false,
        });
      });
    });
  }
  return result;
}

const absenceOn = (employeeId: string, date: string) =>
  allAbsences.find((a) => a.employeeId === employeeId && a.startDate <= date && date <= a.endDate);

const touchesWeek = (a: Absence, start: string, end: string) => a.startDate <= end && a.endDate >= start;

const displayName = (e: MockEmployee) => `${e.firstName} ${e.lastName}`;

/** Clé « salarié|date » → horaires du jour, pour comparer brouillon et publication. */
function dayKeys(shifts: Shift[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of shifts) {
    const key = `${s.employeeId}|${s.workDate}`;
    map.set(key, [map.get(key), `${s.start}-${s.end}`].filter(Boolean).join(','));
  }
  return map;
}


/** Pause PER_DAY_FLOOR (simplifiée) : 3 min par heure entière travaillée dans la journée. */
const breakFor = (workedMinutes: number) => Math.floor(workedMinutes / 60) * SETTINGS.breakMinutesPerHour;

function perDay(entries: TimedEntry[], dates: string[]) {
  return dates.map((date) => {
    const worked = entries
      .filter((e) => e.date === date && e.counted)
      .reduce((sum, e) => sum + shiftMinutes(e.start, e.end, false), 0);
    return { date, workedMinutes: worked, breakMinutes: breakFor(worked) };
  });
}

const restAlerts = (employeeId: string, entries: TimedEntry[], dates: string[]) =>
  sharedRestAlerts(employeeId, entries, dates, SETTINGS.minDailyRestMinutes);

function weekDays(dates: string[]): WeekDay[] {
  return dates.map((date, i) => ({
    date, isoWeekday: i + 1,
    holiday: holidays[date] ? { label: holidays[date] } : null,
    dstChange: null,
  }));
}

/** Date de publication fictive : le jeudi précédant la semaine, 17:05 à Paris. */
const fakePublishedAt = (isoWeek: string) => `${addDays(weekStart(isoWeek), -4)}T15:05:00Z`;

// ---------------------------------------------------------------------------
// §3.3 Vue semaine
// ---------------------------------------------------------------------------

function buildWeek(user: MockUser, departmentId: string, isoWeek: string, requested?: WeekMode): WeekView {
  const department = departments.find((d) => d.id === departmentId);
  if (!department) throw new ApiError(404, 'NOT_FOUND', "Cette semaine ou ce rayon n'existe pas.");
  if (!isValidIsoWeek(isoWeek)) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Semaine invalide.', { fields: [{ path: 'isoWeek', code: 'INVALID_WEEK' }] });
  }
  const level = levelOn(user, departmentId);
  if (!level) {
    throw new ApiError(403, 'FORBIDDEN_DEPARTMENT', "Vous n'avez pas accès au planning de ce rayon.", { departmentId });
  }
  const mode: WeekMode = requested ?? (level === 'EDIT' ? 'draft' : 'published');
  if (mode === 'draft' && level !== 'EDIT') {
    throw new ApiError(403, 'FORBIDDEN', 'Action réservée aux personnes qui ont l’Édition.', { requiredLevel: 'EDIT' });
  }
  const isEditor = level === 'EDIT';
  const ownId = user.employeeId;
  const dates = weekDates(isoWeek);
  const [startDate, endDate] = [dates[0]!, dates[6]!];
  const info = weekInfo(departmentId, isoWeek);
  const today = todayInParis();

  const shifts = planningShifts(departmentId, isoWeek, mode).map((s) => ({
    ...s, neutralized: Boolean(absenceOn(s.employeeId, s.workDate)),
  }));
  const publishedShifts = planningShifts(departmentId, isoWeek, 'published');

  // Salariés : rayon habituel = R, plus les renforts entrants (D-010).
  // A deactivated employee leaves the list, unless shifts still point to them.
  const listedIds = new Set(employees.filter((e) => e.homeDepartmentId === departmentId && e.isActive !== false).map((e) => e.id));
  shifts.forEach((s) => listedIds.add(s.employeeId));
  const listed = employees.filter((e) => listedIds.has(e.id));

  const external: ExternalShift[] = departments
    .filter((d) => d.id !== departmentId)
    .flatMap((other) =>
      planningShifts(other.id, isoWeek, visibleVersion(user, other.id))
        .filter((s) => listedIds.has(s.employeeId))
        .map((s): ExternalShift => ({
          employeeId: s.employeeId, workDate: s.workDate, start: s.start, end: s.end, endsNextDay: false,
          departmentId: other.id,
          kind: employees.find((e) => e.id === s.employeeId)?.homeDepartmentId === departmentId ? 'OUTGOING_REINFORCEMENT' : 'OTHER',
        })),
    );

  const weekAbsences = allAbsences.filter((a) => listedIds.has(a.employeeId) && touchesWeek(a, startDate, endDate));

  // Différences brouillon / publication (D-009)
  const draftKeys = dayKeys(shifts);
  const pubKeys = dayKeys(publishedShifts);
  const changedDays = info.published && mode === 'draft'
    ? [...new Set([...draftKeys.keys(), ...pubKeys.keys()])]
        .filter((k) => draftKeys.get(k) !== pubKeys.get(k))
        .map((k) => { const [employeeId, date] = k.split('|'); return { employeeId: employeeId!, date: date! }; })
    : [];

  const alerts: Alert[] = [];
  const employeeRows: WeekEmployee[] = listed.map((e) => {
    const here: TimedEntry[] = shifts.filter((s) => s.employeeId === e.id)
      .map((s) => ({ date: s.workDate, start: s.start, end: s.end, counted: !s.neutralized }));
    const elsewhere: TimedEntry[] = external.filter((x) => x.employeeId === e.id)
      .map((x) => ({ date: x.workDate, start: x.start, end: x.end, counted: !absenceOn(e.id, x.workDate) }));
    const daysHere = perDay(here, dates);
    const daysAll = perDay([...here, ...elsewhere], dates);
    const workedAll = daysAll.reduce((s, d) => s + d.workedMinutes, 0);
    const workedHere = daysHere.reduce((s, d) => s + d.workedMinutes, 0);
    const membership = e.homeDepartmentId === departmentId ? 'MEMBER' : 'REINFORCEMENT_ONLY';
    const hasAbsence = weekAbsences.some((a) => a.employeeId === e.id);

    alerts.push(...restAlerts(e.id, [...here, ...elsewhere], dates));
    shiftIdsByDay(shifts.filter((s) => s.employeeId === e.id && s.neutralized)).forEach((ids, date) =>
      alerts.push({ code: 'SHIFT_DURING_ABSENCE', severity: 'WARNING', employeeId: e.id, date, shiftIds: ids, details: {} }));
    shiftIdsByDay(shifts.filter((s) => s.employeeId === e.id && holidays[s.workDate])).forEach((ids, date) =>
      alerts.push({ code: 'HOLIDAY_WORKED', severity: 'INFO', employeeId: e.id, date, shiftIds: ids, details: { label: holidays[date] } }));

    const delta = workedAll - e.weeklyContractMinutes;
    if (membership === 'MEMBER') {
      if (hasAbsence) {
        alerts.push({ code: 'ABSENCE_IN_WEEK', severity: 'INFO', employeeId: e.id, date: startDate, details: {} });
      } else {
        const alert = contractAlert(e.id, startDate, delta, e.weeklyContractMinutes);
        if (alert) alerts.push(alert);
      }
    }

    const full: WeekEmployee = {
      id: e.id, firstName: e.firstName, lastName: e.lastName, displayName: displayName(e),
      homeDepartmentId: e.homeDepartmentId, membership,
      totals: {
        workedMinutes: workedAll,
        breakMinutes: daysAll.reduce((s, d) => s + d.breakMinutes, 0),
        workedMinutesThisDepartment: workedHere,
      },
      days: daysHere,
    };
    // Contrat : SA et Éd(R), jamais pour un renfort entrant (E-05, E-06) ; sa propre ligne (Conc.)
    const seesContract = (isEditor && membership === 'MEMBER') || e.id === ownId;
    if (seesContract) {
      full.weeklyContractMinutes = e.weeklyContractMinutes;
      full.totals.contractDeltaStatus = hasAbsence ? 'NOT_COMPUTED_ABSENCE' : 'COMPUTED';
      if (!hasAbsence) full.totals.contractDeltaMinutes = delta;
    }
    if (!isEditor && e.id !== ownId) {
      // Lecture (C2) : rien de ses heures dans les autres rayons.
      delete full.totals.workedMinutes;
      full.totals.breakMinutes = daysHere.reduce((s, d) => s + d.breakMinutes, 0);
    }
    return full;
  });

  // D-022 : modification à moins de 7 jours, jamais bloquante, éditeurs seulement.
  if (mode === 'draft') {
    const candidates = info.published
      ? changedDays
      : [...draftKeys.keys()].map((k) => { const [employeeId, date] = k.split('|'); return { employeeId: employeeId!, date: date! }; });
    for (const { employeeId, date } of candidates) {
      const daysAhead = daysBetween(today, date);
      if (daysAhead >= SETTINGS.shortNoticeDays) continue;
      const key = `${employeeId}|${date}`;
      const change = !pubKeys.has(key) ? 'ADDED' : !draftKeys.has(key) ? 'REMOVED' : 'MODIFIED';
      alerts.push({
        code: 'SHORT_NOTICE_CHANGE', severity: 'WARNING', employeeId, date,
        details: { daysAhead, shortNoticeDays: SETTINGS.shortNoticeDays, change },
      });
    }
  }

  const weekNotes: DayNote[] = allNotes
    .filter((n) => (n.departmentId === departmentId || n.departmentId === null) && n.date >= startDate && n.date <= endDate)
    .map((n) => ({ id: n.id, date: n.date, scope: n.departmentId ? 'DEPARTMENT' : 'STORE', body: n.body }));

  const countedHere = (list: Shift[]) =>
    list.filter((s) => !absenceOn(s.employeeId, s.workDate)).reduce((sum, s) => sum + s.workedMinutes, 0);

  const publication = info.published
    ? {
        number: departmentId === 'd-cai' && isoWeek === BASE_WEEK ? 2 : 1,
        publishedAt: fakePublishedAt(isoWeek),
        publishedBy: { displayName: 'Camille Rolland' },
      }
    : undefined;
  const hasChanges = changedDays.length > 0;
  const draftVersion = currentDraftVersion(departmentId, isoWeek);
  const saved = savedDrafts.get(draftKey(departmentId, isoWeek));

  const view: WeekView = {
    mode: mode === 'draft' ? 'DRAFT' : 'PUBLISHED',
    week: { isoWeek, startDate, endDate, days: weekDays(dates) },
    department: { id: department.id, name: department.name, paletteColor: department.paletteColor },
    planning: {
      exists: info.saved,
      state: isEditor
        ? !info.saved ? 'NEVER_SAVED' : !info.published ? 'DRAFT_ONLY' : hasChanges ? 'PUBLISHED_WITH_CHANGES' : 'PUBLISHED'
        : info.published ? 'PUBLISHED' : 'NOT_PUBLISHED',
    },
    permissions: {
      level, canEdit: isEditor, canPublish: isEditor, canManageAbsences: isEditor,
      canManageNotes: isEditor, canSeeContracts: isEditor,
    },
    settings: { ...SETTINGS, today },
    departmentTotals: {
      workedMinutesInDepartment: countedHere(shifts),
      teamWorkedMinutesAllDepartments: employeeRows.reduce((s, e) => s + (e.totals.workedMinutes ?? 0), 0),
    },
    employees: employeeRows,
    shifts,
    externalShifts: isEditor ? external : external.filter((x) => x.employeeId === ownId),
    neighbors: { previous: [], next: [] }, // non simulé
    absences: isEditor || info.published ? weekAbsences : [],
    notes: isEditor || info.published ? weekNotes : [],
    alerts: isEditor ? alerts : alerts.filter((a) => a.employeeId === ownId && a.code !== 'SHORT_NOTICE_CHANGE'),
  };

  if (isEditor) {
    Object.assign(view.planning, {
      draftVersion, notesVersion: 1,
      ...(info.saved && {
        draftUpdatedAt: saved?.updatedAt ?? `${addDays(today, -1)}T08:51:00Z`,
        draftUpdatedBy: { displayName: saved?.updatedBy ?? 'Camille Rolland' },
      }),
    });
    if (publication) {
      view.planning.lastPublication = { ...publication, sourceDraftVersion: 5, sourceNotesVersion: 1 };
      if (mode === 'draft') {
        view.planning.unpublishedChanges = {
          changedShiftCount: changedDays.length,
          affectedEmployeeIds: [...new Set(changedDays.map((c) => c.employeeId))],
          changedDays,
          notesChanged: false,
          publishedWorkedMinutesInDepartment: countedHere(publishedShifts),
        };
      }
    }
  } else {
    if (publication) view.planning.lastPublication = publication;
    delete view.departmentTotals.teamWorkedMinutesAllDepartments;
  }
  return view;
}

// ---------------------------------------------------------------------------
// §3.4 Sauvegarde par lot du brouillon (contrôles simplifiés, dans l'ordre du contrat)
// ---------------------------------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function saveDraft(
  user: MockUser, departmentId: string, isoWeek: string, body: DraftSaveRequest, idempotencyKey: string,
): DraftSaveResponse {
  if (!departments.some((d) => d.id === departmentId) || !isValidIsoWeek(isoWeek)) {
    throw new ApiError(404, 'NOT_FOUND', "Cette semaine ou ce rayon n'existe pas.");
  }
  if (levelOn(user, departmentId) !== 'EDIT') {
    throw new ApiError(403, 'FORBIDDEN', 'Action réservée aux personnes qui ont l’Édition.', { requiredLevel: 'EDIT' });
  }
  const key = draftKey(departmentId, isoWeek);
  const saved = savedDrafts.get(key);
  const current = currentDraftVersion(departmentId, isoWeek);
  const answer = (replayed: boolean, createdIds: Record<string, string> = {}): DraftSaveResponse => ({
    draftVersion: currentDraftVersion(departmentId, isoWeek), replayed, createdIds,
    week: buildWeek(user, departmentId, isoWeek, 'draft'),
  });

  // Étape 3 : même clé, et la version a déjà avancé d'un cran → c'est un réessai, on ne refait rien.
  if (saved && saved.lastSaveKey === idempotencyKey && saved.version === body.expectedDraftVersion + 1) {
    return answer(true);
  }
  const { create, update, delete: remove } = body.changes;
  if (create.length + update.length + remove.length === 0) return answer(false);
  if (body.expectedDraftVersion !== current) {
    throw new ApiError(409, 'VERSION_CONFLICT', "Ce planning a été modifié par quelqu'un d'autre. Vos modifications n'ont pas été enregistrées.", {
      expectedDraftVersion: body.expectedDraftVersion, currentDraftVersion: current,
    });
  }

  const byId = new Map(planningShifts(departmentId, isoWeek, 'draft').map((s) => [s.id, s]));
  if ([...update.map((u) => u.id), ...remove].some((id) => !byId.has(id))) {
    throw new ApiError(404, 'NOT_FOUND', "Un des créneaux n'existe plus dans ce brouillon.");
  }
  const dates = weekDates(isoWeek);
  for (const input of [...create, ...update]) checkShiftInput(input, dates);

  remove.forEach((id) => byId.delete(id));
  update.forEach((u) => byId.set(u.id, toShift(u.id, u)));
  const createdIds: Record<string, string> = {};
  create.forEach((c) => {
    const id = `s-new-${++createdCount}`;
    createdIds[c.ref] = id;
    byId.set(id, toShift(id, c));
  });

  const result = [...byId.values()];
  const conflicts = overlaps(result);
  if (conflicts.length) {
    throw new ApiError(422, 'SHIFT_OVERLAP', 'Deux créneaux du même salarié se chevauchent.', { conflicts });
  }
  savedDrafts.set(key, {
    shifts: result, version: current + 1, lastSaveKey: idempotencyKey,
    updatedAt: new Date().toISOString(), updatedBy: user.displayName,
  });
  return answer(false, createdIds);
}

function checkShiftInput(input: ShiftInput, dates: string[]) {
  if (!employees.some((e) => e.id === input.employeeId)) {
    throw new ApiError(422, 'EMPLOYEE_INACTIVE', 'Ce salarié n’existe pas ou n’est plus actif.');
  }
  if (!dates.includes(input.workDate)) {
    throw new ApiError(422, 'SHIFT_OUTSIDE_WEEK', 'Un créneau est en dehors de la semaine.');
  }
  // Simulation : les créneaux de nuit (endsNextDay) ne sont pas gérés.
  if (!TIME.test(input.start) || !TIME.test(input.end) || input.endsNextDay || input.end <= input.start) {
    throw new ApiError(422, 'SHIFT_INVALID_TIMES', 'Horaires invalides : la fin doit être après le début.', {
      employeeId: input.employeeId, workDate: input.workDate,
    });
  }
}

const toShift = (id: string, input: ShiftInput): Shift => ({
  id, employeeId: input.employeeId, workDate: input.workDate, start: input.start, end: input.end,
  endsNextDay: false, workedMinutes: shiftMinutes(input.start, input.end, false), neutralized: false,
});

/** R-8 simplifié : chevauchements d'un même salarié le même jour, tous d'un coup. */
function overlaps(shifts: Shift[]) {
  const conflicts: { employeeId: string; workDate: string; shiftIds: string[] }[] = [];
  const sorted = [...shifts].sort((a, b) =>
    `${a.employeeId}|${a.workDate}|${a.start}`.localeCompare(`${b.employeeId}|${b.workDate}|${b.start}`));
  for (let i = 1; i < sorted.length; i++) {
    const [a, b] = [sorted[i - 1]!, sorted[i]!];
    if (a.employeeId === b.employeeId && a.workDate === b.workDate && b.start < a.end) {
      conflicts.push({ employeeId: a.employeeId, workDate: a.workDate, shiftIds: [a.id, b.id] });
    }
  }
  return conflicts;
}

// ---------------------------------------------------------------------------
// §3.6 Mon planning
// ---------------------------------------------------------------------------

function buildMySchedule(user: MockUser, isoWeek: string): MySchedule {
  const employee = employees.find((e) => e.id === user.employeeId);
  if (!employee) return { hasEmployeeProfile: false, weeks: [] };
  const home = departments.find((d) => d.id === employee.homeDepartmentId)!;
  const dates = weekDates(isoWeek);
  const [startDate, endDate] = [dates[0]!, dates[6]!];

  // Toujours la version PUBLIÉE, même pour un éditeur (D-009).
  const shifts = departments.flatMap((dep) =>
    planningShifts(dep.id, isoWeek, 'published')
      .filter((s) => s.employeeId === employee.id)
      .map((s) => ({
        id: s.id, workDate: s.workDate, start: s.start, end: s.end, endsNextDay: s.endsNextDay,
        workedMinutes: s.workedMinutes,
        department: { id: dep.id, name: dep.name, paletteColor: dep.paletteColor },
        isReinforcement: dep.id !== home.id,
        neutralized: Boolean(absenceOn(employee.id, s.workDate)),
      })),
  );
  const entries: TimedEntry[] = shifts.map((s) => ({ date: s.workDate, start: s.start, end: s.end, counted: !s.neutralized }));
  const days = perDay(entries, dates);
  const myAbsences = allAbsences.filter((a) => a.employeeId === employee.id && touchesWeek(a, startDate, endDate));
  const worked = days.reduce((s, d) => s + d.workedMinutes, 0);
  const homePublished = weekInfo(home.id, isoWeek).published;
  const statusDepartments = new Set([home.id, ...shifts.map((s) => s.department.id)]);

  const week: MyScheduleWeek = {
    isoWeek, startDate, endDate,
    days: days.map((d) => ({
      ...d, holiday: holidays[d.date] ? { label: holidays[d.date]! } : null, dstChange: null, changedInLatestPublication: false,
    })),
    publicationStatus: [...statusDepartments].map((id) => {
      const published = weekInfo(id, isoWeek).published;
      return { departmentId: id, published, ...(published && { publishedAt: fakePublishedAt(isoWeek) }) };
    }),
    shifts,
    absences: myAbsences.map(({ employeeId: _omit, ...a }) => a),
    notes: homePublished
      ? allNotes
          .filter((n) => (n.departmentId === home.id || n.departmentId === null) && n.date >= startDate && n.date <= endDate)
          .map((n) => ({ date: n.date, scope: n.departmentId ? 'DEPARTMENT' : 'STORE', ...(n.departmentId && { departmentId: n.departmentId }), body: n.body }))
      : [],
    totals: {
      workedMinutes: worked,
      breakMinutes: days.reduce((s, d) => s + d.breakMinutes, 0),
      weeklyContractMinutes: employee.weeklyContractMinutes,
      contractDeltaStatus: myAbsences.length ? 'NOT_COMPUTED_ABSENCE' : 'COMPUTED',
      ...(!myAbsences.length && { contractDeltaMinutes: worked - employee.weeklyContractMinutes }),
    },
    alerts: restAlerts(employee.id, entries, dates),
  };
  return {
    hasEmployeeProfile: true,
    employee: { id: employee.id, displayName: displayName(employee), homeDepartment: { id: home.id, name: home.name, paletteColor: home.paletteColor } },
    weeks: [week],
  };
}

// ---------------------------------------------------------------------------
// Permanences du magasin (L11 F-8)
// ---------------------------------------------------------------------------

const canManageOnCall = (user: MockUser) => user.globalRole === 'SUPER_ADMIN' || user.manageOnCall === true;

/** Responsables : le propriétaire et toute personne avec Édition sur au moins un rayon (réponse 1A). */
function onCallCandidates(): OnCallPerson[] {
  return users
    .filter((u) => u.globalRole === 'SUPER_ADMIN' || Object.values(u.levels).includes('EDIT'))
    .map((u) => ({ userId: u.id, displayName: u.displayName }));
}

/** « date|MORNING » -> id du compte. Les valeurs de départ tournent entre les responsables. */
const onCall = new Map<string, string>();
let onCallSeeded = false;

function seedOnCall() {
  if (onCallSeeded) return;
  onCallSeeded = true;
  const people = onCallCandidates();
  const start = addDays(todayInParis(), -40);
  for (let i = 0; i < 100; i++) {
    const date = addDays(start, i);
    if (i % 11 === 7) continue; // quelques demi-journées « à pourvoir », pour l'exemple
    const morning = people[i % people.length];
    const afternoon = people[(i + 1) % people.length];
    if (morning) onCall.set(`${date}|MORNING`, morning.userId);
    if (afternoon && i % 13 !== 4) onCall.set(`${date}|AFTERNOON`, afternoon.userId);
  }
}

/** Responsables (avec une fiche salarié) en congés ou absents ce jour-là. */
function absentManagersOn(date: string): OnCallMonth['days'][number]['absentManagers'] {
  return users
    .filter((u) => u.employeeId && (u.globalRole === 'SUPER_ADMIN' || Object.values(u.levels).includes('EDIT')))
    .flatMap((u) => {
      const a = allAbsences.find((x) => x.employeeId === u.employeeId && x.startDate <= date && date <= x.endDate);
      return a ? [{ userId: u.id, displayName: u.displayName, kind: a.kind }] : [];
    });
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

function buildOnCallMonth(user: MockUser, month: string): OnCallMonth {
  if (!MONTH.test(month)) throw new ApiError(404, 'NOT_FOUND', 'Mois inconnu.');
  seedOnCall();
  const people = new Map(onCallCandidates().map((p) => [p.userId, p]));
  const who = (date: string, slot: OnCallSlot) => people.get(onCall.get(`${date}|${slot}`) ?? '') ?? null;
  const first = `${month}-01`;
  const days: OnCallMonth['days'] = [];
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) {
    const holiday = holidays[date];
    days.push({
      date,
      holiday: holiday ? { label: holiday } : null,
      morning: who(date, 'MORNING'),
      afternoon: who(date, 'AFTERNOON'),
      absentManagers: absentManagersOn(date),
    });
  }
  const canEdit = canManageOnCall(user);
  // Projection de droits (D-015) : la liste des responsables n'est envoyée qu'à qui peut modifier.
  return { month, canEdit, ...(canEdit ? { candidates: [...people.values()] } : {}), days };
}

function setOnCall(user: MockUser, date: string, slot: OnCallSlot, userId: string | null): OnCallMonth {
  // Le serveur revérifie TOUT : l'interface masque les listes, mais on ne fait jamais confiance au client.
  if (!canManageOnCall(user)) {
    throw new ApiError(403, 'FORBIDDEN', 'Vous ne pouvez pas modifier les permanences.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (slot !== 'MORNING' && slot !== 'AFTERNOON')) {
    throw new ApiError(404, 'NOT_FOUND', 'Demi-journée inconnue.');
  }
  if (userId !== null && !onCallCandidates().some((p) => p.userId === userId)) {
    throw new ApiError(422, 'ON_CALL_NOT_ELIGIBLE', 'Cette personne ne peut pas être de permanence.');
  }
  seedOnCall();
  const key = `${date}|${slot}`;
  if (userId === null) onCall.delete(key);
  else onCall.set(key, userId);
  return buildOnCallMonth(user, date.slice(0, 7));
}
