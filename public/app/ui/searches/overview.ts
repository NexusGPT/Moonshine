/* What the list of searches says: its lines, newest first, its figures, and the last runs of the sample. */
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { O01CLOCK } from "../data.ts";
import { nextDates } from "../need-dates.ts";
import { R, RUNS, data, nameOf, pst } from "./base.ts";
import { model } from "./model.ts";
import { inNeed, inNeedOf } from "./need-add.ts";
import { nextOf, shortText } from "./schedule.ts";
import { ofNeed } from "./visit.ts";

export type Row = { S: SearchRec; i: number };
export function rows(K: App): Row[] {
  return model(K)
    .L.map((S, i) => ({ S, i }))
    .filter(({ S }) => !S.archived && !S.draft && S.at != null)
    .sort((a, b) => (b.S.created || 0) - (a.S.created || 0) || a.i - b.i);
}
/** the newest search, when it was made in the last day */
export const isLatest = (all: Row[], S: SearchRec) => all[0]?.S === S && Date.now() - (S.created || 0) < 864e5;

export function newPeople(K: App): Person[] {
  const M = model(K);
  if (!M.real) return M.top.filter(M.L[0].isNew);
  return [...new Set(rows(K).flatMap(({ S }) => S.people.filter(p => S.isNew(p))))];
}
export function figures(K: App) {
  const M = model(K),
    all = rows(K),
    first = M.L[0];
  if (!M.real)
    return {
      people: M.top.length,
      crm: M.L[1].people.length,
      fresh: newPeople(K).length,
      put: M.top.filter(p => pst(K, p) >= 1).length,
      next: first.paused ? "Paused" : nextOf(first.f, first.created || 0),
      of: nameOf(first)
    };
  const people = [...new Set(all.flatMap(({ S }) => S.people))],
    times = all
      .filter(({ S }) => !S.paused && S.f.rep !== "once")
      .map(({ S }) => nextDates(S.f, 1, S.created || 0)[0])
      .filter(Boolean)
      .sort((a, b) => a.getTime() - b.getTime());
  return {
    people: people.length,
    crm: people.filter(p => p.bo).length,
    fresh: newPeople(K).length,
    put: people.filter(p => inNeed(K, p) || all.some(({ S }) => S.people.includes(p) && inNeedOf(K, S, p))).length,
    next: times.length ? shortText(times[0]) : "None",
    of: "Every search of this need"
  };
}
/** the searches of other needs that the list holds too */
export const ofOthers = (K: App) => rows(K).filter(({ S }) => !ofNeed(data(K), S)).length;

/** what the search looks for, in a few words */
export const looksFor = (S: SearchRec) =>
  S.crit
    .slice(0, 4)
    .map(g => [...g.inc, ...g.exc.map(x => `not ${x.toLowerCase()}`)].join(", "))
    .join(" · ");

/** the state of a search as its badge says it */
export function stateOf(S: SearchRec, i: number): { label: string; tone: string; icon: string } {
  if (R.busy.has(i) || (R.run && R.sel === i)) return { label: "Running", tone: "info", icon: "loader-circle" };
  if (S.paused) return { label: "Paused", tone: "mute", icon: "pause" };
  if (S.state === "No result") return { label: "No result", tone: "warn", icon: "circle-alert" };
  if (S.state === "Done") return { label: "Done", tone: "mute", icon: "circle-check" };
  return S.state === "Running"
    ? { label: "Running", tone: "good", icon: "loader-circle" }
    : { label: "Scheduled", tone: "good", icon: "calendar-clock" };
}

export type Run = { S: SearchRec; i: number; when: string; n: number };
/** SAMPLE: the last six runs, in the order they happened */
export function lastRuns(K: App): Run[] {
  const order = [
    `Today ${O01CLOCK.todayAt(240)}`,
    "Yesterday 07:00",
    "Wednesday 07:00",
    "Tuesday 09:00",
    "Tuesday 07:00",
    "Monday 07:00, first run"
  ];
  return model(K)
    .L.slice(0, 2)
    .flatMap((S, i) => RUNS(S.runs).map(r => ({ S, i, when: String(r[0]), n: Number(r[1]) })))
    .sort((a, b) => order.indexOf(a.when) - order.indexOf(b.when))
    .slice(0, 6);
}
