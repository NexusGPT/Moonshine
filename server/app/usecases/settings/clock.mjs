/* Wall-clock time in a named time zone, with no library: Intl gives the local parts of a moment,
   and a local time is turned back into a moment by correcting for the zone's offset (twice, so a
   daylight-saving change between the guess and the answer is caught). */

/** @type {Map<string, Intl.DateTimeFormat>} */
const FORMATS = new Map();

/** @param {string} timeZone */
function format(timeZone) {
  let f = FORMATS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    FORMATS.set(timeZone, f);
  }
  return f;
}

/** @param {number} ms @param {string} timeZone
    @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number }} */
export function localParts(ms, timeZone) {
  const out = { year: NaN, month: NaN, day: NaN, hour: NaN, minute: NaN, second: NaN };
  for (const p of format(timeZone).formatToParts(new Date(ms))) {
    switch (p.type) {
      case "year":
      case "month":
      case "day":
      case "hour":
      case "minute":
      case "second":
        out[p.type] = Number(p.value);
    }
  }
  return out;
}

/** Minutes the zone is ahead of UTC at that moment (Brussels in winter: 60). */
export function offsetMinutes(/** @type {number} */ ms, /** @type {string} */ timeZone) {
  const p = localParts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

/** The moment (ms) of a local wall time in the zone. */
/** @param {{ year: number, month: number, day: number, hour: number, minute: number }} parts @param {string} timeZone */
export function localToMs({ year, month, day, hour, minute }, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - offsetMinutes(guess, timeZone) * 60_000;
  const second = guess - offsetMinutes(first, timeZone) * 60_000;
  return second;
}

/** The calendar day after { year, month, day }. */
/** @param {{ year: number, month: number, day: number }} day */
export function nextDay({ year, month, day }) {
  const d = new Date(Date.UTC(year, month - 1, day + 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** "HH:MM" -> minutes after midnight. */
export const clockMinutes = (/** @type {string} */ hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** ISO UTC with Z, seconds precision. */
export const isoSeconds = (/** @type {number} */ ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
