/* Times of a state, all derived from one `now` (UTC). */

/** ISO UTC with Z, seconds precision. */
/** A moment as a Date, an ISO text or milliseconds. */
export type Moment = Date | string | number;

export const iso = (d: Moment) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");
export const plusMinutes = (now: Moment, m: number) => iso(new Date(now).getTime() + m * 60_000);
export const daysAgo = (now: Moment, d: number) => plusMinutes(now, -d * 1440);
/** Today (UTC date of now) at hh:mm UTC, never later than one minute before now. */
export function todayAt(now: Moment, hhmm: string) {
  const d = new Date(now);
  const [h, m] = hhmm.split(":").map(Number);
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
  return iso(Math.min(t, d.getTime() - 60_000));
}
