/* What happens as the page is drawn: a new state of the screen starts it afresh (enter, during the drawing), and once it stands the
   page takes up what waits: a run to start or to read back, full records, readings on the criteria (settle, before it is painted). */
import type { App, Needs, SearchRec } from "../../../../src/screen-types.ts";
import { MY, R, ST, again, data, okOf, personOf, pid } from "./base.ts";
import { askCost } from "./cost.ts";
import { runCrm } from "./crm.ts";
import { runApp } from "./in-app.ts";
import { model } from "./model.ts";
import { peopleTable, fresh, isRunning } from "./people-table.ts";
import { loadFull, rdAuto } from "./reads.ts";
import { askPDL } from "./run.ts";
import { loadRun } from "./run-more.ts";
import { draftOf } from "./schedule.ts";
import { readOn, startRun, stopTimer } from "./timer.ts";

/** every way the page can be left open, shut */
const SHUT = {
  sel: null,
  person: null,
  sched: null,
  draft: null,
  chg: 0,
  run: null,
  clOpen: false,
  critPan: false,
  askAdd: null,
  askSel: false,
  full: false,
  conf: false,
  fd: null,
  ren: false
};
/** the list of searches again */
export function toList() {
  stopTimer();
  Object.assign(R, SHUT);
  fresh();
}
/** search `i` of the list opens */
export function openAt(i: number) {
  Object.assign(R, SHUT, { sel: i });
  fresh();
}
export const openOne = (K: App): SearchRec | null => (R.sel == null ? null : (model(K).L[R.sel] ?? null));
/** a search whose criteria are not confirmed shows them first */
export const isConfirm = (K: App, S: SearchRec) => !!R.conf || !okOf(K, S);
/** the search belongs to the open need; one with no need belongs to the first */
export const ofNeed = (X: Needs, S: SearchRec) => {
  if (!X.open || S.at == null) return true;
  const { need } = X.searches[S.at] || {};
  return need == null ? X.openPlace() === 0 : need === X.openPlace();
};
/** a run of this search is on its way: a second one never starts */
export const isGoing = (S: SearchRec, i: number) => !!S.o01skGo || R.run?.s === i;

export function enter(K: App, st: string) {
  const X = data(K),
    M = model(K);
  if (!R.init) {
    R.init = true;
    for (const id of MY().added || []) {
      const i = K.P.findIndex(p => p.id === id);
      if (i > -1) R.added.add(i);
    }
  }
  if (st !== R.last) {
    R.last = st;
    toList();
    const at = new URLSearchParams(location.search).get("s"),
      named = at != null && /^\d+$/.test(at) ? M.L.findIndex(S => S.at === Number(at) && !S.archived) : -1,
      /* a link can name its state itself while the screen stands in its first one ("Back to the search") */
      asked = K.arg?.("state") || "";
    if (st === "schedule" && M.L[0]) {
      R.sched = 0;
      R.draft = draftOf({ ...M.L[0].f, n: 2, days: [0, 3], dom: 1 });
    }
    if (["one", "chat", "person", "running"].includes(st)) R.sel = 0;
    if (st === "chat") R.chg = 1;
    if (st === "person" && M.top[1]) R.person = pid(K, M.top[1]);
    if (st === "running" && M.L[0] && okOf(K, M.L[0])) startRun(K, 0, 6);
    if (st === "empty") {
      R.sel = 2;
      R.loosen = new Set([0, 1]);
    }
    if (st === "confirm") {
      const mine = M.L.filter(S => S.at != null && !S.archived && ofNeed(X, S)),
        S = mine.filter(x => !okOf(K, x)).pop() || mine.pop() || M.L[0];
      R.sel = M.L.indexOf(S);
      R.conf = true;
    }
    if (named > -1 && ["one", "chat", "person", "confirm"].includes(st)) R.sel = named;
    else if (named > -1 && st === "loaded" && /^(one|confirm)$/.test(asked)) {
      R.sel = named;
      R.conf = asked === "confirm";
    }
    if (R.goAt != null && st === "one") {
      const j = M.L.findIndex(S => S.at === R.goAt && !S.archived);
      R.goAt = null;
      if (j > -1) R.go = j;
    }
    if (R.go != null) Object.assign(R, { sel: R.go, conf: false });
  }
  /* no search to open on the first day of a real store */
  if (R.sel != null && !M.L[R.sel]) toList();
  if (R.sched != null && !M.L[R.sched]) R.sched = null;
}

