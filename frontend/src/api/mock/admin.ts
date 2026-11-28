// SIMULATED administration (contracts-api.md §3.9). Writes change the data of data.ts IN
// MEMORY: a new employee shows up in the planning, a new color everywhere. Everything goes
// back to the starting data when the page is reloaded. Nothing leaves the browser.

import { ApiError } from '../errors';
import type {
  AdminDepartment, AdminEmployee, AdminPermissions, AdminUser, ContractCreateInput, EmployeeCreateInput,
  Grant, GrantLevel, TemporaryPassword, UserCreated, UserCreateInput,
  StoreOpeningDay,
} from '../types';
import { isPaletteId } from '../../lib/palette';
import { departments, employees, users, type MockEmployee, type MockUser } from './data';
import { nameError } from '../../lib/names';

const REAUTH_WINDOW_MS = 5 * 60_000;
const PASSPHRASE_VALIDITY_MS = 72 * 3600_000;
let reauthenticatedUntil = 0;
let createdCount = 0;
/** Idempotency: the first answer for a key is replayed, nothing is created twice (§4.3). */
const firstAnswers = new Map<string, unknown>();
/** When each grant was given: "userId|departmentId" -> ISO timestamp. */
const grantedAt = new Map<string, string>();

// ---------------------------------------------------------------------------
// Guards: the server checks everything, whatever the screen hides.
// ---------------------------------------------------------------------------

export function reauthenticate(password: string) {
  // Simulation: any non-empty password. The real server checks the password, then the MFA.
  if (password.length === 0) throw new ApiError(400, 'INVALID_CREDENTIALS', 'Mot de passe incorrect.');
  reauthenticatedUntil = Date.now() + REAUTH_WINDOW_MS;
}

function requireSuperAdmin(actor: MockUser) {
  if (actor.globalRole !== 'SUPER_ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Action réservée à l’administrateur.');
  }
}

function requireRecentReauth() {
  if (Date.now() > reauthenticatedUntil) {
    throw new ApiError(403, 'REAUTH_REQUIRED', 'Confirmez votre identité pour continuer.', { methods: ['password'] });
  }
}

function once<T>(idempotencyKey: string, create: () => T): T {
  if (firstAnswers.has(idempotencyKey)) return firstAnswers.get(idempotencyKey) as T;
  const answer = create();
  firstAnswers.set(idempotencyKey, answer);
  return answer;
}

const invalid = (path: string, code: string, message: string) =>
  new ApiError(422, 'VALIDATION_ERROR', message, { fields: [{ path, code }] });

// ---------------------------------------------------------------------------
// Employees and contracts (§3.9.1)
// ---------------------------------------------------------------------------

function toAdminEmployee(e: MockEmployee): AdminEmployee {
  return {
    id: e.id, firstName: e.firstName, lastName: e.lastName, homeDepartmentId: e.homeDepartmentId,
    isActive: e.isActive !== false,
    hasAccount: users.some((u) => u.employeeId === e.id),
    currentContract: e.weeklyContractMinutes > 0
      ? { weeklyMinutes: e.weeklyContractMinutes, validFrom: e.contractValidFrom ?? '2024-01-01', validTo: e.contractValidTo ?? null }
      : null,
  };
}

function findEmployee(employeeId: string): MockEmployee {
  const employee = employees.find((e) => e.id === employeeId);
  if (!employee) throw new ApiError(404, 'NOT_FOUND', 'Ce salarié n’existe pas.');
  return employee;
}

export function listEmployees(actor: MockUser): AdminEmployee[] {
  requireSuperAdmin(actor);
  return employees.map(toAdminEmployee);
}

export function createEmployee(actor: MockUser, input: EmployeeCreateInput, idempotencyKey: string): AdminEmployee {
  requireSuperAdmin(actor);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (firstName.length === 0 || firstName.length > 80) throw invalid('firstName', 'REQUIRED', 'Le prénom est obligatoire.');
  if (lastName.length === 0 || lastName.length > 80) throw invalid('lastName', 'REQUIRED', 'Le nom est obligatoire.');
  // Same rule as the screen: the server never trusts the form (a script can call the API directly).
  const badName = nameError(firstName, 'prénom') ?? nameError(lastName, 'nom');
  if (badName) throw invalid(nameError(firstName, 'prénom') ? 'firstName' : 'lastName', 'INVALID_CHARACTERS', badName);
  if (!departments.some((d) => d.id === input.homeDepartmentId)) {
    throw invalid('homeDepartmentId', 'UNKNOWN', 'Ce rayon n’existe pas.');
  }
  return once(idempotencyKey, () => {
    // weeklyContractMinutes = 0 until the contract is entered (next request).
    const employee: MockEmployee = {
      id: `e-new-${++createdCount}`, firstName, lastName, homeDepartmentId: input.homeDepartmentId, weeklyContractMinutes: 0,
    };
    employees.push(employee);
    return toAdminEmployee(employee);
  });
}

