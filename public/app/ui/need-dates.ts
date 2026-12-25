/* The dates of a need: its closing day against today, and when its searches last ran. */
import type { Needs, Search } from "../../../src/screen-types.ts";
import type { Sched } from "../../../src/screen-types-search.ts";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

/** The year of a day written without one: the year that puts it within six months of today. */
export function nearYear(month: number, now: Date = new Date()): number {
  const ahead = month - now.getMonth();
  return now.getFullYear() + (ahead > 6 ? -1 : ahead < -5 ? 1 : 0);
}

/** A day in words, with its year only when it is not the near one ("18 December", "18 December 2027"). */
export function dayWords(d: Date, now: Date = new Date()): string {
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === nearYear(d.getMonth(), now) ? day : `${day} ${d.getFullYear()}`;
}

/** The day of a stored date in words, always with its year ("18 December 2026"); "" for any other text. */
export function dayFull(v: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : "";
}

/** A day of the month in words, "1st", "22nd". */
export function dayNth(n: number): string {
  return (
    n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th")
  );
}

/** Whole days from today to a closing day ("18 December", "18 December 2027" or "2026-12-18"); below 0 once it has passed. */
export function daysLeft(s: string | null | undefined, now: Date = new Date()): number | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""),
    words = /^(\d{1,2}) (\w+)(?: (\d{4}))?/.exec(s || ""),
    month = iso ? +iso[2] - 1 : words ? MONTHS.indexOf(words[2]) : -1;
  if (month < 0) return null;
  const [year, day] = iso ? [+iso[1], +iso[3]] : [+(words?.[3] ?? nearYear(month, now)), +(words?.[1] ?? 0)];
  return Math.round((Date.UTC(year, month, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}

/** "Closes in 10 days", "Closes today", "3 days late": a need stays open after its day. */
export function closesIn(days: number): string {
  const n = Math.abs(days),
    span = `${n} day${n === 1 ? "" : "s"}`;
  return days < 0 ? `${span} late` : days === 0 ? "Closes today" : `Closes in ${span}`;
}

/** What a need's header says of its closing day: "closes 11 December 2026", or how late it is while the need stays open. */
export function closingSaid(closes: string, open: boolean, now: Date = new Date()): string {
  const day = dayFull(closes) || closes,
    left = open ? daysLeft(closes, now) : null;
  return left != null && left < 0 ? `was due ${day}, ${closesIn(left)}` : `closes ${day}`;
}

/** The day `n` days from today, at that time. */
export function dayAhead(n: number, hour = 0, minute = 0): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, hour, minute);
}

/** The next `weekday` (0 is Sunday) after today. */
export function nextDay(weekday: number, now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((weekday - now.getDay() + 6) % 7) + 1);
}

/** A stored time in words on the day it is read ("Today 14:05", "Yesterday 14:05", "7 December 14:05"), a stored day as its day; any
    other text as it is. */
export function timeWords(v: string, now: Date = new Date()): string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:([T ])\d{2}:\d{2})?/.exec(v);
  if (!m) return v;
  if (!m[2]) return dayWords(new Date(`${m[1]}T00:00`), now);
  const d = new Date(v.replace(" ", "T")),
    ago = -(daysLeft(d.toLocaleDateString("en-CA"), now) ?? NaN);
  return `${ago === 0 ? "Today" : ago === 1 ? "Yesterday" : dayWords(d, now)} ${d.toTimeString().slice(0, 5)}`;
}

/** What a search stored of its last run. An older page stored "Today 14:05", which names no day: the run's own time, else "Earlier". */
export function storedRun(s: Pick<Search, "last" | "run">): string {
  return /^today\b/i.test(s.last || "") ? s.run?.at || "Earlier" : s.last || "";
}

/** The latest run of some searches as a time, from what each run stored and from when it found its people; null when none ran. */
export function lastRunAt(searches: Search[], foundAt: (string | null | undefined)[]): string | null {
  const times = [...searches.flatMap(s => [s.run?.at, s.last]), ...foundAt]
    .map(v => (/^\d{4}-\d{2}-\d{2}/.test(v || "") ? Date.parse(v || "") : NaN))
    .filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}

const weekday = (d: Date) => (d.getDay() + 6) % 7;
const dayNo = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const every = (count: number, n: number) => ((count % n) + n) % n === 0;

/** The next `k` runs of a repeating schedule: the times the server's searchDue (server/app/schedule/when.ts) runs it at, counted like it
    from when the search was made. None for one that runs once. */
export function nextDates(f: Sched, k: number, made: Date | number, now: Date = new Date()): Date[] {
  if (f.rep === "once") return [];
  const first = f.first ? new Date(f.first) : null,
    out = first && first > now ? [first] : [],
    after = out[0] || now,
    base = Number.isFinite(+made) && +made > 0 ? new Date(made) : new Date(1970, 0, 5),
    [hh, mm] = f.at.split(":").map(Number);
  for (let d = 0; d < 800 && out.length < k; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d),
      ok =
        f.rep === "week"
          ? (f.days || []).includes(weekday(day)) &&
            every((dayNo(day) - weekday(day) - dayNo(base) + weekday(base)) / 7, f.n)
          : f.rep === "month"
            ? day.getDate() === f.dom &&
              every((day.getFullYear() - base.getFullYear()) * 12 + day.getMonth() - base.getMonth(), f.n)
            : (!f.only || f.only.includes(weekday(day))) && (f.rep === "hour" || every(dayNo(day) - dayNo(base), f.n));
    if (!ok) continue;
    for (let h = hh; h <= (f.rep === "hour" ? 18 : hh); h += f.n) {
      const t = new Date(day);
      t.setHours(h, mm, 0, 0);
      if (t > after && out.length < k) out.push(t);
    }
  }
  return out;
}

/** When a task of Home is due, against today. A reminder of before its day was kept has no day to say. */
export function dueOf({ on, due, tone, ic, done }: Needs["tasks"][number], now: Date = new Date()) {
  const ahead = on ? Math.round((Date.parse(on) - Date.parse(now.toLocaleDateString("en-CA"))) / 864e5) : 0;
  if (!on) return { said: ic === "bell" ? "Reminder" : due, tone };
  if (ahead < 0) return { said: `Since ${dayWords(new Date(`${on}T12:00`))}`, tone: done ? tone : "warn" };
  return { said: ahead ? "Tomorrow" : "Today", tone: ahead || done ? tone : "info" };
}
