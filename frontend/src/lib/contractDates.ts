/** Blocking error for the optional end date (fixed-term contract), or null when there is nothing to report. */
export function contractEndError(validFrom: string, validTo: string): string | null {
  if (validTo === '') return null; // permanent contract
  if (validFrom === '') return 'Indiquez d’abord la date de début du contrat.';
  // ISO dates (YYYY-MM-DD) sort correctly as text; same day is allowed (last day included).
  if (validTo < validFrom) return 'La fin du contrat est avant son début.';
  return null;
}
