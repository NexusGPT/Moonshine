import type { App, RunAnswer, RunToken, SearchMiss, SearchRec } from "../../../../src/screen-types.ts";
import { O01RUNMAX, pressKey, tellStop } from "../screen-search-read.ts";
import { R, again, noPDL, shown, svcId } from "./base.ts";
import { pdlBody } from "./body.ts";
import { put } from "./keep.ts";
import { model } from "./model.ts";
import { RD } from "./reads.ts";
import { addRunPeople } from "./run-more.ts";
import { askSim, simOf } from "./similar-run.ts";
import { stopTimer, timing } from "./timer.ts";
import { rnRun, zeroOf } from "./why.ts";

export const PDL_MS = 25000; /* the server waits up to 25 s for People Data Labs */
/* An ask with no answer (none in PDL_MS, or the connection lost), or a 409 or a 5xx, does not mean the run did not run: the server may
 be reading it and paying for its pages. The same press asks again with its click key (the server answers one run a key), or a run
 whose id is known is read by its id until it is written again (at). One deadline, RUN_FOLLOW_MS from the click and from each valid
 answer: when it runs out the request in flight is cut, no ask is left waiting, and RUN_STILL says so with the key kept, so Run now
 asks with it again; only "Start a new search" (data-run-new) makes a new key. A run whose people search asked to wait is asked again
 at its retryAt (RUN_WAIT_MS when it names none). */
export const RUN_POLL_MS = 3000,
  RUN_FOLLOW_MS = 300000;
const RUN_WAIT_MS = 10000;
export const RUN_STILL =
  "No answer from the server yet: this search may still be running. Open it again later to see its people.";
/* an answer that counts: a list of people, and a run's id and progress when it names progress (a cut or broken body is no answer) */
export const valid = (j: RunAnswer | null | undefined): j is RunAnswer =>
  !!j &&
  typeof j === "object" &&
  Array.isArray(j.people) &&
  (!j.progress ||
    (typeof j.runId === "string" && typeof j.progress === "object" && Number.isFinite(Number(j.progress.taken))));
export const waitOf = (j: RunAnswer | null | undefined) => {
  const t = Date.parse(j?.retryAt || "") - Date.now();
  return Number.isFinite(t) ? Math.min(Math.max(t + 250, 1000), 120000) : RUN_WAIT_MS;
};
/* more: "Read 100 more"
 asks the same run with a higher max, and its people join the list */
export const RUN_MAX = 100;
/* the stored state of a search follows the end of its run. Before, a run wrote its run, people and count but never "state",
 so a search made "Running" (screen-newneed.ts, "Now, once") kept reading "Running" after its run ended. done: "Done" (or "Scheduled" for a
 search that repeats), failed: "Failed", stopped: "Stopped". */
