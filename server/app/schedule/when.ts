/* When a job's work is due. Pure: every function takes its "now"; local time, as the screens draw it.

   searchDue(f, { since, now, anchor }) -> Date | null
     f is the schedule a person set on a search of x.searches (public/app/ui/searches/schedule.ts schedText, nextRuns):
     { rep: "once" | "hour" | "day" | "week" | "month", n, days (0 is Monday), at "HH:MM", dom, date }.
     The answer is the latest time of the schedule after since and at or before now, else null. The counts of
     "every n days, weeks, months" start at the anchor (the search's creation; else Monday 5 January 1970), so a
     search keeps its rhythm whatever day the timer reads it. An hourly search runs from the hour of at to 18:00.
     only: the days an hourly or daily one keeps to. first: its first run, nothing before it. The screens list the same
     times ahead (public/app/ui/need-dates.ts nextDates).
   stepDue(sequence, run, now, hours, counts?) -> index | null
     sequence is an item of x.sequences.list, run its record of one person (runs[<sequence>][<person>]). The next
     step is the first whose record does not count (counts(record); by default any record counts). Step 1 is due at
     once; a later step is due its d days after the day of the step before, from the start of the sending hours. Hours are
     the settings' sending_hours { start, end, time_zone }, and a day is a day of that zone, whatever the server's clock.
     A step with a condition ("Once the invitation is accepted") waits too until the run is marked
     accepted (run.accepted), which sequences.ts writes once the messaging connector says the person is connected.
     A stopped person has nothing due.
   awaitsAcceptance(sequence, run, now, hours, counts?) -> index | null: that step with a condition, its day come, not accepted yet.
   inHours(t, hours): whether a send may go at that time.
   zonePlace(zone): the zone's place in words, "New York" of "America/New_York". */

import { dayIn, minutesIn } from "../usecases/campaigns/clock.ts";
import { clockMinutes } from "../usecases/settings/clock.ts";

const DAY_MS = 864e5;
const HOUR_END = 18;
const MAX_DAYS = 800;
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december"
];
const EPOCH_MONDAY = new Date(1970, 0, 5);

