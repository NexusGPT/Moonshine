import type { RawDoc, RdState } from "./types.ts";
import type { App, Person, RunAnswer, SearchRec, ServicePerson } from "../../../../src/screen-types.ts";
import { closed } from "../search-asked.ts";
import { PRIV, R, ST, again, noPDL, shown, str, svcId } from "./base.ts";
import { RAWV, decideAll } from "./keep.ts";
import { model } from "./model.ts";
import { keepPriv, pdlPerson } from "./person.ts";
import { rowsOf } from "./rows.ts";

/*
 The lite people are completed in place (the list and the open panel keep their references), then decided again. */
/* a lite renidly person reads its full record ONCE (POST people-search/person { runId, id }); the person is completed in place
 (the list and the panel keep their reference) and decided again. RNF: id -> "wait" | "fail"; a failure is asked again by "Try again". */
export const RNF: Map<string, string> = new Map();
/** Takes every key off a person, so the same object can be filled again. */
const wipe = (p: Person) => {
  Object.keys(p).forEach(k => {
    Reflect.deleteProperty(p, k);
  });
};
export function fillRn(K: App, p: Person, x: ServicePerson) {
  const id = p.id,
    runId = p.runId,
    verdicts = p.verdicts,
    q = keepPriv(x, pdlPerson(x, 0));
  q.id = id;
  wipe(p);
  Object.assign(p, q, { runId, verdicts });
  decideAll(K, [p]);
}
export function loadRn(K: App, S: SearchRec, p: Person) {
  if (!p.lite || RNF.has(p.id)) return;
  const runId = p.runId || S?.runId;
  if (!runId) {
    RNF.set(p.id, "fail");
    return;
  }
  p.runId = runId;
  RNF.set(p.id, "wait");
  fetch("/api/v3/people-search/person", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ runId, id: svcId(p) })
  })
    .then(r => (r.ok ? r.json() : null))
    .then((j: RunAnswer | null) => {
      const x = j && Array.isArray(j.people) ? j.people.find(y => y && str(y.id) === svcId(p)) : null;
      if (x && x.lite !== true) {
        fillRn(K, p, x);
        RNF.delete(p.id);
      } else RNF.set(p.id, "fail");
    })
    .catch(() => {
      RNF.set(p.id, "fail");
    })
    .finally(() => {
      if (shown()) again(K);
    });
}
/* RD: search -> its reads.
 A person read, or in flight (RNF "wait", the panel's own read too), is never in a new chunk. The rows keep their order while the reads go
 on (st.ord); the new order is applied once at the end. One redraw per answered chunk. */
export const RD: WeakMap<SearchRec, RdState> = new WeakMap();
export const RD_CHUNK = 10,
  RD_FLY = 2,
  RDH: Set<Person> = new Set(); /* RDH: people read in a round still going: kept in the list until the end */
