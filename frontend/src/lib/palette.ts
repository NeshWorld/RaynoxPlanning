// Closed list of department colors (L03 §2.2, L08 §7): the server only accepts these ids,
// never a free color code. Amber, orange and red are reserved for alerts.
// "neutral" is left out on purpose: it is the color of "no department".

export const PALETTE = [
  { id: 'blue', label: 'Bleu' },
  { id: 'sky', label: 'Bleu ciel' },
  { id: 'indigo', label: 'Indigo' },
  { id: 'teal', label: 'Bleu canard' },
  { id: 'green', label: 'Vert' },
  { id: 'olive', label: 'Olive' },
  { id: 'brown', label: 'Brun' },
  { id: 'plum', label: 'Prune' },
  { id: 'violet', label: 'Violet' },
  { id: 'rose', label: 'Rose' },
  { id: 'slate', label: 'Ardoise' },
] as const;

export type PaletteId = (typeof PALETTE)[number]['id'];

export const isPaletteId = (value: string): value is PaletteId => PALETTE.some((p) => p.id === value);

export const paletteLabel = (id: string) => PALETTE.find((p) => p.id === id)?.label ?? id;
