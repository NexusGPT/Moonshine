import type { Need, Needs, Sched, Search } from "../../../../src/screen-types.ts";
import { clockOf, shownIn, timeOf } from "../../../../src/zone-clock.ts";
import { dayNth, nextDay, timeWords } from "../need-dates.ts";
import { APPSENDING } from "../words.ts";

export const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  DAYL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH = [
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
export const wd = (d: Date) => (d.getDay() + 6) % 7;
export const UNIT: { [rep: string]: string[] } = {
  hour: ["hour", "hours"],
  day: ["day", "days"],
  week: ["week", "weeks"],
  month: ["month", "months"]
};
export function schedText(f: Sched): string {
  if (f.until) return `${schedText({ ...f, until: undefined })}, until the need closes`;
  if (f.only && f.rep !== "week" && f.rep !== "month")
    return `${schedText({ ...f, only: undefined })}, only ${f.only.map(i => DAY[i]).join(", ")}`;
  if (f.rep === "once") return `Once, ${timeWords(f.date || "")}`;
  const ev = f.n > 1 ? `Every ${f.n} ${UNIT[f.rep][1]}` : `Every ${UNIT[f.rep][0]}`;
  if (f.rep === "hour") return `${ev}, ${f.at} to 18:00`;
  if (f.rep === "day") return `${ev} at ${f.at}`;
  if (f.rep === "week") {
    const d = [...(f.days || [])].sort();
    const wkd = d.join() === "0,1,2,3,4";
    return f.n === 1 && wkd
      ? `Every weekday at ${f.at}`
      : `${ev} on ${d.length === 7 ? "every day" : d.map(i => DAY[i]).join(", ")} at ${f.at}`;
  }
  return `${ev} on the ${dayNth(Number(f.dom))} at ${f.at}`;
}
/* A schedule read from its stored words, for a search stored with words and no schedule: "Every weekday at 07:00", "Once, 2 December",
 "Weekly Monday 09:00", "Every 2 weeks on Mon, Thu at 07:00", "Every day at 07:00", "Every 3 months on the 1st at 12:00". null when the words
 name no time to run at. */
export function readSched(text: unknown) {
  const t = String(text || "").trim(),
    lo = t.toLowerCase();
  if (!t) return null;
  const hm = /(\d{1,2}):(\d{2})/.exec(t),
    at = hm ? `${hm[1].padStart(2, "0")}:${hm[2]}` : null,
    n = +((/every (\d+)/.exec(lo) || [])[1] || 1);
  if (/^once\b/.test(lo)) {
    const date = t
      .replace(/^once\b[,\s]*/i, "")
      .replace(/(,\s*)?(at\s*)?\d{1,2}:\d{2}.*$/, "")
      .trim();
    return { rep: "once", n: 1, date, at: at || "09:00" };
  }
  if (!at) return null;
  const days = DAYL.map((d, i) =>
    new RegExp(`\\b${d.slice(0, 3).toLowerCase()}`).test(lo.replace(/\bweekdays?\b/g, "")) ? i : -1
  ).filter(i => i >= 0);
  if (/\bhour/.test(lo)) return { rep: "hour", n, at };
  if (/\bweekday/.test(lo)) return { rep: "week", n: 1, days: [0, 1, 2, 3, 4], at };
  if (/every day|\bdaily\b/.test(lo)) return { rep: "day", n: 1, at };
  if (/\bmonth/.test(lo)) {
    const dom = +((/(\d{1,2})(st|nd|rd|th)\b/.exec(lo) || [])[1] || 0);
    return dom ? { rep: "month", n, dom, at } : null;
  }
  if (days.length) return { rep: "week", n, days, at };
  if (/\bdays?\b/.test(lo)) return { rep: "day", n, at };
  return null;
}
/* of a zone's clock (src/zone-clock.ts): its day stands in the UTC fields */
const weekday = (d: Date) => (d.getUTCDay() + 6) % 7;
const dayNo = (d: Date) => Math.floor(d.getTime() / 864e5);
const every = (count: number, n: number) => ((count % n) + n) % n === 0;

/** The next `k` runs of a repeating schedule: the times the server's searchDue (server/app/schedule/when.ts) runs it at, counted like it
    from when the search was made, on the clock of `zone`, the sending hours' (words.ts APPSENDING.zone). None for one that runs once. */
export function nextDates(f: Sched, k: number, made: Date | number, zone: string, now: Date = new Date()): Date[] {
  if (f.rep === "once") return [];
  const first = f.first ? timeOf(new Date(`${f.first}Z`), zone) : null,
    out = first && first > now ? [first] : [],
    after = out[0] || now,
    today = clockOf(now, zone),
    base = Number.isFinite(+made) && +made > 0 ? clockOf(new Date(made), zone) : new Date(Date.UTC(1970, 0, 5)),
    [hh, mm] = f.at.split(":").map(Number);
  for (let d = 0; d < 800 && out.length < k; d++) {
    const day = new Date((dayNo(today) + d) * 864e5),
      ok =
        f.rep === "week"
          ? (f.days || []).includes(weekday(day)) &&
            every((dayNo(day) - weekday(day) - dayNo(base) + weekday(base)) / 7, f.n)
          : f.rep === "month"
            ? day.getUTCDate() === f.dom &&
              every((day.getUTCFullYear() - base.getUTCFullYear()) * 12 + day.getUTCMonth() - base.getUTCMonth(), f.n)
            : (!f.only || f.only.includes(weekday(day))) && (f.rep === "hour" || every(dayNo(day) - dayNo(base), f.n));
    if (!ok) continue;
    for (let h = hh; h <= (f.rep === "hour" ? 18 : hh); h += f.n) {
      const t = timeOf(new Date(day.getTime() + (h * 60 + mm) * 6e4), zone);
      if (t > after && out.length < k) out.push(t);
    }
  }
  return out;
}

/** A time, or now, on the clock searches run by: the one of the sending hours. */
export const onClock = (t: Date = new Date()) => shownIn(t, APPSENDING.zone);
/** The next `k` runs of a schedule. */
const runsOf = (f: Sched, k: number, made: number) => nextDates(f, k, made, APPSENDING.zone);
export const nextRun = (f: Sched, made: number): Date | undefined => runsOf(f, 1, made)[0];
export function nextRuns(f: Sched, made: number) {
  return f.rep === "once" ? [timeWords(f.date || "")] : runsOf(f, 3, made).map(whenText);
}
function whenText(at: Date) {
  const t = onClock(at),
    NOW = onClock();
  {
    const dd = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(NOW).setHours(0, 0, 0, 0)) / 864e5),
      hm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    return dd === 0
      ? `Today ${hm}`
      : dd === 1
        ? `Tomorrow ${hm}`
        : dd < 7
          ? `${DAYL[wd(t)]} ${hm}`
          : `${DAY[wd(t)]} ${t.getDate()} ${MONTH[t.getMonth()].slice(0, 3)}, ${hm}`;
  }
}
/* The next run in the few words of a row, the tile and the side bar: "Thu 07:00" within six days, "14 Dec" later; "None" for no next run */
export function shortText(at: Date) {
  const t = onClock(at),
    NOW = onClock(),
    dd = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(NOW).setHours(0, 0, 0, 0)) / 864e5);
  return dd < 7
    ? `${DAY[wd(t)]} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`
    : `${t.getDate()} ${MONTH[t.getMonth()].slice(0, 3)}`;
}
export const nextOf = (f: Sched | null | undefined, made: number) => {
  const t = f && f.rep !== "once" ? nextRun(f, made) : null;
  return t ? shortText(t) : "None";
};
/* The schedule of a stored search: its own, else the one its words read as (readSched), else every Monday at 07:00 */
export const schedOf = (it: Search | null | undefined) =>
  it?.f && typeof it.f === "object" ? it.f : readSched(it?.sched) || { rep: "week", n: 1, days: [0], at: "07:00" };
