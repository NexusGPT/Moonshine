/* The person's language: the best-spoken of Dutch, English and French on the profile
   (native > fluent > professional > other level), ties by the order listed. None of the three
   on the profile: the member's own language, marked as guessed so the screen asks to check. */

import { LANGUAGE_NAMES, TIME_ZONE } from "./constants.mjs";

/** @type {Record<string, "nl" | "en" | "fr">} */
const CODE = {
  dutch: "nl",
  nederlands: "nl",
  flemish: "nl",
  english: "en",
  french: "fr",
  "français": "fr",
  francais: "fr"
};
/** @type {Record<string, number>} */
const RANK = { native: 0, bilingual: 0, fluent: 1, professional: 2 };

/** @param {{ name: string, level: string|null }[]} languages @param {'nl'|'en'|'fr'} fallback */
export function personLanguage(languages, fallback) {
  const known = (languages ?? [])
    .map((l, i) => ({
      code: CODE[
        String(l?.name ?? "")
          .trim()
          .toLowerCase()
      ],
      rank: RANK[String(l?.level ?? "").toLowerCase()] ?? 3,
      i
    }))
    .filter(l => l.code);
  if (known.length === 0) return { language: fallback, guessed: true };
  known.sort((a, b) => a.rank - b.rank || a.i - b.i);
  return { language: known[0].code, guessed: false };
}

export const languageName = (/** @type {string | null} */ code) =>
  code === null ? null : (LANGUAGE_NAMES[code] ?? null);

/** HH:MM of an ISO moment in the person's time zone. */
export function clockIn(/** @type {string} */ iso) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(iso));
}

/** The first moment of the calendar month of `now` (UTC). */
export const monthStartOf = (/** @type {Date} */ now) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

/** `now` minus `months` calendar months. */
export function monthsBefore(/** @type {Date} */ now, /** @type {number} */ months) {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
}
