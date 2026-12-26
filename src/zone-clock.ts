/* The clock of a named time zone, with no library: one reader for the server's jobs and the screens, so the time a screen promises is
   the time the job runs at. What a clock on the wall of the zone shows is held as a Date whose UTC fields are its day and hour: days
   and weeks are counted on it with no change to summer time in the way. */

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

/** What the zone's clock shows at a time. */
export function clockOf(time: Date, zone: string) {
  const p = localParts(time.getTime(), zone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));
}
/** The time at which the zone's clock shows `clock`. An hour the change to summer time leaves out is the one after it. */
export function timeOf(clock: Date, zone: string) {
  if (Number.isNaN(clock.getTime())) return clock;
  const ahead = (t: Date) => clockOf(t, zone).getTime() - t.getTime();
  const near = new Date(clock.getTime() - ahead(clock)),
    time = new Date(clock.getTime() - ahead(near));
  return clockOf(time, zone).getTime() === clock.getTime() || time > near ? time : near;
}
/** The zone's clock as a Date a screen draws with getDate() and getHours(), whatever the zone of its browser. */
export function shownIn(time: Date, zone: string) {
  const p = localParts(time.getTime(), zone);
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute);
}
