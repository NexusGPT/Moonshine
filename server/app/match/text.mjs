/* Accents and case folded; a hyphen is a space; a plural "s" (4 letters or more) and a Dutch plural "en" (5 letters or more) come
   off; stop words of French, Dutch and English are left out of a job text's query. Pure: no I/O. */

export const fold = (/** @type {unknown} */ s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();

/** One word's base form: the plural removed. */
/** @param {string} w */
export function stem(w) {
  if (w.length >= 5 && w.endsWith("en")) return w.slice(0, -2);
  if (w.length >= 4 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** The folded words of a text (hyphens as spaces, letters and digits only). */
export const rawWords = (/** @type {unknown} */ s) =>
  fold(s)
    .replace(/[-‐‑–]/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

export const STOP = new Set(
  `a à au aux avec ce ces cet cette dans de des du elle en et être il ils je la le les leur lui ma mais me même mes moi mon ne nos notre nous on ou où par pas pour qu que qui sa se ses son sont sur ta te tes toi ton tu un une vos votre vous y est sera sont été avoir ont plus très tout tous toute toutes afin ainsi chez comme dont entre lors selon sans sous vers via h f
aan al alle als bij dan dat de den der des deze die dit door een en er geen het hij hoe hun ik in is je kan kunnen met na naar niet nog of om onze ook op over te tot u uit van veel voor wat we wel wie wij wordt worden zal zich zij zijn zo m v x
a an and are as at be by for from has have he in is it its of on or our that the their they this to was we were will with you your can should must within about into such than then there these those who which also all any not other more each per`.split(
    /\s+/
  )
);

/** The query words of a text: folded words of 2 letters or more, not a stop word, not only digits, once each by base form. */
export function textWords(/** @type {string} */ text) {
  const seen = new Set(),
    out = [];
  for (const w of rawWords(text)) {
    if (w.length < 2 || STOP.has(w) || /^\d+$/.test(w)) continue;
    const k = stem(w);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(w);
    }
  }
  return out;
}