const hm = (v: unknown): [number, number] | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? ""));
  if (!m) return null;
  const h = +m[1],
    mi = +m[2];
  return h < 24 && mi < 60 ? [h, mi] : null;
};
const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayOf = (d: Date) => {
  const x = dayOf(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const daysBetween = (a: Date, b: Date) => Math.round((dayOf(b).getTime() - dayOf(a).getTime()) / DAY_MS);
const mod = (a: number, n: number) => ((a % n) + n) % n;
const valid = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime());

/** The day of a "once" schedule or of a need's closing: "2026-12-09", "9 December 2027", or "9 December" (the year that puts it
    within six months of now, as the screens write it). */
function onceDay(date: unknown, now: Date) {
  const s = String(date ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/.exec(s);
  if (!m) return null;
  const month = MONTHS.findIndex(x => x.startsWith(m[2].toLowerCase()) && m[2].length >= 3);
  const ahead = month - now.getMonth(),
    near = now.getFullYear() + (ahead > 6 ? -1 : ahead < -5 ? 1 : 0);
  return month < 0 ? null : new Date(m[3] ? +m[3] : near, month, +m[1]);
}
/** Whether a need's closing day has passed; false for none. */
export const closingPassed = (closes: unknown, now: Date) => {
  const d = onceDay(closes, now);
  return !!d && dayOf(now) > d;
};

export function searchDue(
  f: import("./stored-docs.ts").Schedule | null | undefined,
  { since, now, anchor }: { since?: Date | null; now?: Date; anchor?: Date | null } = {}
): Date | null {
  if (!f || typeof f !== "object" || !valid(now)) return null;
  const start = f.first ? new Date(f.first) : null;
  if (valid(start) && !(valid(since) && since >= start))
    return start > now ? null : (searchDue({ ...f, first: undefined }, { since: start, now, anchor }) ?? start);
  const t = hm(f.at);
  if (!t) return null;
  const from = valid(since) ? since : new Date(now.getTime() - DAY_MS);
  const at = (day: Date, h = t[0]) => {
    const x = new Date(day);
    x.setHours(h, t[1], 0, 0);
    return x;
  };
  const inside = (x: Date) => x > from && x <= now;
  if (f.rep === "once") {
    const d = onceDay(f.date, now);
    const x = d && at(d);
    return x && inside(x) ? x : null;
  }
  const n = Number.isInteger(f.n) && f.n >= 1 ? f.n : 1;
  const base = valid(anchor) ? anchor : EPOCH_MONDAY;
  let ok: (day: Date) => boolean;
  if (f.rep === "day" || f.rep === "hour")
    ok = day =>
      (!f.only || f.only.includes((day.getDay() + 6) % 7)) &&
      (f.rep === "hour" || mod(daysBetween(base, day), n) === 0);
  else if (f.rep === "week") {
    if (!Array.isArray(f.days) || !f.days.length) return null;
    ok = day =>
      f.days.includes((day.getDay() + 6) % 7) &&
      mod(Math.round(daysBetween(mondayOf(base), mondayOf(day)) / 7), n) === 0;
  } else if (f.rep === "month") {
    if (!Number.isInteger(f.dom) || f.dom < 1 || f.dom > 31) return null;
    ok = day =>
      day.getDate() === f.dom &&
      mod((day.getFullYear() - base.getFullYear()) * 12 + day.getMonth() - base.getMonth(), n) === 0;
  } else return null;
  const first = Math.max(daysBetween(now, from), -MAX_DAYS);
  for (let k = 0; k >= first; k--) {
    /* from today back to the day of since: the latest time first */
    const day = dayOf(now);
    day.setDate(day.getDate() + k);
    if (!ok(day)) continue;
    const hours =
      f.rep === "hour"
        ? Array.from({ length: HOUR_END + 1 }, (_, h) => h)
            .filter(h => h >= t[0] && (h - t[0]) % n === 0)
            .reverse()
        : [t[0]];
    for (const h of hours) {
      const x = at(day, h);
      if (inside(x)) return x;
    }
  }
  return null;
}

/** the settings' sending_hours */
export type Hours = { start: string; end: string; time_zone: string };
/** Whether a time is inside the sending hours. */
export const inHours = (t: Date, hours: Hours) => {
  const m = minutesIn(t, hours.time_zone);
  return m >= clockMinutes(hours.start) && m <= clockMinutes(hours.end);
};
export const zonePlace = (zone: string) => zone.slice(zone.lastIndexOf("/") + 1).replaceAll("_", " ");

/** The record of one step of a person's run (sequences.ts writes it). */
export type StepRecord = {
  ch?: string;
  at?: string;
  on: string;
  by?: string;
  dry?: boolean;
  failed?: string | boolean;
  already?: string;
  /** nothing went and nothing will, and why (usecases/outreach/no-email.ts); dry is false: it holds in every mode */
  skipped?: string;
  ref?: string;
};
export type Run = {
  stopped?: unknown;
  accepted?: boolean;
  wait?: string;
  held?: string;
  steps?: { [step: number]: StepRecord };
};
export type SequenceShape = { steps?: { d?: number | string; cond?: string | boolean }[] };

/* The next step of a run once its day has come, { i, cond }, else null. */
function nextStep(
  sequence: SequenceShape | null | undefined,
  run: Run | undefined,
  now: Date,
  hours: Hours,
  counts: (record: StepRecord | undefined) => boolean
) {
  const steps = Array.isArray(sequence?.steps) ? sequence.steps : [];
  if (run && run.stopped) return null;
  const done = run && run.steps && typeof run.steps === "object" ? run.steps : {};
  let next = 0;
  while (next < steps.length && counts(done[next])) next++;
  if (next >= steps.length) return null;
  if (next === 0) return { i: 0, cond: false };
  const step = steps[next];
  const before = new Date(done[next - 1].on);
  if (!valid(before)) return null;
  const zone = hours.time_zone,
    wait = Number(step.d) > 0 ? Math.trunc(Number(step.d)) : 0,
    past =
      (Date.parse(dayIn(now, zone)) - Date.parse(dayIn(before, zone))) / DAY_MS - wait; /* whole days since its day */
  return past > 0 || (past === 0 && minutesIn(now, zone) >= clockMinutes(hours.start))
    ? { i: next, cond: !!step.cond }
    : null;
}

export function stepDue(
  sequence: SequenceShape | null | undefined,
  run: Run | undefined,
  now: Date,
  hours: Hours,
  counts: (record: StepRecord | undefined) => boolean = Boolean
) {
  const n = nextStep(sequence, run, now, hours, counts);
  return n && (!n.cond || run?.accepted === true) ? n.i : null;
}

export function awaitsAcceptance(
  sequence: SequenceShape | null | undefined,
  run: Run | undefined,
  now: Date,
  hours: Hours,
  counts: (record: StepRecord | undefined) => boolean = Boolean
) {
  const n = nextStep(sequence, run, now, hours, counts);
  return n && n.cond && run?.accepted !== true ? n.i : null;
}
