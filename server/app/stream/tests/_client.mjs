/* Test helpers: a real HTTP server around the real router, and a server-sent-event reader
   built on fetch (the bytes a browser's EventSource reads, parsed the same way). */

import http from "node:http";
import { performance } from "node:perf_hooks";
/** @import { streamEventSchema } from "../../../../src/contracts/index.mjs" */
import { createAppRouter } from "../../router.mjs";
import { fakeDatabase } from "../../db/fake-database.mjs";
import { faultOf } from "../../db/database.mjs";
import { PERSON_SQL } from "../../identity/person-query.mjs";

/* The stream route asks the identity part who is calling, and that part runs ONE statement.
   This test database answers that statement only: a member whose id is the test person's id, with
   no team (the stream needs the id and nothing else). Every other statement fails, as before. */
const fakeDb = {
  ...fakeDatabase((sql, params) => {
    if (sql === PERSON_SQL) {
      return [
        {
          id: params[0],
          nexusIdentity: params[0],
          name: "Test person",
          unit: null,
          sample: true,
          membershipRole: null,
          teamId: null,
          teamName: null,
          teamEntityId: null,
          teamPartnerId: null,
          teamSample: null
        }
      ];
    }
    throw new Error("no database in stream tests");
  }),
  configured: false
};

/** Serves `roots` through createAppRouter on `port` (0 = any free port).
    @param {{ roots: string[], twin?: boolean, port?: number }} options */
export async function serve({ roots, twin = true, port = 0 }) {
  const router = await createAppRouter({ db: fakeDb, roots, twin });
  const srv = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise((resolve, reject) => {
    srv.once("error", reject);
    srv.listen(port, "127.0.0.1", () => resolve(undefined));
  });
  const address = srv.address();
  const base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  return {
    router,
    base,
    call: (/** @type {string} */ p, /** @type {RequestInit} */ init) => fetch(base + p, init),
    close: () =>
      new Promise(resolve => {
        srv.closeAllConnections();
        srv.close(() => resolve(undefined));
      })
  };
}

/** @typedef {{ id: string | null, data: import("zod").infer<typeof streamEventSchema> | null, retry: number | null, raw: string, atMs: number }} Frame */

/**
 * Opens GET <base>/api/stream and parses frames as they arrive.
 * Each frame: { id, data (parsed JSON or null), retry, raw, atMs (performance.now()) }.
 * @param {string} base
 * @param {{ person?: string, sid?: string, lastEventId?: string | number, query?: string }} [options]
 */
export async function openStream(base, { person, sid, lastEventId, query = "" } = {}) {
  const ctl = new AbortController();
  /** @type {{ [name: string]: string }} */
  const headers = {};
  if (person) headers["x-app-test-person"] = person;
  if (lastEventId !== undefined) headers["last-event-id"] = String(lastEventId);
  const qs = new URLSearchParams();
  if (sid) qs.set("sid", sid);
  const url = `${base}/api/stream?${qs}${query}`;
  const res = await fetch(url, { headers, signal: ctl.signal });
  /** @type {Frame[]} */
  const frames = [];
  /** @type {{ text: string, atMs: number }[]} */
  const chunks = [];
  /** @type {{ pred: (f: Frame) => boolean, from: number, resolve: (f: Frame) => void, reject: (e: Error) => void, timer: ReturnType<typeof setTimeout> }[]} */
  const waiters = [];
  let ended = false;
  /** @type {() => void} */
  let resolveEnd = () => {};
  const endedP = new Promise(r => {
    resolveEnd = () => r(undefined);
  });

  const wake = () => {
    for (const w of [...waiters]) {
      const hit = frames.slice(w.from).find(w.pred);
      if (hit) {
        waiters.splice(waiters.indexOf(w), 1);
        clearTimeout(w.timer);
        w.resolve(hit);
      } else if (ended) {
        waiters.splice(waiters.indexOf(w), 1);
        clearTimeout(w.timer);
        w.reject(new Error("the stream ended before the awaited frame"));
      }
    }
  };

  (async () => {
    if (!res.ok || !res.body) {
      ended = true;
      resolveEnd();
      return;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const text = dec.decode(value, { stream: true });
        chunks.push({ text, atMs: performance.now() });
        buf += text;
        let cut;
        while ((cut = buf.indexOf("\n\n")) !== -1) {
          const raw = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          /** @type {Frame} */
          const f = { id: null, data: null, retry: null, raw, atMs: performance.now() };
          for (const line of raw.split("\n")) {
            const i = line.indexOf(":");
            const k = i === -1 ? line : line.slice(0, i);
            const v = i === -1 ? "" : line.slice(i + 1).replace(/^ /, "");
            if (k === "id") f.id = v;
            else if (k === "data") f.data = JSON.parse(v);
            else if (k === "retry") f.retry = Number(v);
          }
          frames.push(f);
        }
        wake();
      }
    } catch (e) {
      if (faultOf(e).name !== "AbortError") throw e;
    } finally {
      ended = true;
      resolveEnd();
      wake();
    }
  })();

  return {
    res,
    frames,
    chunks,
    ended: () => ended,
    endedP,
    events: () => frames.flatMap(f => (f.data && f.data.event !== "heartbeat" ? [f.data] : [])),
    /** Resolves with the first frame (from index `from`) matching `pred`, or rejects after `ms`. */
    next(/** @type {(f: Frame) => boolean} */ pred, ms = 2000, from = 0) {
      return new Promise((resolve, reject) => {
        const w = {
          pred,
          from,
          resolve,
          reject,
          timer: setTimeout(() => {
            waiters.splice(waiters.indexOf(w), 1);
            reject(new Error(`no matching frame within ${ms} ms`));
          }, ms)
        };
        waiters.push(w);
        wake();
      });
    },
    close: () => ctl.abort()
  };
}

export const sleep = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

/** Polls `fn` until it returns true, or throws after `ms`. */
export async function until(/** @type {() => boolean} */ fn, ms = 2000, label = "condition") {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(10);
  }
  throw new Error(`${label} not reached within ${ms} ms`);
}
