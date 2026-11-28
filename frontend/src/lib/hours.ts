/** Hours typed by a person ("35", "24,5") -> minutes, or null if it is not a number. */
export function hoursToMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const hours = Number(trimmed.replace(',', '.'));
  return Number.isFinite(hours) ? Math.round(hours * 60) : null;
}
