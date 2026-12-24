import type { SimWindow } from "./types.ts";
import type { App, Person, RunAnswer, SearchRec } from "../../../../src/screen-types.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { pressKey, tellStop } from "../screen-search-read.ts";
import { APPSERVICE } from "../words.ts";
import { R, again, data, itemOf, shown, str, svcId } from "./base.ts";
import { put } from "./keep.ts";
import { model } from "./model.ts";
import { needOfS } from "./need-add.ts";
import { addRunPeople } from "./run-more.ts";
import { endState } from "./run.ts";
import { stopTimer } from "./timer.ts";

/* The run is kept on the search (run.kind "similar"): a page opened again reads the same run.
 available false: the route's own reason in the usual error line, and nothing else runs. */
export const simOf = (K: App, S: SearchRec) => {
  const it = itemOf(K, S);
  return it?.sim && Array.isArray(it.sim.seeds) ? it.sim : null;
};
const SIM_MAX = 500,
  SIM_POLL = 1500,
  SIM_COUNTRIES = new Set([
    "belgium",
    "france",
    "netherlands",
    "luxembourg",
    "germany",
    "united kingdom",
    "spain",
    "italy",
    "switzerland",
    "ireland",
    "portugal",
    "poland"
  ]);
const simHandle = (u: unknown) => (String(u || "").match(/linkedin\.com\/in\/([^/?#\s]+)/i) || [])[1] || null;
/* the seeds the route takes: a person as { id } (with the person's own profile address when there is one), as the window sends them
 (screen.ts spOut); a pasted address as { address }; a resume cannot start it. The id is the people search's own (svcId: the page's
 "pdl-" mark taken off), as a person read asks it: each connector knows only its own ids */
export const simSeeds = (K: App, sim: SimWindow) =>
  sim.seeds
    .map(z =>
      z && z.t === "li" && simHandle(z.url)
        ? { address: z.url }
        : z && z.t === "p"
          ? (p =>
              p && p.id != null ? { id: svcId(p), ...(simHandle(p.linkedin) ? { address: p.linkedin } : {}) } : null)(
              K.P.find(p => p && p.id === z.id)
            )
          : null
    )
    .filter(z => !!z)
    .slice(0, 5);
/* the people the need already holds, by the people search's own ids: its own list, every search under it and this one. The run leaves
 them out, so it pays for none of them again. The route takes SIM_HELD ids; the service takes 1,000, and the connector sends the end
 of the run's list, so the most recently found go last: they are the ones the service leaves out, and the run's own check of who it
 has seen drops any older one that comes back */
const SIM_HELD = 10000;
export const simExclude = (S: SearchRec, others: { people?: Partial<Person>[] }[] | undefined, kept: Person[]) => {
  const at = (p: Partial<Person>) => Date.parse(p.foundAt || "") || 0;
  const row: (p: Partial<Person>, j: number) => [number, number, string] = (p, j) => [at(p), j, svcId(p)];
  const ps = [kept, ...(others || []).map(T => T?.people), S?.people]
    .flatMap(l => (Array.isArray(l) ? l : []))
    .filter(p => p?.pdl);
  const ids = ps
    .map(row)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(x => x[2])
    .filter(Boolean);
  return [...new Set(ids)].slice(-SIM_HELD);
};
/* the searches of S's need besides S, each with every line it stored (the page shows its first 60), and the need's own list (the found
 people it shows) */
export const simHeld = (K: App, S: SearchRec) => {
  const X = data(K),
    n = needOfS(K, S),
    L = n ? model(K).L.filter(T => T && T !== S && needOfS(K, T) === n) : [];
  const lines = (T: SearchRec) => {
    const it = T && T.at != null ? X.searches[T.at] : null;
    return { people: it && Array.isArray(it.pdlPeople) ? it.pdlPeople : [] };
  };
  return simExclude(S, [...L.flatMap(T => [lines(T), T]), lines(S)], n && O01NEEDPPL ? O01NEEDPPL.of(n).all : []);
};
/* Location and Languages are the route's filter (a country by name, else a town); the four other parts are not taken by the route */
export const simFilter = (sim: SimWindow) => {
  const P = sim.parts || {},
    on = (k: string) => (P[k] && !P[k].off ? (P[k].inc || []).map(str).filter(Boolean) : []),
    loc = on("loc"),
    f: { countries?: string[]; towns?: string[]; languages?: string[] } = {};
  const c = loc.filter(v => SIM_COUNTRIES.has(v.toLowerCase())).map(v => v.toLowerCase()),
    t = loc
      .filter(v => !SIM_COUNTRIES.has(v.toLowerCase()))
      .map(v => v.split(",")[0].trim())
      .filter(Boolean);
  if (c.length) f.countries = c;
  if (t.length) f.towns = t;
  if (on("lang").length) f.languages = on("lang");
  return Object.keys(f).length ? f : null;
};
const simNeed = (K: App, S: SearchRec) => {
  const it = itemOf(K, S),
    n = needOfS(K, S),
    id = n?.id;
  return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(id)
    ? id
    : "need-" + (it && it.need != null ? it.need : "none");
};
function simEnd(K: App, i: number, msg: string | null, st?: string) {
  const S = model(K).L[i];
  if (!S) return;
  S.o01skGo = false;
  if (msg) S.pdlMiss = { t: "run", msg };
  else if (S.pdlMiss && S.pdlMiss.t === "run") S.pdlMiss = null;
  if (S.runP) S.runP.done = true;
  endState(S, st || (msg ? "failed" : "done"));
  put(K, S, ["pdlMiss", "state", "runKey"]);
  if (R.run && R.run.s === i) {
    stopTimer();
    R.run = null;
  }
  if (shown()) again(K);
}
export function askSim(K: App, i: number) {
  const S = model(K).L[i],
    sim = simOf(K, S);
  if (!sim) throw new Error("This search has no settings for a similar search");
  const seeds = simSeeds(K, sim);
  if (!seeds.length)
    return simEnd(
      K,
      i,
      `No profile of this search can start the similar search: it needs a ${APPSERVICE.searchName} address`
    );
  S.o01skGo = true;
  S.o01skStop = false;
  S.runP = { taken: 0, total: null, done: false, status: "running", src: "similar" };
  const flt = simFilter(sim);
  const held = simHeld(K, S);
  /* a press with no answer yet keeps its key, as a people search's: one paid run a press */
  S.runKey ||= pressKey();
  put(K, S, ["runKey"]);
  const body = {
    key: S.runKey,
    need: simNeed(K, S),
    seeds,
    depth: Math.max(1, Math.min(10, Number(sim.depth) || 4)),
    max: Math.max(1, Math.min(SIM_MAX, Number(sim.max) || Number(S.max) || 100)),
    ...(flt ? { filter: flt } : {}),
    ...(held.length ? { exclude: held } : {})
  };
  fetch("/api/v3/similar/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  })
    .then(async r => {
      let j: RunAnswer | null = null;
      try {
        j = await r.json();
      } catch {
        j = null;
      }
      return { ok: r.ok, st: r.status, j };
    })
    .then(({ ok, st, j }) => {
      if (S.o01skStop) return tellStop(j?.runId);
      if (j && st < 500 && st !== 409) S.runKey = "";
      if (!ok || !j)
        return simEnd(
          K,
          i,
          `The similar search did not run: ${String((j?.error && typeof j.error === "object" && j.error.message) || `the server answered ${st}`).replace(/[.\s]+$/, "")}`
        );
      if (j.available === false)
        return simEnd(
          K,
          i,
          `The similar search did not run: ${String(j.reason || "it is not available on this server").replace(/[.\s]+$/, "")}`
        ); /* never the people search */
      S.runId = j.runId;
      simRead(K, i, j.runId, 0);
    })
    .catch(() => simEnd(K, i, "The similar search did not run: the server could not be reached"));
}
/* read the run by its id, from place `from`, again while it runs; a run the server no longer knows says so */
export function simRead(K: App, i: number, id: string | undefined, from: number) {
  const S = model(K).L[i];
  if (!S || S.o01skStop) return;
  fetch(`/api/v3/similar/run/${encodeURIComponent(String(id))}?from=${from}&count=1000`)
    .then(r => (r.status === 404 ? { gone: true } : r.ok ? r.json() : null))
    .catch(() => null)
    .then((j: RunAnswer | null) => {
      if (!j) return simEnd(K, i, "The similar search could not be read: the server did not answer");
      if (j.gone)
        return simEnd(K, i, "This similar search is no longer known on the server: Run now to start it again");
      const ps = Array.isArray(j.people) ? j.people : [],
        kept = Number.isFinite(Number(j.progress?.kept)) ? Number(j.progress?.kept) : from + ps.length;
      S.runId = id;
      S.runP = {
        taken: kept,
        total: j.status === "running" ? null : Number.isFinite(Number(j.total)) ? Number(j.total) : kept,
        found: null,
        max: Number(S.max) || null,
        done: j.status !== "running",
        status: j.status,
        src: "similar"
      };
      addRunPeople(K, i, ps, false, id);
      if (S.run) S.run.kind = "similar";
      put(K, S, ["run", "runKey"]);
      if (R.run && R.run.s === i) {
        stopTimer();
        R.run = null;
      }
      if (shown()) again(K);
      if (j.status === "running") return setTimeout(() => simRead(K, i, id, from + ps.length), SIM_POLL);
      if (j.status === "failed")
        return simEnd(
          K,
          i,
          `The similar search stopped: ${String(j.error || "the server gave no reason").replace(/[.\s]+$/, "")}`
        );
      simEnd(K, i, null, j.status);
    });
}