export function createContract(
  actor: MockUser, employeeId: string, input: ContractCreateInput, idempotencyKey: string,
): AdminEmployee {
  requireSuperAdmin(actor);
  requireRecentReauth();
  const employee = findEmployee(employeeId);
  const minutes = input.weeklyMinutes;
  if (!Number.isInteger(minutes) || minutes < 60 || minutes > 2880) {
    throw invalid('weeklyMinutes', 'OUT_OF_RANGE', 'Le contrat doit être compris entre 1 h et 48 h par semaine.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.validFrom)) throw invalid('validFrom', 'INVALID_DATE', 'Date de début invalide.');
  const validTo = input.validTo || undefined;
  if (validTo !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(validTo)) throw invalid('validTo', 'INVALID_DATE', 'Date de fin invalide.');
    // Same rule as the database CHECK (L03 §2.7): valid_to >= valid_from. ISO dates compare as text.
    if (validTo < input.validFrom) throw invalid('validTo', 'END_BEFORE_START', 'La fin du contrat est avant son début.');
  }
  return once(idempotencyKey, () => {
    employee.weeklyContractMinutes = minutes;
    employee.contractValidFrom = input.validFrom;
    employee.contractValidTo = validTo;
    return toAdminEmployee(employee);
  });
}

export function setEmployeeActive(actor: MockUser, employeeId: string, active: boolean): AdminEmployee {
  requireSuperAdmin(actor);
  const employee = findEmployee(employeeId);
  employee.isActive = active;
  // Deactivating an employee also deactivates the linked account (L03 §7.2).
  if (!active) users.filter((u) => u.employeeId === employeeId).forEach((u) => { u.isActive = false; });
  return toAdminEmployee(employee);
}

// ---------------------------------------------------------------------------
// Accounts (§3.9.3)
// ---------------------------------------------------------------------------

function toAdminUser(u: MockUser): AdminUser {
  return {
    id: u.id, username: u.username, displayName: u.displayName, employeeId: u.employeeId,
    globalRole: u.globalRole, isActive: u.isActive !== false, mfaEnrolled: u.mfaEnrolled !== false,
    lastLogin: u.lastLogin ?? null, mustChangePassword: u.mustChangePassword === true,
  };
}

function findUser(userId: string): MockUser {
  const user = users.find((u) => u.id === userId);
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Ce compte n’existe pas.');
  return user;
}

// Short word list for the SIMULATION only. The real server draws 4 words with Python's
// `secrets` module from a list of at least 7,776 words (L05 §4.8 bis, about 51.7 bits).
const WORDS = [
  'tomate', 'velo', 'orage', 'piano', 'citron', 'kayak', 'neige', 'violon', 'sapin', 'girafe',
  'lampe', 'nuage', 'olive', 'radis', 'tulipe', 'castor', 'fusee', 'mouette', 'cerise', 'banjo',
  'galet', 'pirate', 'flute', 'renard', 'tambour', 'abricot', 'boussole', 'chalet', 'domino', 'etoile',
];

/** Draws a temporary passphrase, remembers it on the account (simulation) and forces a change. */
function issuePassphrase(user: MockUser): TemporaryPassword {
  const picks = crypto.getRandomValues(new Uint32Array(4));
  const expiresAt = Date.now() + PASSPHRASE_VALIDITY_MS;
  user.temporaryPassword = [...picks].map((n) => WORDS[n % WORDS.length]).join('-');
  user.temporaryPasswordExpiresAt = expiresAt;
  user.mustChangePassword = true;
  return { temporaryPassword: user.temporaryPassword, expiresAt: new Date(expiresAt).toISOString() };
}

/**
 * Login check. Account waiting for its first password: only the passphrase, before it expires.
 * Password already chosen: only that one. Demo accounts never changed: any non-empty password.
 */
export function passwordMatches(user: MockUser, password: string): boolean {
  if (user.temporaryPassword) {
    return password === user.temporaryPassword && Date.now() < (user.temporaryPasswordExpiresAt ?? 0);
  }
  if (user.password) return password === user.password;
  return password.length > 0;
}

// A few of the most common passwords (the real server uses Django's list of 20,000).
const COMMON_PASSWORDS = ['123456789012', 'motdepasse123', 'azertyuiop12', 'password1234', 'carrefour123', 'raynoxplanning'];

/** allauth POST /account/password/change: the passphrase (or old password) then a new one, 12 to 64 characters. */
export function changeOwnPassword(user: MockUser, currentPassword: string, newPassword: string): void {
  if (!passwordMatches(user, currentPassword)) {
    throw invalid('currentPassword', 'INVALID_PASSWORD', 'La phrase provisoire ne correspond pas.');
  }
  if (newPassword.length < 12 || newPassword.length > 64) {
    throw invalid('newPassword', 'PASSWORD_LENGTH', 'Le mot de passe doit faire entre 12 et 64 caractères.');
  }
  if (newPassword === currentPassword) {
    throw invalid('newPassword', 'PASSWORD_UNCHANGED', 'Choisissez un mot de passe différent de la phrase provisoire.');
  }
  if (COMMON_PASSWORDS.includes(newPassword.toLowerCase())) {
    throw invalid('newPassword', 'PASSWORD_TOO_COMMON', 'Ce mot de passe est trop courant.');
  }
  user.password = newPassword;
  user.temporaryPassword = undefined;
  user.temporaryPasswordExpiresAt = undefined;
  user.mustChangePassword = false;
}

export function listUsers(actor: MockUser): AdminUser[] {
  requireSuperAdmin(actor);
  return users.map(toAdminUser);
}

export function createUser(actor: MockUser, input: UserCreateInput, idempotencyKey: string): UserCreated {
  requireSuperAdmin(actor);
  requireRecentReauth();
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw invalid('username', 'USERNAME_INVALID', 'Identifiant : 3 à 30 caractères, lettres sans accent, chiffres, point, tiret.');
  }
  return once(idempotencyKey, () => {
    if (users.some((u) => u.username === username)) {
      throw new ApiError(422, 'USERNAME_TAKEN', 'Cet identifiant est déjà utilisé.');
    }
    const employee = input.employeeId ? findEmployee(input.employeeId) : null;
    if (employee && users.some((u) => u.employeeId === employee.id)) {
      throw new ApiError(422, 'EMPLOYEE_ALREADY_LINKED', 'Ce salarié a déjà un compte.');
    }
    const user: MockUser = {
      id: `u-new-${++createdCount}`, username,
      displayName: input.displayName?.trim() || (employee ? `${employee.firstName} ${employee.lastName}` : username),
      globalRole: 'STANDARD', // never accepted from the request (U-04)
      employeeId: employee?.id ?? null,
      levels: Object.fromEntries((input.permissions ?? []).map((g) => [g.departmentId, g.level])),
      mfaEnrolled: false,
    };
    users.push(user);
    const passphrase = issuePassphrase(user);
    return { user: toAdminUser(user), ...passphrase };
  });
}