export const endState = (S: SearchRec, st: string | undefined) => {
  if (!S) return;
  S.state =
    st === "failed"
      ? "Failed"
      : st === "stopped"
        ? "Stopped"
        : S.hasF && S.f?.rep && S.f.rep !== "once"
          ? "Scheduled"
          : "Done";
};
export function askPDL(K: App, i: number, more?: boolean, key?: string, notShown?: boolean) {
  const M = model(K),
    S = M.L[i];
  if ((noPDL() && !window.__appPdlAsk) || !R.run || R.run.s !== i)
    return; /* __appPdlAsk: a check that answers the route inside the page */
  if (!more && simOf(K, S)) return askSim(K, i); /* a Find similar search runs the similar search only */
  /* a run that did not run (refused, no answer in time, no credits) or found nobody: its click key is spent, so a draw of the page
   never sends it again by itself (the open of a search asks with a kept key only while no answer came); Run now asks afresh */
  const miss = (m: SearchMiss) => {
    S.pdlMiss = m;
    S.runKey = "";
    if (m.t === "none" || (S.mine && !(S.people || []).length)) {
      S.people = [];
      S.found = 0;
      S.pool = 0;
      if (R.run && R.run.s === i) R.run.tot = 1;
    } else if (R.run && R.run.s === i) {
      stopTimer();
      R.run = null;
    } /* the list stays, so the run's read-out ends now (it would count through every row held) */
    endState(S, m.t === "none" ? "done" : "failed");
    put(K, S, ["pdlMiss", "state", "runKey"]);
    if (shown()) again(K);
  };
  /* Each answer's people join the list (none twice); the run is kept with the search (it.run). */
  const mx = more
    ? Math.min(O01RUNMAX, (Number(S.runP?.taken) || S.people.length) + 100)
    : Math.max(
        1,
        Math.min(O01RUNMAX, Number(S.max) || RUN_MAX)
      ); /* the limit of screen-search-read.ts (the server's RUN_MAX_LIMIT) */
  if (more) {
    S.max = mx;
    put(K, S, ["max"]);
  }
  R.run.wait = true;
  if (!more) {
    S.runP = { taken: 0, total: null, done: false };
    S.lz = null;
  }
  S.runLine = more ? S.runLine : "";
  S.runLost = false;
  /* one run of a search at a time (a click while it starts or runs starts nothing; the click key makes the server start one) */
  S.o01skGo = true;
  const ckey = key || (!more && S.runKey) || pressKey(); /* a press with no answer yet keeps its key */
  /* the click key is kept with the search before the server is asked: a page opened again before the answer asks with the same key and gets the same run */
  if (!more) {
    S.runKey = ckey;
    put(K, S, ["runKey"]);
    /* a new run clears the earlier reading round's counter; the run before it stays readable after a reload (prev) */
    RD.delete(S);
    if (S.runId) S.runPrev = [...new Set([...(S.runPrev || []), S.runId])].slice(-20);
  }
  /* sent as already held: the people THIS search holds . A full record is never
   paid twice by the server's store (people-run.ts STORE_PREFIX), not by this list; it only keeps the run from taking them again. */
  const exclude = [
    ...new Set(
      (S.people || [])
        .filter(p => p?.pdl)
        .map(svcId)
        .filter(Boolean)
    )
  ].slice(-1000);
  /* the request in flight, the ask waiting to be made, the deadline */
  let cur: AbortController | null = null;
  let wait: ReturnType<typeof setTimeout> | undefined;
  let end: ReturnType<typeof setTimeout> | undefined;
  /* the id of this run, once an answer named it; stopped before that: the start's answer is still read, for the id to stop */
  let rid = more ? S.runId : undefined;
  let cut = false;
  const live = () => S.o01skTok === tok;
  const later = (f: (id: string | null | undefined) => void, id: string | null | undefined, ms: number) => {
    wait = setTimeout(() => {
      wait = undefined;
      if (live()) f(id);
    }, ms);
  };
  const gone = () => {
    S.o01skGo = false;
    S.runLost = true;
    if (R.run && R.run.s === i) {
      stopTimer();
      R.run = null;
    }
    S.pdlMiss = { t: "still" };
    put(K, S, ["pdlMiss"]);
    if (shown()) again(K);
  };
  /* RUN_FOLLOW_MS more, from the click and from each valid answer; run out while the run goes on: the request in flight is cut, the ask
   waiting is dropped, and nothing more is asked */
  const fresh = () => {
    clearTimeout(end);
    end = setTimeout(() => {
      if (!live() || !S.o01skGo) return;
      S.o01skTok = null;
      clearTimeout(wait);
      if (cur) cur.abort();
      gone();
    }, RUN_FOLLOW_MS);
  };
  const unsure = (runId: string | null | undefined) => later(runId ? follow : step, runId, RUN_POLL_MS);
  const follow = (runId: string | null | undefined) => {
    const ac = new AbortController(),
      to = setTimeout(() => ac.abort(), PDL_MS);
    cur = ac;
    fetch(`/api/v3/people-search/run/${encodeURIComponent(String(runId))}?from=${Number(S.runP?.taken) || 0}`, {
      signal: ac.signal
    })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j: RunAnswer | null) => {
        clearTimeout(to);
        if (!live()) return;
        if (!valid(j) || !j.progress) return unsure(runId);
        /* not written again: another request reads it, or none does since the connection was lost, so it is asked to go on */
        if (j.status === "running" && j.at === S.runAt) return step(runId);
        fresh();
        answer(j, runId);
      });
  };
  const step = (runId: string | null | undefined) => {
    const ac = new AbortController(),
      to = setTimeout(() => ac.abort(), PDL_MS);
    cur = ac;
    fetch("/api/v3/people-search/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        runId
          ? { runId }
          : more
            ? { runId: S.runId, max: mx }
            : { criteria: pdlBody(S).criteria, exclude, max: mx, key: ckey, ...(notShown ? { notShown } : {}) }
      ),
      signal: ac.signal
    })
      .then(async r => {
        let j: RunAnswer | null = null;
        try {
          j = await r.json();
        } catch {
          j = null;
        }
        return { ok: r.status === 200, st: r.status, j };
      })
      .then(({ ok, st, j }) => {
        clearTimeout(to);
        if (cut && !rid) tellStop(j?.runId);
        if (!live() || (cut && !(ok && valid(j)))) return;
        if (st === 409 || st >= 500 || (ok && !valid(j)))
          return unsure(runId || (more ? S.runId : null)); /* the run may be read at the server */
        if (!ok) {
          S.o01skGo = false;
          if (R.run) R.run.wait = false;
          return miss({
            t: "error",
            msg: String((j?.error && typeof j.error === "object" && j.error.message) || `the server answered ${st}`)
              .replace(/[.\s]+$/, "")
              .slice(0, 300)
          });
        }
        if (runId && j?.progress && j.status === "running" && !j.waiting && j.at === S.runAt)
          return unsure(runId); /* another request reads it */
        if (runId && (j?.from ?? 0) > (S.runP?.taken ?? 0)) return follow(runId); /* a page this one never got */
        fresh();
        if (j) answer(j, runId);
      })
      .catch(() => {
        clearTimeout(to);
        if (!live() || cut) return;
        unsure(runId || (more ? S.runId : null));
      });
  }; /* no answer: a lost connection or none in time */
  const stopped = () => S.o01skStop === true;
  const answer = (j0: RunAnswer, runId: string | null | undefined) => {
    const j = j0.progress
      ? { ...j0, progress: j0.progress }
      : {
          ...j0,
          status: "done",
          progress: {
            taken: (j0.people || []).length,
            total: Number.isFinite(Number(j0.total)) ? Number(j0.total) : (j0.people || []).length,
            done: true,
            pages: 1
          }
        }; /* an answer with no progress (one page): the run is done */
    rid = S.runId = j.runId || S.runId;
    S.runKey = "";
    S.runAt = j.at;
    S.runP = { ...j.progress, status: S.o01skStop === true ? "stopped" : j.status, ...rnRun(j) };
    if (j.line) S.runLine = j.line;
    if (j.keywordsCut && typeof j.keywordsCut === "object") {
      S.kwCut = {
        groups: Number(j.keywordsCut.groups) || 0,
        words: Number(j.keywordsCut.words) || 0,
        long: Number(j.keywordsCut.long) || 0
      };
      put(K, S, ["kwCut"]);
    }
    addRunPeople(
      K,
      i,
      j.people || [],
      false,
      j.runId || runId || S.runId
    ); /* a new run adds to what the search holds; it never replaces it */
    /* one counter while a run is going: the people of each page are listed at once and the run's own line counts; the old
         row-by-row read-out ("N of M read", grey rows, the chat's "Reading N of M profiles") ends with the first page */
    if (R.run && R.run.s === i && !timing())
      R.run =
        null; /* the read-out goes on through the rows that arrived (the run line: search, read, score) and ends by itself; only this search's */
    if (shown()) again(K); /* the page's people and the run's line, at once */
    if (S.o01skStop === true) {
      S.o01skGo = false;
      S.runP.done = true;
      if (S.run) {
        S.run.status = "stopped";
        S.run.running = false;
      }
      endState(S, "stopped");
      S.readAt = 0;
      put(K, S, ["run", "state", "readAt"]);
      if (R.run && R.run.s === i) {
        stopTimer();
        R.run = null;
      }
      if (shown()) again(K);
      return;
    } /* stopped meanwhile: the page that arrived stays */
    put(K, S, ["run", "runKey"]);
    if (j.error) {
      S.o01skGo = false;
      if (R.run) R.run.wait = false;
      return miss(
        j.outOfCredits
          ? { t: "credits", ...(j.source === "renidly" ? { v: "renidly" } : {}) }
          : { t: "run", msg: String(j.error) }
      );
    }
    if (!j.progress.done && j.status === "running" && !stopped())
      return j.waiting ? later(step, j.runId, waitOf(j)) : step(j.runId);
    if (R.run && R.run.s === i) R.run.wait = false;
    S.o01skGo = false;
    {
      const z = zeroOf(S.runP);
      if (z) {
        S.pdlMiss = z;
        endState(S, "done");
        put(K, S, ["pdlMiss", "found", "last", "state"]);
        if (R.run && R.run.s === i) {
          stopTimer();
          R.run = null;
        }
        if (shown()) again(K);
        return;
      }
    } /* nobody new; the list stays */
    if (!S.people.length) return miss({ t: "none" });
    S.pdlMiss = null;
    endState(S, "done");
    put(K, S, ["pdlMiss", "found", "last", "state"]);
    if (R.run && R.run.s === i && !timing())
      R.run = null; /* the run is done: its read-out reads the listed rows to the end, then marks the new people */
    if (shown()) again(K);
  };
  const tok: RunToken = {};
  R.runTok = tok;
  S.o01skTok = tok;
  S.o01skStop = false;
  R.runGo = true;
  S.o01skCancel = () => {
    cut = true;
    clearTimeout(wait);
    clearTimeout(end);
    if (rid && live()) S.o01skTok = null;
    if (rid && cur) cur.abort();
  }; /* Stop: no ask is made after it */
  fresh();
  step(null);
}
