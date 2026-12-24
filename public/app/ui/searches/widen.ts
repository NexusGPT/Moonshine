import type { App, Person, RunAnswer, SearchRec, ServicePerson } from "../../../../src/screen-types.ts";
import { pdlBody } from "./body.ts";
import { APPSERVICE } from "../words.ts";
import { PDL, R, again, shown, str, svcId, noPDL, clock, low } from "./base.ts";
import { decideAll, put, savePdl } from "./keep.ts";
import { cap, keepPriv, liKey, pdlPerson, rnHead, shortName } from "./person.ts";
import { PDL_MS } from "./run.ts";
import { RNFULL, rnOf } from "./why.ts";

/*
 One click runs ONE request (people-search with widen and exclude, size 5); nothing runs without a click. The answer joins the one list
 of the search, without doubles (same service id, or same profile link). S.wd = { acts, runs: [{ kind, value, label, found, fresh, at }],
 by: { <person id>: [labels] } } is kept in the search's own document and, small, in its item of the shared document. */
export const WK: { [kind: string]: string[] } = {
  company: ["building-2", "Company", "Companies"],
  school: ["graduation-cap", "School", "Schools"],
  industry: ["factory", "Industry", "Industries"],
  place: ["map-pin", "Place", "Places"],
  title: ["briefcase", "Job title", "Job titles"],
  similar: ["users-round", "Similar", "Similar"]
};
/* Guard: until the server knows widen, a click would repeat the first paid search. Every widen control renders only when the
 last people-search answer of the search said widenSupported: true (S.wdOK, kept with the search). */
export const isWd = (S: SearchRec) => !!(S?.wdOK === true && S.pdl && (S.people || []).some(p => p?.pdl));
export const wdOf = (S: SearchRec) => {
  if (!S.wd || typeof S.wd !== "object") S.wd = { runs: [], by: {} };
  const W = S.wd;
  W.runs = Array.isArray(W.runs) ? W.runs : [];
  W.by = W.by && typeof W.by === "object" ? W.by : {};
  return W;
};
export const FIRSTL = "First search";
export const labelsOf = (S: SearchRec, p: Person) =>
  S.wd?.by && Array.isArray(S.wd.by[p.id]) && S.wd.by[p.id].length ? S.wd.by[p.id] : [FIRSTL];
