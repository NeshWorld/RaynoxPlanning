/**
 * A person's first or last name: letters (accents included), then letters, spaces, hyphens,
 * apostrophes or dots. "Jean-Éric", "N'Diaye", "Le Goff", "St. Clair" pass; "<b>Zoé</b>", "=1+1", "42" do not.
 * Screen and server apply the same rule; display stays escaped by React whatever happens.
 */
const NAME = /^\p{L}[\p{L}\p{M} '’.-]*$/u;

/** Error message for a name, or null when it is acceptable. */
export function nameError(text: string, label: 'prénom' | 'nom'): string | null {
  const name = text.trim();
  if (name === '') return null; // "required" is handled by the form itself
  if (name.length > 80) return `Le ${label} fait au plus 80 caractères.`;
  if (!NAME.test(name)) return `Le ${label} ne contient que des lettres, espaces, tirets ou apostrophes.`;
  return null;
}
