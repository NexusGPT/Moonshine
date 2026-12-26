/* When a message was written, in the words of the Inbox. */
import { dayWords } from "../need-dates.ts";

/** its time in milliseconds: an ISO time, or "HH:MM" with the day written as "8 December" (this year's, or last year's when it would be ahead) */
export const msOf = (m: { at?: string; day?: string }) => {
  const a = String(m.at || "");
  if (/^\d{4}-\d\d-\d\dT/.test(a)) return Date.parse(a);
  const y = new Date().getFullYear(),
    t = Date.parse(`${m.day || ""} ${y} ${a}`);
  return t > Date.now() + 864e5 ? Date.parse(`${m.day || ""} ${y - 1} ${a}`) : t;
};
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const dayLabel = (ms: number, day?: string) => {
  if (!Number.isFinite(ms)) return day || "";
  const d = new Date(ms),
    ago = Math.round((midnight(new Date()) - midnight(d)) / 864e5);
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : dayWords(d);
};
export const hhmm = (ms: number, at?: string) =>
  Number.isFinite(ms) ? new Date(ms).toTimeString().slice(0, 5) : String(at || "");
/** its hour when it is of today, else its day */
export const timeOf = (ms: number, m: { at?: string; day?: string } = {}) =>
  dayLabel(ms, m.day) === "Today" ? hhmm(ms, m.at) : dayLabel(ms, m.day);
/** so many minutes in words: "12 min", "3 h", "2 days" */
export const ageOf = (min: number) => {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  return m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)}${m < 2880 ? " day" : " days"}`;
};
/** what the waits (in minutes) say together: how many are new and how long the longest is */
export const waitsSaid = (mins: number[]) => {
  if (!mins.length) return "";
  const fresh = mins.filter(m => m < 1440).length,
    longest = ageOf(Math.max(...mins));
  return fresh ? `${fresh} wrote in the last 24 hours, the longest waits ${longest}` : `The longest waits ${longest}`;
};
/** a day inside a sentence: "today", "in March 2025", "on Monday 30 November" */
export const whenIn = (day: string | undefined) =>
  !day
    ? ""
    : /^(today|yesterday)$/i.test(day)
      ? day.toLowerCase()
      : /^[A-Z][a-z]+ \d{4}$/.test(day)
        ? `in ${day}`
        : `on ${day}`;
/** tomorrow at 09:00 on the clock of whoever looks */
export const tomorrowAt9 = (now = new Date()) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9).toISOString();
/** whether a conversation is still snoozed: until its time comes, or the person writes again */
export const asleep = (c: { snooze?: string | null; snoozedAt?: number }, lastTheirs?: number, now = Date.now()) =>
  Date.parse(c.snooze ?? "") > now && !((lastTheirs ?? 0) > (c.snoozedAt ?? now));