export const wkey = (k: string | undefined, v: unknown) => k + "|" + low(v);
/* the actions: companies and schools from the people of the first search; industries, places and titles from the criteria and those people */
export function actsOf(S: SearchRec) {
  const W = wdOf(S);
  if (Array.isArray(W.acts) && W.acts.length)
    return rnOf(S) ? W.acts.filter(a => a.kind === "place" || a.kind === "title") : W.acts;
  const ppl = (S.people || []).filter(p => p?.pdl && labelsOf(S, p)[0] === FIRSTL),
    cv = (id: string) => (S.crit.find(c => c.id === id)?.inc || []).map(str);
  const out: { kind: string; value: string }[] = [];
  const seen = new Set(),
    add = (kind: string, raw: unknown, max: number) => {
      const v = cap(raw);
      if (!v || out.filter(a => a.kind === kind).length >= max || seen.has(wkey(kind, v))) return;
      seen.add(wkey(kind, v));
      out.push({ kind, value: v });
    };
  const all = (kind: string, max: number, vs: unknown[]) => {
    for (const v of vs) add(kind, v, max);
  };
  const now = ppl.map(p => p.positions?.[0]);
  all(
    "company",
    4,
    now.map(x => x?.company)
  );
  all(
    "school",
    3,
    ppl.flatMap(p => (p.education || []).map(e => e?.school))
  );
  all("industry", 2, [...cv("ind"), ...ppl.map(p => p.wdp?.industry)]);
  all("place", 3, [...cv("loc"), ...ppl.map(p => p.place?.locality || "")]);
  all("title", 3, [...cv("titles"), ...now.map(x => x?.title)]);
  if (ppl.length && !ppl.some(p => p.lite)) W.acts = out; /* kept once the full people were read */
  return rnOf(S)
    ? out.filter(a => a.kind === "place" || a.kind === "title")
    : out; /* renidly widens by place or title only (the server answers 422 to the others) */
}
export const profileOf = (p: Person) => {
  const p0 = (p.positions || [])[0] || {};
  const pl: Partial<NonNullable<Person["place"]>> = p.place || {};
  const w: Partial<NonNullable<Person["wdp"]>> = p.wdp || {};
  return {
    title: str(p0.title) || null,
    level: str(w.seniority) || null,
    industry: str(w.industry) || null,
    country: str(pl.country) || null,
    region: str(pl.region) || null,
    place: str(pl.locality) || null,
    skills: (p.skills || []).map(str).filter(Boolean).slice(0, 5)
  };
};
export function widen(K: App, S: SearchRec, kind: string, value: string, p: Person | null) {
  const key = wkey(kind, value);
  if (R.wdRun.has(key) || !isWd(S)) return;
  if (noPDL() && !window.__appPdlFake) {
    K.toast(`Widen asks ${rnOf(S) ? RNFULL : APPSERVICE.search}. This page is opened without it, so nothing was asked`);
    return;
  }
  const pr = p ? profileOf(p) : null,
    body = {
      ...pdlBody(S),
      widen: {
        kind,
        value,
        ...(pr
          ? {
              profile: {
                title: pr.title,
                level: pr.level,
                industry: pr.industry,
                country: pr.country,
                region: pr.region,
                skills: pr.skills
              }
            }
          : {})
      },
      exclude: S.people
        .filter(q => q?.pdl)
        .map(svcId)
        .filter(Boolean)
    };
  if (kind === "similar") R.wdSim[key] = value;
  R.wdRun.add(key);
  again(K);
  /* a widen or a find-similar takes every match too, through the run route, page by page; the people join once
   the run is done (or stopped by a failing page: what arrived is kept) */
  const got: ServicePerson[] = [];
  const end = (j: RunAnswer | null) => {
    R.wdRun.delete(key);
    if (!j && !got.length)
      K.toast(
        `${kind === "similar" ? "Find similar" : WK[kind][1] + " " + value}: ${rnOf(S) ? RNFULL : APPSERVICE.search} did not answer`
      );
    else
      addWiden(
        K,
        S,
        kind,
        value,
        {
          people: got,
          total: j?.progress ? j.progress.total : got.length,
          widenSupported: true,
          widen: { kind, value }
        },
        p
      );
    if (shown()) again(K);
  };
  const step = (runId: string | null | undefined) => {
    const ac = new AbortController(),
      to = setTimeout(() => ac.abort(), PDL_MS);
    fetch("/api/v3/people-search/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(runId ? { runId } : { criteria: body.criteria, widen: body.widen, exclude: body.exclude }),
      signal: ac.signal
    })
      .then(r => (r.status === 200 ? r.json() : null))
      .catch(() => null)
      .then((j: RunAnswer | null) => {
        clearTimeout(to);
        if (!j || !Array.isArray(j.people)) return end(null);
        got.push(...j.people);
        if (j.progress && !j.progress.done && j.status === "running") return step(j.runId);
        end(j);
      });
  };
  step(null);
}
function addWiden(
  K: App,
  S: SearchRec,
  kind: string,
  value: string,
  j: {
    people: ServicePerson[];
    total?: number | null;
    widenSupported?: boolean;
    widen?: { kind: string; value: string };
  },
  src?: Person | null
) {
  const W = wdOf(S),
    label = kind === "similar" ? "Similar to " + shortName(src || { name: value }) : value,
    ps = j.people.filter(x => x && typeof x === "object");
  const add: Person[] = [];
  const same = (a: Partial<Person>, q: Person) =>
    (svcId(a) && svcId(a) === svcId(q)) || (liKey(a) && liKey(a) === liKey(q));
  ps.forEach((x, k) => {
    const p = rnHead(x, pdlPerson(x, "w" + W.runs.length + "-" + k)),
      dup = S.people.find(q => q && same(q, p)) || add.find(q => same(q, p));
    if (dup) {
      const l = labelsOf(S, dup).slice();
      W.by[dup.id] = l;
      if (!l.includes(label)) l.push(label);
      return;
    }
    keepPriv(x, p);
    p.rawKey = S.pdlRawKey || null;
    W.by[p.id] = [label];
    add.push(p);
  });
  decideAll(K, add);
  PDL.push(...add);
  S.people = [...S.people, ...add];
  S.found = S.people.length;
  W.runs.push({ kind, value, label, found: ps.length, fresh: add.length, at: clock() });
  S.wdOK = j.widenSupported === true;
  savePdl(K, S);
  put(K, S, ["wd", "found", "wdOK"]);
}
export const wdTot = (S: SearchRec) => {
  const W = wdOf(S),
    runs = W.runs,
    n1 = S.people.filter(p => p?.pdl && labelsOf(S, p)[0] === FIRSTL).length,
    fetched = n1 + runs.reduce((a, r) => a + (+r.found || 0), 0);
  return { n: 1 + runs.length, fetched, twice: Math.max(0, fetched - S.people.filter(p => p?.pdl).length) };
};
