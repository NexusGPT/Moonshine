/* What the buttons of the page do to a search: open, run, stop, pause, plan, name, copy, archive, and change its fields. */
import type { App, SearchField, SearchRec } from "../../../../src/screen-types.ts";
import { askedOf, closed } from "../search-asked.ts";
import { APPBRAND } from "../words.ts";
import { HELD, MY, R, ST, again, data, itemOf, nameOf, okOf, still } from "./base.ts";
import { runCrm, runWords } from "./crm.ts";
import { runApp } from "./in-app.ts";
import { critFrom, fieldsOf, put } from "./keep.ts";
import { lzGo } from "./loosen.ts";
import { model } from "./model.ts";
import { best, byFree, runBest } from "./own.ts";
import { fresh } from "./people-table.ts";
import { RD, RNF, rdLite, rdNext, rdStart } from "./reads.ts";
import { askPDL } from "./run.ts";
import { runStop } from "./run-more.ts";
import { doneOf, draftOf, nextOf, schedText } from "./schedule.ts";
import { startRun, stopTimer } from "./timer.ts";
import { isGoing, openAt, openOne, toList } from "./visit.ts";

/** a change that is kept at once, not after the pause the store makes between saves */
const flush = () => ST()?.flush?.();

export function openSearch(K: App, i: number, person: number | null = null) {
  openAt(i);
  R.person = person;
  K.redraw();
}
export function backToList(K: App) {
  toList();
  K.redraw();
}

/** Run now: one click, one run. A search whose criteria are not confirmed opens on them first. */
export function runNow(K: App, i: number) {
  const M = model(K),
    S = M.L[i];
  if (!S || isGoing(S, i)) return;
  if (!okOf(K, S) || closed(S)) {
    stopTimer();
    R.run = null;
    return openSearch(K, i);
  }
  if (M.real && S.src === "CRM") {
    if (R.sel !== i) openAt(i);
    Object.assign(R, { conf: false, person: null });
    runCrm(K, S);
    return K.redraw();
  }
  if (S.src === "Moonshine") {
    runApp(K, S);
    return again(K);
  }
  if (R.sel == null && still()) {
    /* a page that shows no motion runs it on its line */
    R.busy.add(i);
    K.toast(`${nameOf(S)}: running now`);
    return again(K);
  }
  if (R.sel == null) openAt(i);
  R.person = null;
  startRun(K, i, 0);
  askPDL(K, i);
  again(K);
}
/** Stop: the people that arrived stay; `clicks` over 1 is the second click of a double click on Run now, which Stop has replaced */
export function stop(K: App, clicks: number) {
  const S = openOne(K);
  if (!S || clicks > 1) return;
  if (S.o01skGo) runStop(K, S);
  if (R.run) {
    stopTimer();
    R.run = null;
    if (S.readAt) {
      S.readAt = 0;
      put(K, S, ["readAt"]);
    }
    K.toast("Run stopped. The people read so far stay");
  }
  again(K);
}
/** a new run with a key of its own: in place of one whose answer never came, or for the people whose profile does not mention a criterion */
export function newRun(K: App, notShown = false) {
  const S = openOne(K);
  if (!S || R.sel == null || S.o01skGo) return;
  Object.assign(S, { runKey: "", pdlMiss: null });
  put(K, S, ["runKey", "pdlMiss"]);
  startRun(K, R.sel, 0);
  askPDL(K, R.sel, false, undefined, notShown);
  again(K);
}
/** the same run reads more of the people it found */
export function readMore(K: App) {
  const S = openOne(K);
  if (!S || R.sel == null || isGoing(S, R.sel)) return;
  R.person = null;
  startRun(K, R.sel, S.people.length);
  askPDL(K, R.sel, true);
  again(K);
}

/** the reading of the full records: stop it, go on with the rest, or ask the failed ones again */
export function readRecords(K: App, S: SearchRec, what: "stop" | "rest" | "failed") {
  const st = RD.get(S);
  if (what === "stop") {
    if (st && !st.end) {
      Object.assign(st, { stop: true, q: [] });
      if (!st.fly) rdNext(K, S, st);
    }
    return again(K);
  }
  const failed = what === "failed" && st ? new Set([...st.fail].map(p => p.id)) : undefined,
    ids = failed ?? S.people.filter(p => rdLite(S, p)).map(p => p.id);
  for (const id of ids) if (RNF.get(id) === "fail") RNF.delete(id);
  RD.delete(S);
  rdStart(K, S, failed);
  again(K);
}

export function pause(K: App, S: SearchRec) {
  S.paused = !S.paused;
  put(K, S, ["paused"]);
  flush();
  K.toast(
    `${nameOf(S)}: ${S.paused ? "paused. It runs again when you resume it" : `resumed, next run ${nextOf(S.f, S.created || 0)}`}`
  );
  again(K);
}
export function openSchedule(K: App, i: number) {
  Object.assign(R, { sched: i, draft: draftOf(model(K).L[i].f) });
  again(K);
}
export function saveSchedule(K: App) {
  const S = model(K).L[R.sched ?? -1];
  if (!S || !R.draft) return;
  S.f = doneOf(R.draft);
  S.sched = schedText(S.f);
  if (S.f.rep !== "once" && S.state === "Done") S.state = "Scheduled";
  put(K, S, ["f", "sched", "state"]);
  flush();
  K.toast(`${nameOf(S)}: ${S.sched.charAt(0).toLowerCase()}${S.sched.slice(1)}`);
  R.sched = null;
  again(K);
}

