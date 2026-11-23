const LOWERCASE_PARTICLES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Formats a person's full name to lowercase with the first letter of each name/surname capitalized,
 * keeping common Portuguese prepositions lowercase when not the first word.
 */
export function formatPersonName(value: string, trimEdges = false): string {
  if (!value) return '';
  const normalized = value.toLocaleLowerCase('pt-BR');
  const formatted = normalized
    .split(' ')
    .map((word, index) => {
      if (!word) return '';
      if (index > 0 && LOWERCASE_PARTICLES.has(word)) return word;
      return word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1);
    })
    .join(' ');

  return trimEdges ? formatted.trim().replace(/\s+/g, ' ') : formatted;
}

