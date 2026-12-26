import type { App, RunAnswer, SearchRec, ServicePerson } from "../../../../src/screen-types.ts";
import { timeWords } from "../need-dates.ts";
import { closed } from "../search-asked.ts";
import { tellStop } from "../screen-search-read.ts";
import { PDL, R, again, clock, noPDL, shown, str, svcId } from "./base.ts";
import { decideAll, put } from "./keep.ts";
import { model } from "./model.ts";
import { runToNeed } from "./need-add.ts";
import { keepPriv, pdlPerson, rnHead } from "./person.ts";
import { RUN_FOLLOW_MS, RUN_POLL_MS, endState, waitOf } from "./run.ts";
import { simRead } from "./similar-run.ts";
import { stopTimer } from "./timer.ts";
import { rnRun, saidOf, zeroOf } from "./why.ts";

/** the body of an answer; undefined when the server may answer later, null when it refuses */
const bodyOf = async (r: Response): Promise<RunAnswer | null | undefined> =>
  r.ok ? await r.json() : r.status === 409 || r.status >= 500 ? undefined : null;
const later = (f: () => void, ms: number) =>
  setTimeout(() => {
    if (R.runGo !== false) f();
  }, ms);
/* go on with a run kept on the server (after a reload): the same loop as a first run, from its id. A connection lost, or a run another
 request reads, is read again from the people this page has, until RUN_FOLLOW_MS after its last news (since) */
function askMore(K: App, i: number, runId: string | undefined, since = Date.now()) {
  const M = model(K),
    S = M.L[i];
  if (!S || closed(S)) return;
  const again3s = () => {
    if (Date.now() - since < RUN_FOLLOW_MS)
      later(() => readOn(K, i, runId, Number(S.runP?.taken) || 0, since), RUN_POLL_MS);
  };
  fetch("/api/v3/people-search/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ runId })
  })
    .then(bodyOf)
    .then(j => {
      if (j === null) return;
      if (!j || (j.status === "running" && !j.waiting && j.at === S.runAt)) return again3s();
      const have = Number(S.runP?.taken) || 0;
      if ((j.from ?? 0) > have) return readOn(K, i, runId, have); /* a page this one never got */
      S.runAt = j.at;
      S.runP = { ...j.progress, status: j.status, ...rnRun(j) };
      addRunPeople(K, i, j.people || [], false, j.runId || runId);
      if (j.status !== "running" || j.progress?.done) endState(S, j.status === "running" ? "done" : j.status);
      put(K, S, ["run", "state", "found", "last"]);
      if (shown()) again(K);
      if (j.progress && !j.progress.done && j.status === "running" && R.runGo !== false)
        return j.waiting ? later(() => askMore(K, i, runId), waitOf(j)) : askMore(K, i, runId);
    })
    .catch(again3s);
}
/** the people of a kept run from a place on, 1,000 at a time, then askMore while it runs */
function readOn(K: App, i: number, runId: string | undefined, from: number, since = Date.now(), first = false) {
  const M = model(K),
    S = M.L[i];
  if (!S || !runId) return;
  const again3s = () => {
    if (Date.now() - since < RUN_FOLLOW_MS) later(() => readOn(K, i, runId, from, since, first), RUN_POLL_MS);
  };
  fetch(`/api/v3/people-search/run/${encodeURIComponent(runId)}?from=${from}&count=1000`)
    .then(bodyOf)
    .then(j => {
      if (j === null) return;
      if (!j || !Array.isArray(j.people)) return again3s();
      const news = j.at === S.runAt ? since : Date.now();
      S.runId = j.runId;
      S.runAt = j.at;
      S.runP = { ...j.progress, status: j.status, ...rnRun(j) };
      if (j.line) S.runLine = j.line;
      addRunPeople(
        K,
        i,
        j.people,
        from === 0 && !S.people.length,
        j.runId
      ); /* the saved lines stay; the run's people not listed join them */
      if (shown()) again(K);
      const next = from + j.people.length;
      if (j.people.length && next < (j.progress?.taken || 0)) return readOn(K, i, runId, next, news, first);
      if (j.status !== "running") {
        const z = zeroOf(S.runP);
        if (z && (!S.pdlMiss || S.pdlMiss.t === "none" || S.pdlMiss.t === "zero")) {
          S.pdlMiss = z;
          if (shown()) again(K);
        }
        if (!first || S.state === "Running") {
          endState(S, j.status);
          put(K, S, ["run", "state", "found", "last"]);
          if (shown()) again(K);
        }
      }
      if (first) earlier(K, i, j.runId, !(Number(j.progress?.taken) > 0));
      /* a run asked by this page itself (o01skGo) goes on there; the read-out of the rows (R.run) asks for nothing */
      if (j.status === "running" && R.runGo !== false && !S.o01skGo) askMore(K, i, j.runId, news);
    })
    .catch(again3s);
}
/* Stop: the run's next ask is never made (its retry dropped, its answers no longer read, its press's key let go: no draw or reload asks
 it again), the server is told, the people that arrived stay */
