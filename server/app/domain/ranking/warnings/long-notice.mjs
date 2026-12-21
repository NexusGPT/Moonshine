// Warning mark: a long notice period stated on the profile (`person.notice`). A mark, never a removal.
import { LONG_NOTICE_WEEKS, WEEKS_PER_MONTH, WARNING_KINDS, WARNING_TEXTS } from "../constants.mjs";

/** Unit words in English, French and Dutch, to weeks per unit. */
const UNITS = [
  { re: /^(weeks?|wks?|semaines?|weken|week)$/, weeks: 1 },
  { re: /^(months?|mois|maanden|maand)$/, weeks: WEEKS_PER_MONTH },
  { re: /^(days?|jours?|dagen|dag)$/, weeks: 1 / 7 }
];

/**
 * Reads a notice text into weeks.
 * In: the stated notice ("3 months", "6 à 8 semaines", "2 maanden") or null.
 * Computation: each "<number> [to <number>] <unit>" found; a range counts its upper number; the largest
 * result in weeks wins. Out: weeks (a number) or null when no number with a known unit is found.
 * @param {string | null} notice
 * @returns {number | null}
 */
export const noticeWeeks = notice => {
  if (notice === null) return null;
  const text = notice.toLowerCase();
  const re = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|to|à|a|tot)\s*(\d+(?:[.,]\d+)?))?\s*([a-zà-ÿ]+)/g;
  let best = null;
  for (const m of text.matchAll(re)) {
    const unit = UNITS.find(u => u.re.test(m[3]));
    if (!unit) continue;
    const n = Number((m[2] ?? m[1]).replace(",", "."));
    const weeks = n * unit.weeks;
    if (best === null || weeks > best) best = weeks;
  }
  return best;
};

/**
 * In: `person.notice`. Computation: noticeWeeks(notice) > LONG_NOTICE_WEEKS.
 * Out: null, or `{ kind, text, weeks }` (weeks rounded to a whole number for the text).
 * @param {{ notice: string | null }} input
 */
export const longNotice = ({ notice }) => {
  const weeks = noticeWeeks(notice);
  if (weeks === null || weeks <= LONG_NOTICE_WEEKS) return null;
  const shown = Math.round(weeks);
  return {
    kind: WARNING_KINDS.longNotice,
    text: WARNING_TEXTS.longNotice.replace("{weeks}", String(shown)),
    weeks: shown
  };
};
