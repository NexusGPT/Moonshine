/* The passages of a profile a criterion rests on: the words the AI quoted for this person, wherever they stand on the profile. */

/** whether a text holds a quoted word, and the text in pieces, each with whether it is one */
export type Quote = { has(text: string): boolean; cut(text: string): [piece: string, quoted: boolean][] };

/** null when the quote holds nothing to look for */
export function quoteOf(ev: string): Quote | null {
  const words = ev
    .split(/["“”«»;…\n]+|\.{3}/)
    .map(w => w.trim().replace(/^[\s.,:]+|[\s.,:]+$/g, ""))
    .filter(w => w.length > 2)
    .sort((a, b) => b.length - a.length)
    .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return null;
  const find = new RegExp(`(?<![\\p{L}\\p{N}])((?:${words.join("|")})\\p{L}*)`, "giu");
  return {
    has: text => text.search(find) > -1,
    /* split() puts what the group caught at the odd places */
    cut: text =>
      text
        .split(find)
        .map((piece, i): [string, boolean] => [piece, i % 2 === 1])
        .filter(([piece]) => piece)
  };
}
export const sentences = (text: string) => text.split(/(?<=[.!?])\s+/);