export function resetPassword(actor: MockUser, userId: string): TemporaryPassword {
  requireSuperAdmin(actor);
  requireRecentReauth();
  const user = findUser(userId);
  if (user.id === actor.id) {
    throw new ApiError(403, 'SELF_ACTION_FORBIDDEN', 'Vous ne pouvez pas réinitialiser votre propre mot de passe ici.');
  }
  return issuePassphrase(user);
}

export function setUserActive(actor: MockUser, userId: string, active: boolean): AdminUser {
  requireSuperAdmin(actor);
  const user = findUser(userId);
  if (user.id === actor.id) {
    throw new ApiError(403, 'SELF_ACTION_FORBIDDEN', 'Vous ne pouvez pas désactiver votre propre compte.');
  }
  user.isActive = active;
  return toAdminUser(user);
}

// ---------------------------------------------------------------------------
// Rights per department (§3.9.4)
// ---------------------------------------------------------------------------

const sortedDepartments = () => [...departments].sort((a, b) => a.sortOrder - b.sortOrder);

function grantsOf(user: MockUser): Grant[] {
  return Object.entries(user.levels).map(([departmentId, level]) => ({ departmentId, level }));
}

const sameGrants = (a: Grant[], b: Grant[]) =>
  a.length === b.length && a.every((g) => b.some((h) => h.departmentId === g.departmentId && h.level === g.level));

