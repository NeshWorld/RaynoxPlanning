import { describe, expect, it } from 'vitest';
import { formatQuickEntry, parseQuickEntry, parseTime } from './quickEntry';

describe('parseTime', () => {
  it('accepte les formats de L08 §4', () => {
    for (const text of ['9', '9h', '09h', '9:00', '09:00', '900', '0900']) expect(parseTime(text)).toBe(540);
    for (const text of ['9h30', '9:30', '930', '0930']) expect(parseTime(text)).toBe(570);
  });

  it('refuse ce qui n’est pas une heure de la journée', () => {
    for (const text of ['', '24', '9h75', '12345', 'midi', '9h3']) expect(parseTime(text)).toBeNull();
  });
});

describe('parseQuickEntry', () => {
  it('lit une journée coupée et trie les créneaux', () => {
    expect(parseQuickEntry('16-20 9-12')).toEqual({
      ok: true,
      ranges: [{ start: '09:00', end: '12:00' }, { start: '16:00', end: '20:00' }],
    });
  });

  it('un texte vide veut dire repos', () => {
    expect(parseQuickEntry('   ')).toEqual({ ok: true, ranges: [] });
  });

  it('refuse fin avant début, chevauchement et texte incomplet', () => {
    expect(parseQuickEntry('20-16').ok).toBe(false);
    expect(parseQuickEntry('9-13 12-18').ok).toBe(false);
    expect(parseQuickEntry('9').ok).toBe(false);
  });

  it('se relit : formatQuickEntry puis parseQuickEntry redonne la même journée', () => {
    const ranges = [{ start: '06:00', end: '13:00' }];
    expect(parseQuickEntry(formatQuickEntry(ranges))).toEqual({ ok: true, ranges });
  });
});

describe('parseQuickEntry, spaces around the dash', () => {
  it('reads "9 - 12" like "9-12", and keeps two slots apart', () => {
    expect(parseQuickEntry('9 - 12')).toEqual({ ok: true, ranges: [{ start: '09:00', end: '12:00' }] });
    expect(parseQuickEntry('9 -12  16- 20')).toEqual({
      ok: true, ranges: [{ start: '09:00', end: '12:00' }, { start: '16:00', end: '20:00' }],
    });
  });
});
