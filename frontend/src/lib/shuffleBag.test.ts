import { describe, expect, it } from 'vitest';
import { createShuffleBag } from './shuffleBag';

describe('createShuffleBag', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];

  it('montre chaque élément une fois avant de recommencer', () => {
    const bag = createShuffleBag(items);
    for (let round = 0; round < 20; round++) {
      const drawn = items.map(() => bag.next());
      expect([...drawn].sort()).toEqual(items);
    }
  });

  it('ne montre jamais deux fois de suite le même élément, même entre deux sacs', () => {
    const bag = createShuffleBag(items);
    let previous = bag.next();
    for (let i = 0; i < 500; i++) {
      const current = bag.next();
      expect(current).not.toBe(previous);
      previous = current;
    }
  });
});