export const rdLite = (S: SearchRec, p: Person) => !!(p?.lite && p.vendor === "renidly" && (p.runId || S?.runId));
const rdOpen = (K: App, S: SearchRec) => !!shown() && R.sel != null && model(K).L[R.sel] === S;
export function rdStart(K: App, S: SearchRec, ids?: Set<string>) {
  const all = rowsOf(K, S),
    list = all.filter(p => (!ids || ids.has(p.id)) && rdLite(S, p) && RNF.get(p.id) !== "wait");
  if (!list.length) return;
  const st: RdState = {
    all: list,
    q: list.slice(),
    fail: new Set(),
    busy: new Set(),
    busy2: false,
    fly: 0,
    stop: false,
    out: false,
    end: false,
    pause: false,
    ord: new Map(all.map((p, k) => [p, k])),
    fresh: []
  };
  RD.set(S, st);
  rdPump(K, S, st);
  if (rdOpen(K, S)) again(K);
}
function rdPump(K: App, S: SearchRec, st: RdState) {
  while (st.fly < RD_FLY && !st.stop && !st.out && st.q.length) {
    if (!rdOpen(K, S)) {
      st.pause = true;
      return;
    }
    const ch: Person[] = [];
    const rest: Person[] = [];
    let rid: string | null | undefined = null;
    while (st.q.length && ch.length < RD_CHUNK) {
      const p = st.q[0];
      st.q.shift();
      if (!rdLite(S, p) || RNF.get(p.id) === "wait") continue;
      const r = p.runId || S.runId;
      if (rid == null) rid = r;
      if (r !== rid) {
        rest.push(p);
        continue;
      }
      p.runId = r;
      ch.push(p);
    }
    st.q.unshift(...rest);
    if (!ch.length) break;
    for (const p of ch) RNF.set(p.id, "wait");
    st.fly++;
    fetch("/api/v3/people-search/person", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runId: rid, ids: ch.map(svcId) })
    })
      .then(async r => {
        let j: RunAnswer | null = null;
        try {
          j = await r.json();
        } catch {
          j = null;
        }
        return { code: r.status, j };
      })
      .then(({ code, j }) => {
        const got = new Map(
          (j && Array.isArray(j.people) ? j.people : []).filter(x => x && x.lite !== true).map(x => [str(x.id), x])
        );
        const busy = new Set(code === 409 ? ch.map(svcId) : j && Array.isArray(j.busy) ? j.busy.map(str) : []);
        ch.forEach(p => {
          const x = code === 200 ? got.get(svcId(p)) : null;
          if (x) {
            fillRn(K, p, x);
            RNF.delete(p.id);
            RDH.add(p);
            st.fresh.push(p);
          } else if (busy.has(svcId(p)) && !st.busy2) {
            RNF.delete(p.id);
            st.busy.add(p);
          } /* asked once more after all the others */ else {
            RNF.set(p.id, "fail");
            st.fail.add(p);
          }
        });
        if (
          j &&
          (j.outOfCredits ||
            (code !== 200 &&
              /no credits left/i.test(
                str(j.error && (typeof j.error === "string" ? j.error : j.error.message || j.error))
              )))
        )
          st.out = true;
      }) /* 200 with outOfCredits, or the server's refusal (nothing paid in this call) */
      .catch(() => {
        ch.forEach(p => {
          RNF.set(p.id, "fail");
          st.fail.add(p);
        });
      })
      .finally(() => {
        st.fly--;
        rdNext(K, S, st);
      });
  }
}
export function rdNext(K: App, S: SearchRec, st: RdState) {
  if (RD.get(S) !== st) return;
  if (!st.q.length && !st.fly && st.busy.size && !st.busy2 && !st.stop && !st.out) {
    st.busy2 = true;
    st.q = [...st.busy];
    st.busy.clear();
  }
  rdPump(K, S, st);
  const fin = !st.fly && (st.stop || st.out || (!st.q.length && !st.busy.size));
  if (fin && !st.end) {
    st.busy.forEach(p => {
      st.fail.add(p);
      RNF.set(p.id, "fail");
    });
    st.busy.clear();
  }
  if (fin) {
    st.end = true;
    for (const p of st.all) RDH.delete(p);
  }
  if (rdOpen(K, S)) again(K);
}
/* the start: a renidly run that has ended (or a search opened) with short lines and no reads yet on this page; a paused round goes on */
export const rdAuto = (K: App, S: SearchRec, running: boolean) => {
  if (
    !S ||
    running ||
    closed(S) ||
    (S.runP && S.runP.status === "running" && !S.runP.done) ||
    (noPDL() && !window.__appPdlAsk)
  )
    return;
  const st = RD.get(S);
  if (st) {
    if (st.pause && !st.end) {
      st.pause = false;
      setTimeout(() => rdPump(K, S, st), 0);
    }
    return;
  }
  if (!(S.people || []).some(p => rdLite(S, p) && !RNF.has(p.id))) return;
  RD.set(S, {
    all: [],
    q: [],
    fail: new Set(),
    busy: new Set(),
    busy2: false,
    fly: 0,
    stop: false,
    out: false,
    end: false,
    pause: false,
    ord: null,
    fresh: [],
    wait: true
  });
  setTimeout(() => {
    const s0 = RD.get(S);
    if (s0?.wait) {
      RD.delete(S);
      rdStart(K, S);
    }
  }, 0);
};
/** The document of a search's full people (savePdl wrote it): its people, and what is kept apart from them. */
const isRawDoc = (doc: unknown): doc is RawDoc =>
  !!doc && typeof doc === "object" && "people" in doc && Array.isArray(doc.people);
export function loadFull(K: App, S: SearchRec, p: Person) {
  if (p && p.vendor === "renidly") return loadRn(K, S, p);
  if (!S?.pdlRawKey || S.fullState === "wait" || S.fullState === "done" || S.fullState === "fail")
    return; /* a failure is asked again on the next open only */
  const st = ST();
  if (!st || typeof st.load !== "function") {
    S.fullState = "fail";
    return;
  }
  S.fullState = "wait";
  st.load(S.pdlRawKey, RAWV)
    .then(doc => {
      if (!isRawDoc(doc)) {
        S.fullState = "fail";
        return;
      }
      const full = doc.people;
      Object.entries(doc.priv || {}).forEach(([id, v]) => {
        if (v) PRIV.set(id, v);
      });
      const done: Person[] = [];
      (S.people || []).forEach(p => {
        if (!p?.lite) return;
        const f = full.find(x => x?.id === p.id);
        if (!f) return;
        const verdicts = p.verdicts; /* what the AI found stays: the same profile is not read twice */
        wipe(p);
        Object.assign(p, JSON.parse(JSON.stringify(f)), { pdl: true, rawKey: S.pdlRawKey, verdicts });
        done.push(p);
      });
      decideAll(K, done);
      S.fullState = (S.people || []).some(p => p?.lite) ? "fail" : "done";
    })
    .catch(() => {
      S.fullState = "fail";
    })
    .finally(() => {
      if (S.fullState === "fail") S.failPv = R.pvSeq;
    })
    .finally(() => {
      if (shown()) again(K);
    });
}
