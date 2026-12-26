/* What a figure of a need is held against: the other needs (its size), the step before (how many went on) and the weeks
   before (which way it goes). Only the day somebody was added is stored, not the day of a later step: weeks count people added. */
import type { Need } from "../../../../src/screen-types.ts";

/* a day of the reader's calendar as a number: weeks are counted in whole days, as every page says them */
const dayNo = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

/** How many people were added to a need in each of the last weeks of seven days, the newest last. */
export const addedByWeek = (n: Pick<Need, "added">, now = Date.now(), weeks = 8) =>
  byWeek(
    (n.added ?? []).map(a => (a && typeof a === "object" ? (a.at ?? "") : "")),
    now,
    weeks
  );
/** How many of these days fall in each of the last weeks of seven days, today the last one, the newest week last; a text that is no day is not counted. */
export function byWeek(days: string[], now = Date.now(), weeks = 8): number[] {
  const by: number[] = Array(weeks).fill(0);
  for (const day of days) {
    const back = Math.floor((dayNo(new Date(now)) - dayNo(new Date(day))) / 7);
    if (back >= 0 && back < weeks) by[weeks - 1 - back]++;
  }
  return by;
}

/** Which way it goes, in words; null when there was nothing in these weeks. What is added to a total has a plus, what is sent has none. */
export function pace(
  by: number[],
  none = "Nobody added",
  sign = "+"
): { icon: string; now: number; said: string } | null {
  const last = by.findLastIndex(v => v > 0);
  if (last < 0) return null;
  const now = by[by.length - 1],
    before = by[by.length - 2],
    quiet = by.length - 1 - last,
    said = (v: number) => (v ? `${sign}${v}` : "0");
  return {
    now,
    icon: now > before ? "trending-up" : now < before || quiet > 1 ? "trending-down" : "arrow-right",
    said: quiet > 1 ? `${none} for ${quiet} weeks` : `${said(now)} this week, ${said(before)} last`
  };
}

/* SAMPLE: a sample need or sequence holds figures and no days, so they are spread over the weeks by an invented rhythm */
const RHYTHM = [
  [0, 0, 1, 2, 1, 1, 2, 3],
  [0, 1, 3, 4, 3, 2, 2, 1],
  [0, 0, 0, 2, 3, 1, 3, 3],
  [3, 4, 2, 1, 1, 0, 0, 0]
];
export function spread(total: number, i: number) {
  const by = RHYTHM[i % RHYTHM.length],
    all = by.reduce((a, v) => a + v, 0);
  return by.map(v => Math.round((v * total) / all));
}

/** The people added to a need in each of the last eight weeks. */
export const weeksIn = (n: Need, real: boolean) => (real ? addedByWeek(n) : spread(n.found || 0, n.i || 0));
/* SAMPLE: a week's invented figure over its days ("YYYY-MM-DD"), nothing on a weekend */
export function weekdays(total: number, days: string[]) {
  const work = days.filter(d => new Date(d).getUTCDay() % 6);
  return days.map(d => {
    const at = work.indexOf(d);
    return at < 0 ? 0 : Math.floor((total + at) / work.length);
  });
}

/** The place of a figure between nothing and the biggest one, by its order of magnitude: 1, 10 and 1,000 stay apart. */
export const size = (v: number, top: number) => (v > 0 ? Math.log1p(v) / Math.log1p(Math.max(v, top)) : 0);

/** How much of the step before went on to each step; null where nobody could. */
export const shares = (c: number[]) => c.map((v, i) => (i && c[i - 1] ? v / c[i - 1] : null));

/** Whether a share says something is wrong here: under half of what these needs do together, and not by a handful of people. */
export const lags = (share: number | null, usual: number | null, of: number) =>
  share != null && usual != null && of >= 10 && share < usual / 2;
