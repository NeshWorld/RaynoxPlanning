import { describe, expect, it } from 'vitest';
import { formatTimestamp, isValidIsoWeek, isoWeekOf, shiftIsoWeek, weekStart } from './dates';

describe('semaines ISO', () => {
  it('trouve la semaine d’une date', () => {
    expect(isoWeekOf('2026-10-26')).toBe('2026-W44');
    expect(isoWeekOf('2026-11-01')).toBe('2026-W44'); // dimanche : même semaine
    expect(isoWeekOf('2026-12-28')).toBe('2026-W53'); // 2026 compte 53 semaines (L08 §2.2)
    expect(isoWeekOf('2027-01-03')).toBe('2026-W53'); // année ISO ≠ année civile
    expect(isoWeekOf('2027-01-04')).toBe('2027-W01');
  });

  it('trouve le lundi d’une semaine', () => {
    expect(weekStart('2026-W44')).toBe('2026-10-26');
    expect(weekStart('2026-W53')).toBe('2026-12-28');
    expect(weekStart('2027-W01')).toBe('2027-01-04');
  });

  it('refuse une semaine qui n’existe pas', () => {
    expect(isValidIsoWeek('2026-W53')).toBe(true);
    expect(isValidIsoWeek('2027-W53')).toBe(false);
    expect(isValidIsoWeek('2026-44')).toBe(false);
  });

  it('passe d’une année à l’autre', () => {
    expect(shiftIsoWeek('2026-W53', 1)).toBe('2027-W01');
    expect(shiftIsoWeek('2027-W01', -1)).toBe('2026-W53');
  });
});

describe('horodatages', () => {
  it('affiche l’heure de Paris, été comme hiver', () => {
    expect(formatTimestamp('2026-10-22T15:05:00Z')).toBe('22 oct. à 17:05'); // UTC+2
    expect(formatTimestamp('2026-11-05T15:05:00Z')).toBe('5 nov. à 16:05'); // UTC+1
  });
});
