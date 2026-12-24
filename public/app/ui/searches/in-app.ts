import type { App, Needs, Person, SearchCrit, SearchRec } from "../../../../src/screen-types.ts";
import { O01SNAME } from "../data.ts";
import { timeWords } from "../need-dates.ts";
import { APPBRAND } from "../words.ts";
import { RUNS, clock, data, has, pos } from "./base.ts";
import { put } from "./keep.ts";

/* The fields Moonshine can read on a profile of a person already in Moonshine. The other fields need the people search. */
export const rng = (c: SearchCrit, v: number | null | undefined) => {
  const r = c.range || (String(c.inc[0] || "").match(/\d+/g) || []).map(Number);
  return r.length < 2 || (v != null && v >= Number(r[0]) && v <= Number(r[1]));
};
export const TEST: { [id: string]: (p: Person, v: string, K: App) => boolean } = {
  titles: (p: Person, v) => pos(p).some(x => has(x.title, v)) || has(p.headline, v),
  loc: (p: Person, v, K: App) => has(p.location, v) || has(K.city(p), v),
  zip: (p: Person, v, K: App) => has(p.location, v.replace(/^\d+\s*/, "")) || has(K.city(p), v.replace(/^\d+\s*/, "")),
  skills: (p: Person, v) => (p.skills || []).some(s => has(s, v)) || has(p.summary, v),
  comp: (p: Person, v) => has(pos(p)[0]?.company, v),
  pastco: (p: Person, v) =>
    pos(p)
      .slice(1)
      .some(x => has(x.company, v)),
  ind: (p: Person, v) => pos(p).some(x => has(x.industry, v)),
  key: (p: Person, v) =>
    v
      .split(/\s+OR\s+/i)
      .some(w => has([p.headline, p.summary, ...pos(p).map(x => [x.title, x.description].join(" "))].join(" "), w)),
  lang: (p: Person, v) => (p.languages || []).some(l => has(l.name, v)),
  school: (p: Person, v) => (p.education || []).some(x => has(x.school, v)),
  degree: (p: Person, v) => (p.education || []).some(x => has(x.degree, v)),
  field: (p: Person, v) => (p.education || []).some(x => has(x.field, v))
};
const RANGE: { [id: string]: (p: Person) => number | null } = {
  years: (p: Person) => p.years_total,
  yrsco: (p: Person) => (pos(p)[0]?.from ? 2026 - Number(pos(p)[0].from) : null),
  yrspos: (p: Person) => (pos(p)[0]?.from ? 2026 - Number(pos(p)[0].from) : null),
  grad: (p: Person) => Math.max(0, ...(p.education || []).map(x => Number(x.to) || 0)) || null
};
export const readable = (c: SearchCrit) => !!(TEST[c.id] || RANGE[c.id]);
export function matchApp(K: App, X: Needs, crit: SearchCrit[]) {
  const use = crit.filter(readable);
  return K.P.filter(p =>
    use.every(c => {
      if (RANGE[c.id]) return !c.inc.length || rng(c, RANGE[c.id](p));
      const t = (v: string) => TEST[c.id](p, v, K);
      return (!c.inc.length || c.inc.some(t)) && !c.exc.some(t);
    })
  ).sort((a, b) => (X.scoreOf(b) || 0) - (X.scoreOf(a) || 0));
}
/* A real run over the people already in Moonshine: the chosen fields filter K.P. The result, the new people and the run are kept in the search. */
export function runApp(K: App, S: SearchRec) {
  const X = data(K),
    prev = new Set(S.people.map(p => p.id)),
    hits = matchApp(K, X, S.crit),
    nw = new Set(hits.filter(p => !prev.has(p.id)).map(p => p.id));
  Object.assign(S, {
    people: hits,
    found: hits.length,
    fresh: nw.size,
    last: clock(),
    pool: K.P.length,
    state: S.f.rep === "once" ? "Done" : "Scheduled",
    ids: hits.map(p => p.id),
    newIds: [...nw]
  });
  S.isNew = (p: Person) => nw.has(p.id);
  S.foundAt = () => timeWords(S.last);
  S.runs = [...RUNS(S.runs), [S.last, nw.size, hits.length]].slice(-12);
  put(K, S, ["found", "fresh", "last", "runs", "ids", "newIds", "state"]);
  K.toast(
    `${O01SNAME ? O01SNAME(S) : S.name}: ${hits.length} of ${K.P.length} people in ${APPBRAND.name} match, ${nw.size} new`
  );
}
