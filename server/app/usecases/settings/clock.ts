/* Wall-clock time in a named time zone, with no library: Intl gives the local parts of a moment. */

const FORMATS: Map<string, Intl.DateTimeFormat> = new Map();

function format(timeZone: string) {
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

export function localParts(
  ms: number,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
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

/** "HH:MM" -> minutes after midnight. */
export const clockMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
