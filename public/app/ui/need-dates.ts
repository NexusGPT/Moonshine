/* The dates of a need: its closing day against today, and when its searches last ran. */
import type { Search } from "../../../src/screen-types.ts";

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

/** Whole days from today to a closing day ("18 December", "18 December 2027" or "2026-12-18"); below 0 once it has passed. */
export function daysLeft(s: string | null | undefined, now: Date = new Date()): number | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""),
    words = /^(\d{1,2}) (\w+)(?: (\d{4}))?/.exec(s || ""),
    month = iso ? +iso[2] - 1 : words ? MONTHS.indexOf(words[2]) : -1;
  if (month < 0) return null;
  const [year, day] = iso ? [+iso[1], +iso[3]] : [+(words?.[3] ?? nearYear(month, now)), +(words?.[1] ?? 0)];
  return Math.round((Date.UTC(year, month, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}

/** "Closes in 10 days", "Closes today", "Closed 3 days ago". */
export function closesIn(days: number): string {
  const n = Math.abs(days),
    span = `${n} day${n === 1 ? "" : "s"}`;
  return days < 0 ? `Closed ${span} ago` : days === 0 ? "Closes today" : `Closes in ${span}`;
}

/** The latest run of some searches as a time, from what each run stored and from when it found its people; null when none ran. */
export function lastRunAt(searches: Search[], foundAt: (string | null | undefined)[]): string | null {
  const times = [...searches.flatMap(s => [s.run?.at, s.last]), ...foundAt]
    .map(v => (/^\d{4}-\d{2}-\d{2}/.test(v || "") ? Date.parse(v || "") : NaN))
    .filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}