/** The next run of the searches of a need, a place in the list of needs (of every search when null): the earliest of those that run
   again, as a line writes it; "None" when none does. The page of the searches and the side bar both read it. */
export function nextOfNeed(items: Search[], n: number | null) {
  const ts = items
    .filter(
      it => !it.paused && !it.archived && it.draft !== true && (n == null || it.need == null || Number(it.need) === n)
    )
    .map(it => nextRun(schedOf(it), Date.parse(it.at || "")))
    .filter(t => t !== undefined)
    .sort((a, b) => a.getTime() - b.getTime());
  return ts.length ? shortText(ts[0]) : "None";
}
export const needNext = (X: Needs, need: Need) => {
  const i = X.needs.indexOf(need);
  return nextOfNeed(X.searches, i < 0 ? null : i);
};

/* ---- a schedule while it is changed in its window ---- */
export const PRESETS: { id: string; l: string; set: Pick<Sched, "rep" | "n"> & { days?: number[] } }[] = [
  { id: "day1", l: "Every day", set: { rep: "day", n: 1 } },
  { id: "day3", l: "Every 3 days", set: { rep: "day", n: 3 } },
  { id: "week1", l: "Every weekday", set: { rep: "week", n: 1, days: [0, 1, 2, 3, 4] } },
  { id: "week2", l: "Every 2 weeks", set: { rep: "week", n: 2 } },
  { id: "month1", l: "Every month", set: { rep: "month", n: 1 } },
  { id: "month3", l: "Every 3 months", set: { rep: "month", n: 3 } },
  { id: "month4", l: "Every 4 months", set: { rep: "month", n: 4 } }
];
export const isPreset = (f: Sched, { set }: (typeof PRESETS)[number]) =>
  f.rep === set.rep && f.n === set.n && (!set.days || f.days?.join() === set.days.join());
/** the schedule as its window opens on it */
export const draftOf = (f: Sched): Sched => ({ ...f, days: [...(f.days || [0])], dom: f.dom || 1 });
/** another way to repeat, with what that way needs; the window shows no days for an hourly or daily one */
export const withRep = (f: Sched, set: Pick<Sched, "rep"> & Partial<Sched>): Sched => {
  const { only: _only, ...g } = { ...f, ...set };
  if (g.rep === "once") g.date = g.date || nextDay(1, onClock()).toLocaleDateString("en-CA");
  if (g.rep === "week" && !g.days?.length) g.days = [0];
  return { ...g, dom: g.dom || 1 };
};
/** the schedule that is kept: a search run once has no first run of its own */
export const doneOf = (f: Sched): Sched => {
  const { first, ...g } = { ...f, days: [...(f.days || [])] };
  return g.rep === "once" || first == null ? g : { ...g, first };
};
