import { describe, expect, it } from 'vitest';
import { nextRetryDelayMs } from './retry';

// Règle : contrats-api.md §4.2, point 3 (1 s, 2 s, 4 s, 8 s, puis toutes les 10 s, arrêt à 90 s).
describe('nextRetryDelayMs', () => {
  it('double l’attente pendant les quatre premiers échecs', () => {
    expect(nextRetryDelayMs(1, 0)).toBe(1_000);
    expect(nextRetryDelayMs(2, 1_000)).toBe(2_000);
    expect(nextRetryDelayMs(3, 3_000)).toBe(4_000);
    expect(nextRetryDelayMs(4, 7_000)).toBe(8_000);
  });

  it('attend ensuite 10 s entre deux essais', () => {
    expect(nextRetryDelayMs(5, 15_000)).toBe(10_000);
    expect(nextRetryDelayMs(9, 55_000)).toBe(10_000);
  });

  it('abandonne une fois les 90 s écoulées depuis le premier échec', () => {
    expect(nextRetryDelayMs(12, 90_000)).toBeNull();
    expect(nextRetryDelayMs(13, 120_000)).toBeNull();
  });
});
