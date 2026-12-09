/* Times of a state, all derived from one `now` (UTC). */

/** ISO UTC with Z, seconds precision. */
export const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");
export const plusMinutes = (now, m) => iso(new Date(now).getTime() + m * 60_000);
export const daysAgo = (now, d) => plusMinutes(now, -d * 1440);
/** Today (UTC date of now) at hh:mm UTC, never later than one minute before now. */
export function todayAt(now, hhmm) {
  const d = new Date(now);
  const [h, m] = hhmm.split(":").map(Number);
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
  return iso(Math.min(t, d.getTime() - 60_000));
}
/** The first minute of the calendar month of now (UTC), never later than now. */
export function monthStart(now) {
  const d = new Date(now);
  return iso(Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 1), d.getTime()));
}
/** YYYY-MM-DD of a moment. */
export const dayOf = (t) => iso(t).slice(0, 10);
