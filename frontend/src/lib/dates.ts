// Dates « calendrier » (YYYY-MM-DD) et semaines ISO (YYYY-Www), contrats-api.md §1.2.
// Tous les calculs se font en UTC sur des dates sans heure : aucun effet du fuseau du poste.

const DAY_MS = 86_400_000;

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return formatDate(new Date(parseDate(date).getTime() + n * DAY_MS));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / DAY_MS);
}

/** Lundi = 1 … dimanche = 7 */
export function isoWeekday(date: string): number {
  return parseDate(date).getUTCDay() || 7;
}

export function isoWeekOf(date: string): string {
  const d = parseDate(date);
  // La semaine ISO est celle qui contient le jeudi.
  const thursday = new Date(d.getTime() + (4 - isoWeekday(date)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function weekStart(isoWeek: string): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(isoWeek);
  if (!m) throw new Error(`Semaine ISO invalide : ${isoWeek}`);
  const year = Number(m[1]);
  const week = Number(m[2]);
  // Le 4 janvier est toujours dans la semaine 1.
  const jan4 = formatDate(new Date(Date.UTC(year, 0, 4)));
  return addDays(jan4, (week - 1) * 7 - (isoWeekday(jan4) - 1));
}

/** Refuse par exemple 2027-W53, qui n'existe pas. */
export function isValidIsoWeek(isoWeek: string): boolean {
  try {
    return isoWeekOf(weekStart(isoWeek)) === isoWeek;
  } catch {
    return false;
  }
}

export function shiftIsoWeek(isoWeek: string, delta: number): string {
  return isoWeekOf(addDays(weekStart(isoWeek), 7 * delta));
}

export function weekDates(isoWeek: string): string[] {
  const start = weekStart(isoWeek);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Date du jour à Paris, quel que soit le fuseau du poste. */
export function todayInParis(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}

// ---------- Affichage (français) ----------

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' });

const shortDay = fmt({ weekday: 'short', day: 'numeric' });
const shortDayMonth = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' });

/** « lun. 26 » */
export const formatDayShort = (date: string) => shortDay.format(parseDate(date));
/** « lun. 26 oct. » */
export const formatDayMonth = (date: string) => shortDayMonth.format(parseDate(date));
/** « samedi 31 octobre » */
export const formatDayLong = (date: string) => longDay.format(parseDate(date));

/** « Semaine 44 · 2026 » (année ISO, qui peut différer de l'année civile en fin d'année) */
export function formatWeekTitle(isoWeek: string): string {
  const [year, week] = isoWeek.split('-W');
  return `Semaine ${Number(week)} · ${year}`;
}

const parisTimestamp = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** Horodatage UTC du serveur affiché à l'heure de Paris : « 22 oct. à 17:05 » */
export function formatTimestamp(isoUtc: string): string {
  const parts = Object.fromEntries(
    parisTimestamp.formatToParts(new Date(isoUtc)).map((p) => [p.type, p.value]),
  );
  return `${parts.day} ${parts.month} à ${parts.hour}:${parts.minute}`;
}
