/* When the search of a new need runs: the first time, then on which days, at what hour and until when. */
import { dayAhead, dayWords } from "../need-dates.ts";
import { APPSENDING, plural } from "../words.ts";
import { nextDates, onClock } from "../searches/schedule.ts";
import type { Sched } from "../../../../src/screen-types-search.ts";
import { S, real } from "./state.ts";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** the week as people read it */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const UNITS = ["hour", "day", "week", "month"];

/* every date below is read on the clock searches run by */
const tomorrow7 = () => dayAhead(1, 7, 0, onClock());

/** the closing date in words; the sample's needs close a week from today */
export function closing() {
  if (!real()) return dayWords(dayAhead(7, 23, 59, onClock()));
  const d = new Date(`${S.closes}T12:00`);
  return S.closes && !Number.isNaN(d.getTime()) ? dayWords(d) : "";
}
/** whether the repeats stop at the closing date: with no date typed there is nothing to stop at */
export const ends = () => S.until === "close" && !!closing();
/** the choice "The closing date": a need with none yet starts from a month ahead */
export const untilClosing = () => ({
  until: "close",
  closes: S.closes || (real() ? dayAhead(30, 0, 0, onClock()).toLocaleDateString("en-CA") : "")
});
export const hourSaid = (d: Date) => d.toTimeString().slice(0, 5);
export function daySaid(d: Date) {
  const midnight = (x: Date) => new Date(x).setHours(0, 0, 0, 0),
    ahead = Math.round((midnight(d) - midnight(onClock())) / 864e5),
    day = DAYS[d.getDay()];
  return ahead === 0 ? `Today, ${day}` : ahead === 1 ? `Tomorrow, ${day}` : day;
}

/** the schedule as the Searches screen and the server's job read it */
export function schedule(): Sched {
  const tomorrow = tomorrow7(),
    now = S.first === "now",
    date = (d: Date) => d.toLocaleDateString("en-CA");
  if (!S.rep) {
    const d = now ? onClock() : tomorrow;
    return { rep: "once", n: 1, date: date(d), at: hourSaid(d) };
  }
  const days = [...S.days].map(d => (d + 6) % 7).sort(),
    some = S.unit !== "month" && days.length < 7,
    weekly = S.unit === "week" || (S.unit === "day" && S.n === 1 && some);
  return {
    rep: weekly ? "week" : S.unit,
    n: S.n,
    at: S.unit === "hour" ? "07:00" : S.time,
    ...(weekly ? { days } : some ? { only: days } : {}),
    ...(S.unit === "month" ? { dom: onClock().getDate() } : {}),
    ...(now ? {} : { first: `${date(tomorrow)}T07:00` }),
    ...(ends() ? { until: "close" } : {})
  };
}
/** at most this many runs are worked out: a search with no end shows "400+" */
export const MOST_RUNS = 400;
export function runs() {
  const first = S.first === "now" ? onClock() : tomorrow7(),
    end = !ends() ? null : real() ? new Date(`${S.closes}T23:59`) : dayAhead(7, 23, 59, onClock());
  if (!S.rep) return [first];
  const next = nextDates(schedule(), MOST_RUNS, Date.now(), APPSENDING.zone)
    .map(t => onClock(t))
    .filter(t => t > first && !(end && t > end));
  return [first, ...next].slice(0, MOST_RUNS);
}
/** "Now, then every weekday at 07:00, until 31 December" */
export function scheduleSaid() {
  const first = S.first === "now" ? "Now" : "Tomorrow 07:00";
  if (!S.rep) return `${first}, once`;
  const on = WEEK.filter(d => S.days.has(d)),
    weekdays = [1, 2, 3, 4, 5].every(d => S.days.has(d)),
    names = (list: number[], between: string) => list.map(d => DAYS[d]).join(between),
    days =
      on.length === 7
        ? ""
        : weekdays
          ? [
              " on weekdays",
              names(
                [6, 0].filter(d => S.days.has(d)),
                " and "
              )
            ]
              .filter(Boolean)
              .join(" and ")
          : ` on ${names(on, ", ")}`,
    daily = S.unit === "day" && S.n === 1,
    every = daily
      ? days === " on weekdays"
        ? "every weekday"
        : `every day${days}`
      : `every ${S.n > 1 ? plural(S.n, S.unit) : S.unit}${S.unit === "month" ? "" : days}`,
    until = ends() ? `, until ${closing()}` : "";
  return `${first}, then ${every}${S.unit === "hour" ? ", 07:00 to 18:00" : ` at ${S.time}`}${until}`;
}
