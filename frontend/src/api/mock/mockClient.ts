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
  Absence, Alert, DayNote, ExternalShift, Level, Me, MySchedule, MyScheduleWeek,
  Shift, WeekDay, WeekEmployee, WeekMode, WeekView,
} from '../types';
import { addDays, daysBetween, isValidIsoWeek, todayInParis, weekDates, weekStart } from '../../lib/dates';
import { shiftMinutes, timeToMinutes } from '../../lib/durations';
import {
  SETTINGS, absences as allAbsences, departments, draftOverrides, employees, holidays,
  lastPublishedWeek, lastSavedWeek, notes as allNotes, templates, users,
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

  private currentUser(): MockUser {
    const id = sessionStorage.getItem(SESSION_KEY);
    const user = users.find((u) => u.id === id);
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Vous devez vous connecter.', { reason: 'NO_SESSION' });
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
    return buildMe(this.currentUser());
  }

  async login(username: string, password: string) {
    await this.network();
    const user = users.find((u) => u.username === username.trim().toLowerCase());
    // Même message que le compte existe ou non (L05 §4.7).
    if (!user || password.length === 0) {
      throw new ApiError(400, 'INVALID_CREDENTIALS', 'Identifiant ou mot de passe incorrect.');
    }
    sessionStorage.setItem(SESSION_KEY, user.id);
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
}

// ---------------------------------------------------------------------------
// Droits
// ---------------------------------------------------------------------------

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
      globalRole: user.globalRole, employeeId: user.employeeId, mustChangePassword: false,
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

function weekInfo(departmentId: string, isoWeek: string) {
  // Les semaines « YYYY-Www » se comparent correctement comme des chaînes.
  return {
    published: isoWeek <= (lastPublishedWeek[departmentId] ?? ''),
    saved: isoWeek <= (lastSavedWeek[departmentId] ?? ''),
  };
}

function planningShifts(departmentId: string, isoWeek: string, version: WeekMode): Shift[] {
  const info = weekInfo(departmentId, isoWeek);
  if (version === 'published' ? !info.published : !info.saved) return [];
  const overrides = version === 'draft' ? (draftOverrides[departmentId]?.[isoWeek] ?? {}) : {};
  const dates = weekDates(isoWeek);
  const result: Shift[] = [];
  for (const [employeeId, week] of Object.entries(templates[departmentId] ?? {})) {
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

interface TimedEntry { date: string; start: string; end: string; counted: boolean }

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

/** Repos quotidien entre deux jours consécutifs travaillés (simplifié : semaine seule). */
function restAlerts(employeeId: string, entries: TimedEntry[], dates: string[]): Alert[] {
  const alerts: Alert[] = [];
  const bounds = dates.map((date) => {
    const day = entries.filter((e) => e.date === date);
    if (day.length === 0) return null;
    return {
      first: Math.min(...day.map((e) => timeToMinutes(e.start))),
      last: Math.max(...day.map((e) => timeToMinutes(e.end))),
      firstStart: day.reduce((a, b) => (a.start <= b.start ? a : b)).start,
      lastEnd: day.reduce((a, b) => (a.end >= b.end ? a : b)).end,
    };
  });
  for (let i = 1; i < dates.length; i++) {
    const prev = bounds[i - 1];
    const next = bounds[i];
    if (!prev || !next) continue;
    const rest = next.first + 1440 - prev.last;
    if (rest < SETTINGS.minDailyRestMinutes) {
      alerts.push({
        code: 'DAILY_REST_SHORT', severity: 'WARNING', employeeId, date: dates[i]!,
        details: {
          restMinutes: rest, thresholdMinutes: SETTINGS.minDailyRestMinutes,
          fromShift: { workDate: dates[i - 1], end: prev.lastEnd },
          toShift: { workDate: dates[i], start: next.firstStart },
        },
      });
    }
  }
  return alerts;
}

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
  const listedIds = new Set(employees.filter((e) => e.homeDepartmentId === departmentId).map((e) => e.id));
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
    shifts.filter((s) => s.employeeId === e.id && s.neutralized).forEach((s) =>
      alerts.push({ code: 'SHIFT_DURING_ABSENCE', severity: 'WARNING', employeeId: e.id, date: s.workDate, shiftIds: [s.id], details: {} }));
    shifts.filter((s) => s.employeeId === e.id && holidays[s.workDate]).forEach((s) =>
      alerts.push({ code: 'HOLIDAY_WORKED', severity: 'INFO', employeeId: e.id, date: s.workDate, shiftIds: [s.id], details: { label: holidays[s.workDate] } }));

    const delta = workedAll - e.weeklyContractMinutes;
    if (membership === 'MEMBER') {
      if (hasAbsence) {
        alerts.push({ code: 'ABSENCE_IN_WEEK', severity: 'INFO', employeeId: e.id, date: startDate, details: {} });
      } else if (delta !== 0) {
        alerts.push({
          code: delta > 0 ? 'CONTRACT_OVER' : 'CONTRACT_UNDER', severity: delta > 0 ? 'WARNING' : 'INFO',
          employeeId: e.id, date: startDate, details: { deltaMinutes: delta, contractMinutes: e.weeklyContractMinutes },
        });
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
        number: departmentId === 'd-cai' && isoWeek === '2026-W44' ? 2 : 1,
        publishedAt: fakePublishedAt(isoWeek),
        publishedBy: { displayName: 'Camille Rolland' },
      }
    : undefined;
  const hasChanges = changedDays.length > 0;
  const draftVersion = info.saved ? (hasChanges ? 7 : 5) : 0;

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
      ...(info.saved && { draftUpdatedAt: `${addDays(today, -1)}T08:51:00Z`, draftUpdatedBy: { displayName: 'Camille Rolland' } }),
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
