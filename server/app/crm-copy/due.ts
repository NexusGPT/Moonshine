/* When a copy starts and goes on by itself: each night, after an outage or a call limit, and when it is late. Pure: the hour is given. */

import { localParts } from "../usecases/settings/clock.ts";

/** The hour of the daily copy, in the agency's own time: after the day's work in the CRM, and done before the next one starts. */
const NIGHTLY_HOUR = 5;
/** The last time the daily copy was due, at or before now: 05:00 in this zone, on the day of a change of the clock too. */
export function lastNightly(now: Date, zone: string): Date {
  const { year, month, day } = localParts(now.getTime(), zone);
  const on = (d: number) => {
    const wall = Date.UTC(year, month - 1, d, NIGHTLY_HOUR);
    const off = (ms: number) => {
      const p = localParts(ms, zone);
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
    };
    /* the zone's distance from UTC is asked at the hour itself, not at midnight of UTC */
    return wall - off(wall - off(wall));
  };
  const today = on(day);
  return new Date(today <= now.getTime() ? today : on(day - 1));
}

const MINUTE = 60;
/** The waits after each failure in a row, in seconds. The first three pass within the page: most outages do. The later ones grow to
    an hour, because the CRM's call limit is shared with the agency's other tools. */
const WAITS = [2, 10, 30, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE, 60 * MINUTE];
/** The longest wait a copy sits out. A longer one pauses it, and the schedule goes on with it. */
export const IN_PLACE = 60;

/** The seconds to wait after the nth failure in a row (from 1), never fewer than the service asks. */
export const nextTry = (tries: number, retryAfter = 0) =>
  Math.max(WAITS[Math.min(tries, WAITS.length) - 1], Math.ceil(retryAfter));

/** After this many hours with no whole copy, Home says so. A day and a bit: at 24 it would show each night, between the end of
    yesterday's copy and the end of today's. */
const LATE_HOURS = 26;
/** Whether a whole day passed since the last whole copy ended. One that was never whole is not late: it was never there. */
export const isLate = (whole: string | null, copying: boolean, now: Date) =>
  whole !== null && !copying && now.getTime() - Date.parse(whole) > LATE_HOURS * 3_600_000;
