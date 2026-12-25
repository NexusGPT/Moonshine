/* What a figure of a need is held against: the other needs (its size), the step before (how many went on) and the weeks
   before (which way it goes). Only the day somebody was added is stored, not the day of a later step: weeks count people added. */
import type { Need } from "../../../../src/screen-types.ts";

const WEEK = 7 * 864e5;

/** How many people were added to a need in each of the last weeks of seven days, the newest last. */
export function addedByWeek(n: Pick<Need, "added">, now = Date.now(), weeks = 8, step = 0): number[] {
  const by: number[] = Array(weeks).fill(0);
  for (const a of n.added ?? []) {
    if (!a || typeof a !== "object" || (a.s ?? 0) < step) continue;
    const back = Math.floor((now - Date.parse(a.at ?? "")) / WEEK);
    if (back >= 0 && back < weeks) by[weeks - 1 - back]++;
  }
  return by;
}

const more = (v: number) => (v ? `+${v}` : "0");
/** Which way it goes, in words; null when nobody was added in these weeks. */
export function pace(by: number[]): { icon: string; now: number; said: string } | null {
  const last = by.findLastIndex(v => v > 0);
  if (last < 0) return null;
  const now = by[by.length - 1],
    before = by[by.length - 2],
    quiet = by.length - 1 - last;
  return {
    now,
    icon: now > before ? "trending-up" : now < before || quiet > 1 ? "trending-down" : "arrow-right",
    said: quiet > 1 ? `Nobody added for ${quiet} weeks` : `${more(now)} this week, ${more(before)} last`
  };
}

/** The place of a figure between nothing and the biggest one, by its order of magnitude: 1, 10 and 1,000 stay apart. */
export const size = (v: number, top: number) => (v > 0 ? Math.log1p(v) / Math.log1p(Math.max(v, top)) : 0);

/** How much of the step before went on to each step; null where nobody could. */
export const shares = (c: number[]) => c.map((v, i) => (i && c[i - 1] ? v / c[i - 1] : null));

/** Whether a share says something is wrong here: under half of what these needs do together, and not by a handful of people. */
export const lags = (share: number | null, usual: number | null, of: number) =>
  share != null && usual != null && of >= 10 && share < usual / 2;