export function runStop(K: App, S: SearchRec) {
  R.runGo = false;
  S.o01skStop = true;
  if (S.o01skCancel) S.o01skCancel();
  tellStop(S.runId, S.runKey);
  S.runKey = "";
  S.o01skGo = false;
  S.runP = { ...(S.runP || {}), status: "stopped", done: true };
  if (S.run) {
    S.run.status = "stopped";
    S.run.running = false;
  }
  endState(S, "stopped");
  S.readAt = 0;
  put(K, S, ["run", "readAt", "state", "runKey"]);
  stopTimer();
  if (R.run && R.run.s === R.sel) R.run = null;
}
/* one page of a run joins the list of search i (the first page replaces the empty list); none twice; the run is marked running */
export function addRunPeople(K: App, i: number, ps: ServicePerson[], first: boolean, rid: string | undefined) {
  const M = model(K),
    S = M.L[i];
  if (!S) return;
  const have = new Set(first ? [] : S.people.map(svcId)),
    add = ps
      .filter(x => x && typeof x === "object" && !have.has(str(x.id)))
      .map((x, k) => rnHead(x, keepPriv(x, pdlPerson(x, PDL.length + k))));
  if (typeof rid === "string" && rid)
    add.forEach(p => {
      if (p && p.vendor === "renidly" && !p.runId) p.runId = rid;
    });
  decideAll(K, add);
  PDL.push(...add);
  S.people = first ? add : [...S.people, ...add];
  S.found = S.people.length;
  S.fresh = 0;
  const rp = S.runP;
  if (!rp) throw new Error("The run has no progress yet");
  S.pool = rp.total || S.found;
  S.pdl = { n: S.found, total: rp.total || S.found };
  S.run = {
    id: S.runId,
    status: rp.status,
    taken: rp.taken,
    total: rp.total,
    found: rp.found,
    max: rp.max,
    running: rp.status === "running",
    line: S.runLine || "",
    ...(rp.src
      ? { src: rp.src, filtered: Number(rp.filtered) || 0, ns: rp.ns || [], lb: rp.lb || [], ...saidOf(rp) }
      : {}),
    ...(S.runPrev?.length ? { prev: S.runPrev.slice() } : {})
  };
  S.isNew = () => false;
  S.foundAt = () => timeWords(S.last);
  S.last = clock();
  if (R.run && R.run.s === i) R.run.tot = Math.max(1, S.people.length);
  runToNeed(K, i, ps);
}
/* a search whose run is kept on the server (it.run) reads its people back after a reload, 1,000 at a time (GET run/:id?from=N
 &count=1000), and a run still marked running goes on while the page is open. Only on a page with the paid search, or with the check hook. */
export function loadRun(K: App, i: number) {
  const M = model(K),
    S = M.L[i];
  if (!S?.run?.id || S.runLoad || (noPDL() && !window.__appPdlAsk)) return;
  S.runLoad = true;
  if (S.run.kind === "similar") {
    S.o01skGo = S.run.status === "running";
    return simRead(K, i, S.run.id, 0);
  } /* the same run, by its id; never a second */
  readOn(K, i, S.run.id, 0, Date.now(), true);
}
/* Their ids: the ones this page kept (run.prev) and, when the latest run kept nobody, the ones the server finds
 for it (GET people-search/runs/:id: the same caller, criteria and widen, started before it; a search saved before this change has no run.prev). Each
 earlier run is read back by GET run/:id (stored documents, no vendor call); a person already listed is not added twice. */
export function earlier(K: App, i: number, runId: string | null | undefined, ask: boolean) {
  /* ask: the server is asked only when the latest run kept nobody (the case of K10); otherwise run.prev alone */
  const M = model(K),
    S = M.L[i];
  if (!S || !runId) return;
  const read = (ids: string[]) => {
    const newest = [...new Set(ids)].filter(x => typeof x === "string" && x && x !== runId).slice(-20);
    for (const x of newest)
      fetch(`/api/v3/people-search/run/${encodeURIComponent(x)}?from=0&count=1000`)
        .then(r => (r.ok ? r.json() : null))
        .then(q => {
          if (!q || !Array.isArray(q.people) || !q.people.length) return;
          addRunPeople(K, i, q.people, false, q.runId || x);
          if (shown()) again(K);
        })
        .catch(() => {});
  };
  const mine = (S.runPrev || []).slice();
  if (!ask) return read(mine);
  fetch(`/api/v3/people-search/runs/${encodeURIComponent(runId)}`)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((e: { runs?: unknown[] } | null) => {
      const found = e && Array.isArray(e.runs) ? e.runs.filter((x): x is string => typeof x === "string") : [];
      if (found.length) {
        const old = found.slice().reverse();
        S.runPrev = [...(S.runPrev || []).filter(x => !old.includes(x)), ...old].slice(-20);
        if (S.run) {
          S.run.prev = S.runPrev.slice();
          put(K, S, ["run"]);
        }
      }
      read(S.runPrev?.length ? S.runPrev : [...mine, ...found.slice().reverse()]);
    });
}
