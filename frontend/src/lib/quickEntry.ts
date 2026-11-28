// Saisie rapide d'une journée au clavier (L08 §3.4 et §4) : « 9-12 16-20 » puis Entrée.
// Formats d'heure acceptés : 9, 9h, 9h30, 9:30, 09:30, 930, 0930. Affichage toujours en HH:MM.

export interface TimeRange {
  start: string;
  end: string;
}

export type QuickEntryResult = { ok: true; ranges: TimeRange[] } | { ok: false; error: string };

const pad = (n: number) => String(n).padStart(2, '0');

export function minutesToTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** « 9h30 » → 570 minutes ; null si le texte n'est pas une heure de la journée. */
export function parseTime(text: string): number | null {
  const t = text.trim().toLowerCase();
  let h: number;
  let m: number;
  const short = /^(\d{1,2})(?:[h:](\d{2})?)?$/.exec(t);
  const compact = /^(\d{3,4})$/.exec(t);
  if (short) {
    h = Number(short[1]);
    m = short[2] ? Number(short[2]) : 0;
  } else if (compact) {
    h = Math.floor(Number(compact[1]) / 100);
    m = Number(compact[1]) % 100;
  } else {
    return null;
  }
  return h <= 23 && m <= 59 ? h * 60 + m : null;
}

/**
 * « 9-12 16-20 » → [09:00–12:00, 16:00–20:00], triés. Texte vide → aucun créneau (repos).
 * Les créneaux de nuit (fin le lendemain) ne sont pas gérés par la saisie rapide.
 */
export function parseQuickEntry(text: string): QuickEntryResult {
  // "9 - 12" is a natural way to type it: glue the spaces around a dash before splitting into slots.
  const tokens = text.trim().replace(/\s*([-–])\s*/g, '$1').split(/[\s,;]+/).filter(Boolean);
  const ranges: { start: number; end: number }[] = [];
  for (const token of tokens) {
    const parts = token.split(/[-–]/);
    if (parts.length !== 2) return { ok: false, error: `« ${token} » : écrivez début-fin, par exemple 9-12.` };
    const start = parseTime(parts[0]!);
    const end = parseTime(parts[1]!);
    if (start === null || end === null) return { ok: false, error: `« ${token} » : heure non reconnue.` };
    if (end <= start) return { ok: false, error: `« ${token} » : la fin doit être après le début.` };
    ranges.push({ start, end });
  }
  ranges.sort((a, b) => a.start - b.start);
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i]!.start < ranges[i - 1]!.end) return { ok: false, error: 'Deux créneaux se chevauchent.' };
  }
  return { ok: true, ranges: ranges.map((r) => ({ start: minutesToTime(r.start), end: minutesToTime(r.end) })) };
}

/** Inverse de parseQuickEntry, pour pré-remplir la case : « 09:00-12:00 16:00-20:00 ». */
export function formatQuickEntry(ranges: TimeRange[]): string {
  return ranges.map((r) => `${r.start}-${r.end}`).join(' ');
}
