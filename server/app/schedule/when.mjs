/* When a job's work is due. Pure: every function takes its "now"; local time, as the screens draw it.

   searchDue(f, { since, now, anchor }) -> Date | null
     f is the schedule a person set on a search of x.searches (public/app/ui/screen-searches.js schedText, nextRuns):
     { rep: "once" | "hour" | "day" | "week" | "month", n, days (0 is Monday), at "HH:MM", dom, date }.
     The answer is the latest time of the schedule after since and at or before now, else null. The counts of
     "every n days, weeks, months" start at the anchor (the search's creation; else Monday 5 January 1970), so a
     search keeps its rhythm whatever day the timer reads it. An hourly search runs from the hour of at to 18:00.
   stepDue(sequence, run, now, hours, counts?) -> index | null
     sequence is an item of x.sequences.list, run its record of one person (runs[<sequence>][<person>]). The next
     step is the first whose record does not count (counts(record); by default any record counts). Step 1 is due at
     once; a later step is due its d days after the day of the step before, from the start of the sending hours. Hours are
     the settings' sending_hours { start, end, time_zone }, and a day is a day of that zone, whatever the server's clock.
     A step with a condition ("Once the invitation is accepted") waits too until the run is marked
     accepted (run.accepted), which sequences.mjs writes once the messaging connector says the person is connected.
     A stopped person has nothing due.
   awaitsAcceptance(sequence, run, now, hours, counts?) -> index | null: that step with a condition, its day come, not accepted yet.
   inHours(t, hours): whether a send may go at that time.
   zonePlace(zone): the zone's place in words, "New York" of "America/New_York". */

import { dayIn, minutesIn } from "../usecases/campaigns/clock.mjs";
import { clockMinutes } from "../usecases/settings/clock.mjs";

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

/** @param {unknown} v @returns {[number, number] | null} */
const hm = v => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? ""));
  if (!m) return null;
  const h = +m[1],
    mi = +m[2];
  return h < 24 && mi < 60 ? [h, mi] : null;
};
const dayOf = (/** @type {Date} */ d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayOf = (/** @type {Date} */ d) => {
  const x = dayOf(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const daysBetween = (/** @type {Date} */ a, /** @type {Date} */ b) =>
  Math.round((dayOf(b).getTime() - dayOf(a).getTime()) / DAY_MS);
const mod = (/** @type {number} */ a, /** @type {number} */ n) => ((a % n) + n) % n;
/** @param {unknown} d @returns {d is Date} */
const valid = d => d instanceof Date && !Number.isNaN(d.getTime());

/** The day of a "once" schedule: "2026-12-09", or the screen's "9 December" (this year of now). */
/** @param {unknown} date @param {Date} now */
function onceDay(date, now) {
  const s = String(date ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})\s+([A-Za-z]+)/.exec(s);
  if (!m) return null;
  const month = MONTHS.findIndex(x => x.startsWith(m[2].toLowerCase()) && m[2].length >= 3);
  return month < 0 ? null : new Date(now.getFullYear(), month, +m[1]);
}

/** @param {import("./stored-docs.ts").Schedule | null | undefined} f @param {{ since?: Date | null, now?: Date, anchor?: Date | null }} [o] */
export function searchDue(f, { since, now, anchor } = {}) {
  if (!f || typeof f !== "object" || !valid(now)) return null;
  const t = hm(f.at);
  if (!t) return null;
  const from = valid(since) ? since : new Date(now.getTime() - DAY_MS);
  const at = (/** @type {Date} */ day, h = t[0]) => {
    const x = new Date(day);
    x.setHours(h, t[1], 0, 0);
    return x;
  };
  const inside = (/** @type {Date} */ x) => x > from && x <= now;
  if (f.rep === "once") {
    const d = onceDay(f.date, now);
    const x = d && at(d);
    return x && inside(x) ? x : null;
  }
  const n = Number.isInteger(f.n) && f.n >= 1 ? f.n : 1;
  const base = valid(anchor) ? anchor : EPOCH_MONDAY;
  /** @type {(day: Date) => boolean} */
  let ok;
  if (f.rep === "day" || f.rep === "hour") ok = day => f.rep === "hour" || mod(daysBetween(base, day), n) === 0;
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

/** @typedef {{ start: string, end: string, time_zone: string }} Hours the settings' sending_hours */
/** Whether a time is inside the sending hours. @param {Date} t @param {Hours} hours */
export const inHours = (t, hours) => {
  const m = minutesIn(t, hours.time_zone);
  return m >= clockMinutes(hours.start) && m <= clockMinutes(hours.end);
};
/** @param {string} zone */
export const zonePlace = zone => zone.slice(zone.lastIndexOf("/") + 1).replaceAll("_", " ");

/** The record of one step of a person's run (sequences.mjs writes it).
    @typedef {{ ch?: string, at?: string, on: string, by?: string, dry?: boolean, failed?: string | boolean, already?: string, ref?: string }} StepRecord
    One person's run of a sequence: the records of the steps taken so far, and whether they stopped or accepted the invitation.
    @typedef {{ stopped?: unknown, accepted?: boolean, wait?: string, held?: string, steps?: { [step: number]: StepRecord } }} Run
    A sequence as the Sequences screen stores it (an item of x.sequences.list); only the steps are read here.
    @typedef {{ steps?: { d?: number | string, cond?: string | boolean }[] }} SequenceShape */

/* The next step of a run once its day has come, { i, cond }, else null. */
/** @param {SequenceShape | null | undefined} sequence @param {Run | undefined} run @param {Date} now @param {Hours} hours @param {(record: StepRecord | undefined) => boolean} counts */
function nextStep(sequence, run, now, hours, counts) {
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

/** @param {SequenceShape | null | undefined} sequence @param {Run | undefined} run @param {Date} now @param {Hours} hours @param {(record: StepRecord | undefined) => boolean} [counts] */
export function stepDue(sequence, run, now, hours, counts = Boolean) {
  const n = nextStep(sequence, run, now, hours, counts);
  return n && (!n.cond || run?.accepted === true) ? n.i : null;
}

/** @param {SequenceShape | null | undefined} sequence @param {Run | undefined} run @param {Date} now @param {Hours} hours @param {(record: StepRecord | undefined) => boolean} [counts] */
export function awaitsAcceptance(sequence, run, now, hours, counts = Boolean) {
  const n = nextStep(sequence, run, now, hours, counts);
  return n && n.cond && run?.accepted !== true ? n.i : null;
}