/** the new name, or null when the old one stays */
export function rename(K: App, S: SearchRec, to: string | null) {
  if (!R.ren) return;
  R.ren = false;
  const name = to?.trim();
  if (name && name !== S.name) {
    Object.assign(S, { name, named: true });
    put(K, S, ["name", "named"]);
    K.toast(`Renamed: ${name}`);
  }
  again(K);
}
export function duplicate(K: App, S: SearchRec) {
  const X = data(K),
    it = itemOf(K, S);
  if (!it) return;
  const copy = {
    ...structuredClone(it),
    name: `${S.name} (copy)`,
    sched: S.sched ?? "",
    f: structuredClone(S.f),
    fields: fieldsOf(X, S.crit),
    found: S.src === "Moonshine" ? 0 : S.found,
    fresh: 0,
    state: "Scheduled",
    last: "Not run yet",
    archived: false,
    ids: undefined,
    newIds: undefined,
    runs: []
  };
  X.searches.push(copy);
  X.save("searches");
  if (HELD.m) HELD.m.n = -1; /* the list is made again */
  openAt(model(K).L.findIndex(x => x.at === X.searches.length - 1));
  K.toast(`Duplicated: ${copy.name}`);
  K.redraw();
}
export function archive(K: App, S: SearchRec) {
  S.archived = true;
  put(K, S, ["archived"]);
  toList();
  K.toast(`${nameOf(S)}: archived. Restore it from the list`);
  K.redraw();
}
export function restoreAll(K: App) {
  const gone = model(K).L.filter(S => S.archived);
  for (const S of gone) {
    S.archived = false;
    put(K, S, ["archived"]);
  }
  K.toast(`${gone.length} search${gone.length > 1 ? "es" : ""} restored`);
  again(K);
}

/** Confirm and search: the criteria are confirmed and the search runs once, when its page is drawn */
export function confirmRun(K: App, S: SearchRec, i: number) {
  const it = itemOf(K, S);
  if (R.go != null) return;
  if (closed(S)) return;
  if (it) data(K).confirmSearch(it);
  Object.assign(R, { conf: false, go: i });
  fresh();
  K.toast(`${nameOf(S)}: criteria confirmed, searching`);
  if (K.state() === "one") again(K);
  else K.setState("one");
}

/** the way a search of the CRM goes by */
export function setMode(K: App, S: SearchRec, mode: "best" | "words") {
  if (mode === "best" && byFree(S)) return;
  S.omode = mode;
  put(K, S, ["omode"]);
  again(K);
}
export function setCv(K: App, S: SearchRec, on: boolean) {
  S.ocv = on;
  put(K, S, ["ocv"]);
  if (S.omatch) runBest(K, S);
  else again(K);
}
export const moreCrm = (K: App, S: SearchRec) =>
  best(K, S) ? runBest(K, S, true) : runWords(K, S, (S.bpage || 1) + 1);
export const againCrm = (K: App, S: SearchRec) => (best(K, S) ? runBest(K, S) : runWords(K, S, R.bRetry || 1));

/** "Loosen n and run" */
export function loosenRun(K: App, S: SearchRec) {
  if (R.sel == null) return;
  if (S.lz) lzGo(K, data(K), R.sel);
  else if (R.loosen.size) {
    startRun(K, R.sel, 0);
    K.toast(`Running with ${R.loosen.size} change${R.loosen.size > 1 ? "s" : ""}`);
  }
  again(K);
}

/** the fields of the search, copied into their window */
export function openFields(K: App, S: SearchRec) {
  const f: NonNullable<typeof R.fd>["f"] = {};
  for (const g of data(K).groups) {
    const c = S.crit.find(x => x.id === g.id);
    f[g.id] = { inc: [...(c?.inc ?? [])], exc: [...(c?.exc ?? [])], range: c?.range ? [...c.range] : null };
  }
  /* the sources it names, not the one it is asked in now */
  R.fd = { src: itemOf(K, S)?.src || S.src, f };
  again(K);
}
/** a click on a value: include it, then leave it out, then neither */
export function turnField(K: App, g: SearchField, v: string) {
  const c = R.fd?.f[g.id];
  if (!c) return;
  if (c.inc.includes(v)) {
    c.inc = c.inc.filter(x => x !== v);
    if (!["range", "options", "toggles"].includes(g.kind ?? "")) c.exc.push(v);
  } else if (c.exc.includes(v)) c.exc = c.exc.filter(x => x !== v);
  else c.inc = g.kind === "range" || g.one ? [v] : [...c.inc, v];
  c.range = g.kind === "range" && c.inc.length ? (c.inc[0].match(/\d+/g) || []).map(Number) : null;
  again(K);
}
export function saveFields(K: App, S: SearchRec) {
  if (!R.fd) return;
  const X = data(K),
    { src } = R.fd;
  S.crit = critFrom(X, R.fd.f, S.crit);
  Object.assign(S, {
    fields: fieldsOf(X, S.crit),
    src,
    ic: src === "CRM" ? "database" : src === "Moonshine" ? "users" : "search",
    cls: src === "CRM" ? "b" : "a"
  });
  put(K, S, ["fields", "src", "ic"]);
  /* one that names both sources is read again: it may be asked of the CRM alone now */
  if (src !== "CRM" && askedOf(src) === "crm" && HELD.m) HELD.m.n = -1;
  R.fd = null;
  K.toast(
    `${nameOf(S)}: ${S.crit.length} search criteria saved${src === "Moonshine" ? `. Run it to read the people in ${APPBRAND.name}` : ""}`
  );
  again(K);
}

/** the score can wait: the line that offers it does not come back for this search */
export const laterKey = (S: SearchRec) => (S.at != null ? `s${S.at}` : S.k);
export function later(K: App, S: SearchRec) {
  const m = MY();
  m.later = { ...m.later, [laterKey(S)]: true };
  ST().save("ui.searches");
  K.toast("The score can wait. Set the criteria from a dashed ring when you want");
  again(K);
}
