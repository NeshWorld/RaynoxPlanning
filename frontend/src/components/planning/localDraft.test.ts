import { describe, expect, it } from 'vitest';
import { diffChanges, makeShift, moveShift, replaceDay, unsavedDays } from './localDraft';

const noe = (id: string, start: string, end: string) => makeShift(id, 'e-noe', '2026-10-27', { start, end });

describe('replaceDay + diffChanges', () => {
  const server = [noe('s-1', '09:00', '12:00'), noe('s-2', '16:00', '20:00')];

  it('modifier les heures réutilise le créneau existant (update, pas delete + create)', () => {
    const local = replaceDay(server, 'e-noe', '2026-10-27', [{ start: '09:00', end: '13:00' }, { start: '16:00', end: '20:00' }]);
    expect(diffChanges(server, local)).toEqual({
      create: [],
      update: [{ id: 's-1', employeeId: 'e-noe', workDate: '2026-10-27', start: '09:00', end: '13:00', endsNextDay: false }],
      delete: [],
    });
  });

  it('vider la journée supprime tout', () => {
    const changes = diffChanges(server, replaceDay(server, 'e-noe', '2026-10-27', []));
    expect(changes.delete).toEqual(['s-1', 's-2']);
  });

  it('un créneau en plus devient une création avec un identifiant provisoire', () => {
    const local = replaceDay(server, 'e-noe', '2026-10-27', [
      { start: '06:00', end: '08:00' }, { start: '09:00', end: '12:00' }, { start: '16:00', end: '20:00' },
    ]);
    const changes = diffChanges(server, local);
    expect(changes.create).toHaveLength(1);
    expect(changes.create[0]!.ref).toMatch(/^tmp-/);
    expect(changes.delete).toEqual([]);
  });

  it('glisser vers un autre jour : une modification, et deux journées touchées', () => {
    const local = moveShift(server, 's-2', 'e-noe', '2026-10-29', false);
    const changes = diffChanges(server, local);
    expect(changes.update).toEqual([{ id: 's-2', employeeId: 'e-noe', workDate: '2026-10-29', start: '16:00', end: '20:00', endsNextDay: false }]);
    expect(changes.create).toEqual([]);
    expect(unsavedDays(server, local)).toEqual(new Set(['e-noe|2026-10-27', 'e-noe|2026-10-29']));
  });

  it('glisser avec Ctrl : une copie, l’original reste', () => {
    const changes = diffChanges(server, moveShift(server, 's-1', 'e-theo', '2026-10-27', true));
    expect(changes.create).toHaveLength(1);
    expect(changes.create[0]).toMatchObject({ employeeId: 'e-theo', start: '09:00', end: '12:00' });
    expect(changes.update).toEqual([]);
  });

  it('lâcher au même endroit ne change rien', () => {
    expect(moveShift(server, 's-1', 'e-noe', '2026-10-27', false)).toBe(server);
  });

  it('aucune différence : lot vide', () => {
    expect(diffChanges(server, [...server])).toEqual({ create: [], update: [], delete: [] });
  });
});
