/**
 * Tirage « au sac » : chaque élément sort une fois, dans un ordre aléatoire, avant que le
 * sac ne soit rempli à nouveau. Les éléments pas encore montrés passent donc toujours en
 * priorité, et le même élément ne sort jamais deux fois de suite (même au changement de sac).
 */
export function createShuffleBag<T>(items: readonly T[], random: () => number = Math.random) {
  let bag: T[] = [];
  let last: T | undefined;

  const refill = () => {
    bag = [...items];
    // Mélange de Fisher-Yates : chaque ordre a la même probabilité.
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j]!, bag[i]!];
    }
    // Le premier du nouveau sac ne doit pas être le dernier montré : on l'envoie à la fin.
    if (bag.length > 1 && bag[0] === last) bag.push(bag.shift()!);
  };

  return {
    next(): T {
      if (bag.length === 0) refill();
      last = bag.shift()!;
      return last;
    },
  };
}
