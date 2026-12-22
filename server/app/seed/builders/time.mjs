/* Times of a state, all derived from one `now` (UTC). */

/** ISO UTC with Z, seconds precision. */
/** A moment as a Date, an ISO text or milliseconds. @typedef {Date | string | number} Moment */

export const iso = (/** @type {Moment} */ d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");
export const plusMinutes = (/** @type {Moment} */ now, /** @type {number} */ m) =>
  iso(new Date(now).getTime() + m * 60_000);
export const daysAgo = (/** @type {Moment} */ now, /** @type {number} */ d) => plusMinutes(now, -d * 1440);
/** Today (UTC date of now) at hh:mm UTC, never later than one minute before now. */
export function todayAt(/** @type {Moment} */ now, /** @type {string} */ hhmm) {
  const d = new Date(now);
  const [h, m] = hhmm.split(":").map(Number);
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
  return iso(Math.min(t, d.getTime() - 60_000));
}
/** The first minute of the calendar month of now (UTC), never later than now. */
export function monthStart(/** @type {Moment} */ now) {
  const d = new Date(now);
  return iso(Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 1), d.getTime()));
}
/** YYYY-MM-DD of a moment. */
export const dayOf = (/** @type {string} */ t) => iso(t).slice(0, 10);
