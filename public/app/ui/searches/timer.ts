import type { App } from "../../../../src/screen-types.ts";
import { closed } from "../search-asked.ts";
import { R, again, clock, shown, still } from "./base.ts";
import { put } from "./keep.ts";
import { model } from "./model.ts";
import { inNeed } from "./need-add.ts";

let TIMER: ReturnType<typeof setInterval> | null = null;
/** the read-out of a run goes on */
export const timing = () => !!TIMER;
const READ_MS = 650;
export function stopTimer() {
  if (TIMER) {
    clearInterval(TIMER);
    TIMER = null;
  }
}
export function startRun(K: App, i: number, read?: number) {
  const M = model(K),
    S = M.L[i];
  stopTimer();
  if (closed(S)) {
    /* askPDL asks for a run that was started here only */
    R.run = null;
    return;
  }
  R.run = { s: i, read: read || 0, tot: S.k === "e" ? 7 : Math.max(1, S.people.length) };
  if (S.k === "e") {
    S.people = M.top.slice(0, R.run.tot);
    S.found = R.run.tot;
    S.state = "Scheduled";
    S.isNew = () => true;
    S.pool = 26;
    S.last = clock();
    S.draft = false;
    S.crit = S.crit
      .map(g => (g.id === "loc" && R.loosen.has(0) ? { ...g, inc: ["Ghent and 80 km around"] } : g))
      .filter(g => !(g.id === "skills" && R.loosen.has(1)));
  }
  if (still()) return;
  /* the read-out's start is kept with the search: a page opened again while it goes on takes it up at its place (readOn) */
  S.readAt = Date.now() - (read || 0) * READ_MS;
  put(K, S, ["readAt"]);
  TIMER = setInterval(() => {
    if (!R.run || (K.state() === "loaded" && R.sel == null)) {
      stopTimer();
      return;
    }
    if (R.run.wait && R.run.read >= R.run.tot - 1)
      return; /* waiting for People Data Labs: the last line stays a skeleton */
    R.run.read++;
    if (R.run.read >= R.run.tot) {
      stopTimer();
      const T = M.L[R.run.s],
        nT = T.people.length;
      R.run = null;
      T.last = clock();
      T.found = nT;
      T.readAt = 0;
      put(K, T, ["last", "found", "readAt"]);
      const nIn = T.people.filter(p => inNeed(K, p)).length;
      T.fresh = nT - nIn;
      put(K, T, ["fresh"]);
      K.toast(`Run done: ${nT} ${nT === 1 ? "person" : "people"} read, ${nT - nIn} new, ${nIn} already in the need`);
    }
    if (shown()) again(K);
  }, READ_MS);
}
/* a read-out that was going when the page was opened again: it goes on from the row it had reached, then ends by itself */
export function readOn(K: App, i: number) {
  const S = model(K).L[i];
  if (!S?.readAt || S.o01skGo || R.run?.s === i || !S.people.length) return;
  const n = Math.floor((Date.now() - S.readAt) / READ_MS);
  if (n < S.people.length) startRun(K, i, Math.max(0, n));
  else {
    S.readAt = 0;
    put(K, S, ["readAt"]);
  }
}