export function getPermissions(actor: MockUser): AdminPermissions {
  requireSuperAdmin(actor);
  // The SUPER_ADMIN has no rows: the role gives every right (L03 §2.6).
  const people = users.filter((u) => u.globalRole !== 'SUPER_ADMIN');
  return {
    users: people.map((u) => ({ id: u.id, displayName: u.displayName })),
    departments: sortedDepartments().map(({ id, name, paletteColor, icon }) => ({ id, name, paletteColor, icon })),
    grants: people.flatMap((u) => grantsOf(u).map((g) => ({
      ...g, userId: u.id, grantedAt: grantedAt.get(`${u.id}|${g.departmentId}`) ?? '2026-10-24T08:00:00Z',
    }))),
  };
}

export function saveUserPermissions(
  actor: MockUser, userId: string, expected: Grant[], grants: { departmentId: string; level: GrantLevel }[],
): Grant[] {
  requireSuperAdmin(actor);
  requireRecentReauth();
  const user = findUser(userId);
  if (user.globalRole === 'SUPER_ADMIN') {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Le compte administrateur a déjà tous les droits.');
  }
  if (!sameGrants(expected, grantsOf(user))) {
    throw new ApiError(409, 'VERSION_CONFLICT', 'Les droits de cette personne ont changé entre-temps.', { currentGrants: grantsOf(user) });
  }
  if (grants.some((g) => !departments.some((d) => d.id === g.departmentId))) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Rayon inconnu.');
  }
  // One transaction in the real API: everything passes or nothing does.
  const now = new Date().toISOString();
  for (const { departmentId, level } of grants) {
    if (level === 'NONE') delete user.levels[departmentId];
    else {
      user.levels[departmentId] = level;
      grantedAt.set(`${user.id}|${departmentId}`, now);
    }
  }
  return grantsOf(user);
}

// ---------------------------------------------------------------------------
// Departments (§3.9.5)
// ---------------------------------------------------------------------------

export function listDepartments(actor: MockUser): AdminDepartment[] {
  requireSuperAdmin(actor);
  return sortedDepartments().map((d) => ({ ...d, isActive: true }));
}

export function updateDepartment(actor: MockUser, departmentId: string, paletteColor: string): AdminDepartment {
  requireSuperAdmin(actor);
  const department = departments.find((d) => d.id === departmentId);
  if (!department) throw new ApiError(404, 'NOT_FOUND', 'Ce rayon n’existe pas.');
  if (!isPaletteId(paletteColor)) {
    throw new ApiError(422, 'PALETTE_COLOR_INVALID', 'Cette couleur ne fait pas partie de la palette.');
  }
  department.paletteColor = paletteColor;
  return { ...department, isActive: true };
}

// ---------------------------------------------------------------------------
// Store opening on public holidays (national holidays only, store in Rhône-Alpes)
// ---------------------------------------------------------------------------

/** Days the store might close: French public holidays, Dec 2026 → Dec 2027. Closed by default. */
const storeOpenings: StoreOpeningDay[] = ([
  ['2026-12-25', 'Noël'],
  ['2027-01-01', 'Jour de l’an'],
  ['2027-03-29', 'Lundi de Pâques'],
  ['2027-05-01', 'Fête du Travail'],
  ['2027-05-06', 'Ascension'],
  ['2027-05-08', 'Victoire 1945'],
  ['2027-05-17', 'Lundi de Pentecôte'],
  ['2027-07-14', 'Fête nationale'],
  ['2027-08-15', 'Assomption'],
  ['2027-11-01', 'Toussaint'],
  ['2027-11-11', 'Armistice'],
  ['2027-12-25', 'Noël'],
] as const).map(([date, label]) => ({ date, label, open: false, opensAt: null, closesAt: null }));

const isTime = (value: string | null): value is string => value !== null && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function listStoreOpenings(actor: MockUser): StoreOpeningDay[] {
  requireSuperAdmin(actor);
  return storeOpenings.map((d) => ({ ...d }));
}

export function saveStoreOpening(actor: MockUser, input: StoreOpeningDay): StoreOpeningDay {
  requireSuperAdmin(actor);
  const day = storeOpenings.find((d) => d.date === input.date);
  if (!day) throw new ApiError(404, 'NOT_FOUND', 'Cette date ne fait pas partie de la liste.');
  if (input.open) {
    if (!isTime(input.opensAt) || !isTime(input.closesAt)) throw invalid('opensAt', 'INVALID_TIME', 'Heure invalide.');
    // "HH:MM" strings compare correctly as text.
    if (input.opensAt >= input.closesAt) throw invalid('closesAt', 'CLOSES_BEFORE_OPENS', 'La fermeture doit être après l’ouverture.');
  }
  Object.assign(day, input.open
    ? { open: true, opensAt: input.opensAt, closesAt: input.closesAt }
    : { open: false, opensAt: null, closesAt: null });
  return { ...day };
}
