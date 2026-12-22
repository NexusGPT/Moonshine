/* Text folding for the name search: accents and case removed, every run of characters that is
   not a letter or a digit becomes one space. "Mathéo D’Hondtsche" → "matheo d hondtsche". */

export const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** True when every word of `query` stands inside the folded `haystack`. An empty query matches all. */
export function matchesAllWords(query: string, haystack: string): boolean {
  const words = fold(query).split(" ").filter(Boolean);
  const hay = ` ${fold(haystack)} `;
  return words.every(w => hay.includes(w));
}
