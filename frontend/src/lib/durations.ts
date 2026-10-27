// Durées en minutes entières (contrats-api.md §1.2) et heures locales « HH:MM ».

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
}

/** Durée d'un créneau, sans tenir compte des changements d'heure (c'est le serveur qui fait foi). */
export function shiftMinutes(start: string, end: string, endsNextDay: boolean): number {
  return timeToMinutes(end) + (endsNextDay ? 1440 : 0) - timeToMinutes(start);
}

/** « 7 h », « 7 h 30 », « 45 min », « −2 h » */
export function formatDuration(minutes: number): string {
  const sign = minutes < 0 ? '−' : '';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m} min`;
  return m ? `${sign}${h} h ${String(m).padStart(2, '0')}` : `${sign}${h} h`;
}

/** Version lue par les lecteurs d'écran : « 7 heures 30 minutes » (L08 §13) */
export function formatDurationSpoken(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const parts = [];
  if (h) parts.push(`${h} heure${h > 1 ? 's' : ''}`);
  if (m || !h) parts.push(`${m} minute${m > 1 ? 's' : ''}`);
  return (minutes < 0 ? 'moins ' : '') + parts.join(' ');
}
