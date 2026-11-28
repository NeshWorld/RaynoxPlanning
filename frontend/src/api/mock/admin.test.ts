import { describe, expect, it } from 'vitest';
import { hoursToMinutes } from '../../lib/hours';
import { contractEndError } from '../../lib/contractDates';
import { nameError } from '../../lib/names';
import { ApiError } from '../errors';
import * as admin from './admin';
import { employees, users } from './data';

const owner = users.find((u) => u.globalRole === 'SUPER_ADMIN')!;
const manager = users.find((u) => u.globalRole !== 'SUPER_ADMIN')!;
const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof ApiError ? error.code : 'OTHER';
  }
  return 'NO_ERROR';
};

describe('simulated administration', () => {
  it('refuses everyone but the SUPER_ADMIN', () => {
    expect(codeOf(() => admin.listEmployees(manager))).toBe('FORBIDDEN');
  });

  it('never creates the same employee twice for one idempotency key', () => {
    const before = employees.length;
    const input = { firstName: 'Test', lastName: 'Fictif', homeDepartmentId: 'd-cai' };
    const first = admin.createEmployee(owner, input, 'key-1');
    const replay = admin.createEmployee(owner, input, 'key-1');
    expect(replay.id).toBe(first.id);
    expect(employees.length).toBe(before + 1);
  });

  it('asks for a recent re-authentication before a sensitive action', () => {
    expect(codeOf(() => admin.resetPassword(owner, manager.id))).toBe('REAUTH_REQUIRED');
    admin.reauthenticate('anything');
    expect(admin.resetPassword(owner, manager.id).temporaryPassword).toMatch(/^[a-z]+(-[a-z]+){3}$/);
  });

  it('only accepts colors from the closed palette', () => {
    expect(codeOf(() => admin.updateDepartment(owner, 'd-cai', '#ff0000'))).toBe('PALETTE_COLOR_INVALID');
    expect(admin.updateDepartment(owner, 'd-cai', 'rose').paletteColor).toBe('rose');
  });

  it('rejects a save based on rights that changed in the meantime', () => {
    admin.reauthenticate('anything');
    expect(codeOf(() => admin.saveUserPermissions(owner, manager.id, [], [{ departmentId: 'd-cai', level: 'NONE' }])))
      .toBe('VERSION_CONFLICT');
  });
});

describe('hoursToMinutes', () => {
  it('reads a French decimal comma', () => {
    expect(hoursToMinutes('24,5')).toBe(1470);
    expect(hoursToMinutes('35')).toBe(2100);
  });

  it('returns null for an empty or absurd value', () => {
    expect(hoursToMinutes('')).toBeNull();
    expect(hoursToMinutes('abc')).toBeNull();
  });
});

describe('contract end date (fixed-term contract)', () => {
  it('has nothing to report when empty, blocks without a start or before the start', () => {
    expect(contractEndError('2026-12-01', '')).toBeNull();
    expect(contractEndError('2026-12-01', '2026-12-01')).toBeNull(); // last day included
    expect(contractEndError('', '2027-03-31')).toMatch(/date de début/);
    expect(contractEndError('2026-12-01', '2026-11-30')).toMatch(/avant son début/);
  });

  it('is refused by the simulated server when it ends before it starts', () => {
    admin.reauthenticate('anything');
    const employee = employees[0]!;
    expect(codeOf(() => admin.createContract(owner, employee.id,
      { weeklyMinutes: 2100, validFrom: '2026-12-01', validTo: '2026-11-30' }, 'k-end-before-start')))
      .toBe('VALIDATION_ERROR');
  });
});

describe('store opening on public holidays', () => {
  it('saves open with hours, closed without, and refuses closing before opening', () => {
    const [christmas] = admin.listStoreOpenings(owner);
    expect(christmas!.open).toBe(false);
    expect(admin.saveStoreOpening(owner, { ...christmas!, open: true, opensAt: '09:00', closesAt: '13:00' }).closesAt).toBe('13:00');
    expect(admin.saveStoreOpening(owner, { ...christmas!, open: false, opensAt: '09:00', closesAt: '13:00' }).opensAt).toBeNull();
    expect(codeOf(() => admin.saveStoreOpening(owner, { ...christmas!, open: true, opensAt: '14:00', closesAt: '13:00' })))
      .toBe('VALIDATION_ERROR');
    expect(codeOf(() => admin.listStoreOpenings(manager))).toBe('FORBIDDEN');
  });
});

describe('temporary passphrase and first password', () => {
  it('only the passphrase opens a new account, then only the chosen password', () => {
    admin.reauthenticate('anything');
    const created = admin.createUser(owner, { username: 'test.phrase' }, 'k-phrase');
    const user = users.find((u) => u.username === 'test.phrase')!;
    expect(admin.passwordMatches(user, 'wrong')).toBe(false);
    expect(admin.passwordMatches(user, created.temporaryPassword)).toBe(true);

    expect(codeOf(() => admin.changeOwnPassword(user, created.temporaryPassword, 'court'))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => admin.changeOwnPassword(user, created.temporaryPassword, 'carrefour123'))).toBe('VALIDATION_ERROR');
    admin.changeOwnPassword(user, created.temporaryPassword, 'mon chat aime la pluie');
    expect(user.mustChangePassword).toBe(false);
    expect(admin.passwordMatches(user, created.temporaryPassword)).toBe(false);
    expect(admin.passwordMatches(user, 'mon chat aime la pluie')).toBe(true);
  });
});

describe('employee names', () => {
  it('accepts real names, refuses code, formulas and digits', () => {
    for (const ok of ['Jean-Éric', "N'Diaye", 'Le Goff', 'Zoé', 'Ñúñez']) expect(nameError(ok, 'nom')).toBeNull();
    for (const bad of ['<b>Zoé</b>', '<img src=x onerror=alert(1)>', '=1+1', '42', '-Zoé']) expect(nameError(bad, 'nom')).not.toBeNull();
  });

  it('is enforced by the simulated server too', () => {
    expect(codeOf(() => admin.createEmployee(owner, { firstName: '<b>Zoé</b>', lastName: 'Henry', homeDepartmentId: 'd-cai' }, 'k-bad-name')))
      .toBe('VALIDATION_ERROR');
  });
});