/** the search that waits to run (New search, Confirm and search) starts here, once */
function start(K: App, S: SearchRec, i: number) {
  if (S.src === "Moonshine") runApp(K, S);
  else if (model(K).real && S.src === "CRM") runCrm(K, S);
  else if (!isGoing(S, i)) {
    startRun(K, i, 0);
    askPDL(K, i);
  }
}
/** the people of a run made before: read back from the server (one that still runs goes on, whoever is listed already), or asked for again under the same key when no answer came */
function takeUp(K: App, S: SearchRec, i: number) {
  /* no answer came on this page: asked again when it is pressed or opened again, never by a drawing */
  if (S.runLost) return;
  const idle = !isGoing(S, i);
  if (S.run?.id && (!S.people.length || S.listCut || (S.run.status === "running" && !S.runLoad)) && idle) loadRun(K, i);
  else if (S.runKey && S.pdlMiss?.t !== "run" && !S.run?.id && !S.people.length && idle && okOf(K, S)) {
    startRun(K, i, 0);
    askPDL(K, i, false, S.runKey);
  } else if (S.readAt) readOn(K, i);
}
/** the AI reads the people in view on the confirmed criteria */
function judge(K: App, S: SearchRec) {
  const X = data(K);
  if (!ST() || ST().off || !X.judge || !X.critOK() || R.run) return;
  const open = personOf(K),
    ps = [...new Set([...peopleTable(K, S).look().rows, ...(open ? [open] : [])])].filter(p => !p.lite);
  if (ps.length) X.judge(ps, X.open);
}
/** the address names the search and its state, so a reload shows the same people and runs nothing; what it carried else stays */
function address(K: App, S: SearchRec | null) {
  const q = new URLSearchParams(location.search),
    keep = ["chrome", "nostore", "nopdl", "store", "from"]
      .filter(k => q.has(k))
      .map(k => `&${k}=${encodeURIComponent(q.get(k) ?? "")}`)
      .join(""),
    want =
      S?.at != null
        ? `?view=o01-searches&state=${isConfirm(K, S) ? "confirm" : "one"}&s=${S.at}${keep}`
        : R.sel == null && q.has("s")
          ? `?view=o01-searches&state=${K.state() === "confirm" ? "loaded" : K.state()}${keep}`
          : null;
  if (want && want !== location.search) history.replaceState(null, "", location.pathname + want);
}

/** after each drawing, before it is painted; `hosted`: inside a need, whose address stays its own */
export function settle(K: App, hosted: boolean) {
  const i = R.sel,
    S = openOne(K),
    was = R.run;
  if (S && i != null) {
    if (R.go != null) {
      R.go = null;
      start(K, S, i);
      queueMicrotask(() => again(K));
    } else takeUp(K, S, i);
    if (isConfirm(K, S)) askCost(K, S);
    else {
      rdAuto(K, S, isRunning());
      const p = personOf(K);
      if (p) {
        /* another person than the last one drawn: a record that could not be read is asked for once more */
        if (R.pvLast !== p.id) {
          R.pvLast = p.id;
          R.pvSeq = (R.pvSeq || 0) + 1;
          if (S.fullState === "fail") S.fullState = null;
        }
        if (p.vendor === "renidly" && !p.runId && S.runId) p.runId = S.runId;
        if (p.lite) loadFull(K, S, p);
      } else R.pvLast = null;
      judge(K, S);
    }
  }
  if (!hosted) address(K, S);
  if (R.run !== was) queueMicrotask(() => again(K));
}
