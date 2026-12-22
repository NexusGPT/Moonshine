/* O01COPY: the browser's reader of Moonshine's own copy of CRM (lane copy-client).
   Every call resolves to the server's answer or { available: false, reason }; none throws. Its mode is the PAGE's mode (O01MODE.mode
   of data.js: "real" whenever the store is on and a person is signed in), never the server's word "sample": in real mode every call asks
   the server's copy, and an empty copy answers its own empty shapes. In sample mode (nostore=1, or no person signed in) nothing leaves the
   page: copy-sample.js answers.
   An answer is kept 60 seconds per exact query; a tab switch or a fold makes no call. A newer call of people() with the same slot makes the older one resolve { stale: true }. */
/** @import { CopyAnswer, CopyQuery } from "../../../src/screen-types.ts" */
/** @typedef {string | (CopyQuery & { id?: string, name?: string }) | null | undefined} CopyKey */
import { O01MODE } from "./data.js";
import { shared } from "./shared.js";

/** @typedef {ReturnType<typeof JSON.parse>} CopyJson an answer of the server, as the platform parses it */
/** @typedef {CopyQuery | { [field: string]: string | number | boolean | null | undefined | (string | number)[] }} CopyAsk what a screen asks: the server refuses what it cannot read */
/** @typedef {{
 *   mode: string, status(): Promise<CopyJson>, people(query: CopyAsk | null | undefined, slot?: string): Promise<CopyJson>,
 *   person(id: string): Promise<CopyJson>, clients(query: CopyAsk | null | undefined, slot?: string): Promise<CopyJson>,
 *   client(key: CopyKey): Promise<CopyJson>, proposals(id: string, offset?: number): Promise<CopyJson>,
 *   activity(id: string, offset?: number): Promise<CopyJson>,
 *   sync: { start(kind?: string): Promise<CopyJson>, stop(): Promise<CopyJson> },
 *   peek(kind: string, key?: CopyKey): CopyJson, forget(): void, sample: { set(state: string): boolean, state: string | null, delay: number }
 * }} CopyReader */
/** @type {CopyReader} */
export let O01COPY;
/** @type {(opt: { mode?: string, fetch?: (url: string, init: RequestInit) => Promise<Response> }) => CopyReader} */
export let O01COPYMAKE;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const BASE = "/api/v3/copy",
      TTL = 60000;

    /** @param {{ mode?: string, fetch?: (url: string, init: RequestInit) => Promise<Response> }} opt */
    function make(opt) {
      const mode = opt.mode === "real" ? "real" : "sample",
        S = shared.O01COPYSAMPLE,
        doFetch = opt.fetch || ((u, o) => window.fetch(u, o));
      /** @type {Map<string, { t: number, v: CopyAnswer }>} */
      const cache = new Map(),
        /** @type {{ [slot: string]: number }} */
        tokens = Object.create(null),
        now = () => Date.now();
      const text = (/** @type {unknown} */ v) => (typeof v === "string" && v ? v : null);
      const fail = (/** @type {string} */ reason) => ({ available: false, reason });

      /**
       * @param {string} method
       * @param {string} url
       * @param {CopyQuery | { kind: string }} [body]
       * @returns {Promise<CopyAnswer>}
       */
      async function http(method, url, body) {
        try {
          const r = await doFetch(
            url,
            method === "GET"
              ? { method, credentials: "same-origin" }
              : {
                  method,
                  credentials: "same-origin",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify(body || {})
                }
          );
          let j = null;
          try {
            j = await r.json();
          } catch (e) {
            j = null;
          }
          if (!r.ok)
            return fail(
              text(j && j.reason) ||
                text(j && j.message) ||
                text(j && j.error && j.error.message) ||
                (r.status === 401 ? "Sign in to read the copy" : "The copy did not answer (" + r.status + ")")
            );
          return j && typeof j === "object" ? j : fail("The copy gave no answer");
        } catch (e) {
          return fail("The copy could not be reached");
        }
      }
      const lag = () => {
        const d = S ? S.delay : 0;
        return d ? new Promise(r => setTimeout(r, d)) : Promise.resolve();
      };
      const ck = (/** @type {string} */ kind, /** @type {unknown} */ key) =>
        kind + "|" + JSON.stringify(key === undefined ? null : key);
      /**
       * @param {CopyKey} q
       * @returns {CopyQuery}
       */
      const clean = q => Object.fromEntries(Object.entries(q || {}).filter(([k]) => k !== "slot"));
      /**
       * @param {CopyKey} key
       * @returns {{ id?: string, name?: string }}
       */
      const keyOf = key =>
        typeof key === "string"
          ? key.indexOf("company:") === 0
            ? { id: key }
            : { name: key }
          : key && key.id
            ? { id: key.id }
            : { name: key ? key.name : undefined };

      /* one call: cache hit, else the provider; a slot makes an older call stale once a newer one is made */
      /**
       * @param {string} kind
       * @param {unknown} key
       * @param {string | null | undefined} slot
       * @param {() => CopyAnswer | Promise<CopyAnswer> | undefined} produce
       * @returns {Promise<CopyAnswer>}
       */
      async function call(kind, key, slot, produce) {
        const k = ck(kind, key),
          tok = slot ? (tokens[slot] = (tokens[slot] || 0) + 1) : 0;
        let ans,
          hit = cache.get(k);
        if (hit && now() - hit.t < TTL) ans = hit.v;
        else {
          try {
            ans = await produce();
          } catch (e) {
            ans = fail("The copy gave an answer the page could not read");
          }
          if (!ans || typeof ans !== "object") ans = fail("The copy gave no answer");
          if (ans.available !== false) cache.set(k, { t: now(), v: ans });
        }
        await lag();
        if (slot && tokens[slot] !== tok) return { stale: true };
        return ans;
      }
      const q = (/** @type {{ [name: string]: string | number | null | undefined }} */ o) =>
        Object.keys(o)
          .filter(k => o[k] !== undefined && o[k] !== null)
          .map(k => encodeURIComponent(k) + "=" + encodeURIComponent(String(o[k])))
          .join("&");

      const api = {
        mode,
        status() {
          return call("status", null, null, mode === "sample" ? () => S?.status() : () => http("GET", BASE));
        },
        /**
         * @param {CopyQuery | null | undefined} query
         * @param {string} [slot]
         */
        people(query, slot) {
          const qq = clean(query);
          return call(
            "people",
            qq,
            slot || "people",
            mode === "sample" ? () => S?.people(qq) : () => http("POST", BASE + "/people", qq)
          );
        },
        /** @param {string} id */
        person(id) {
          return call(
            "person",
            id,
            null,
            mode === "sample" ? () => S?.person(id) : () => http("GET", BASE + "/person?" + q({ id }))
          );
        },
        /**
         * @param {CopyQuery | null | undefined} query
         * @param {string} [slot]
         */
        clients(query, slot) {
          const qq = clean(query);
          return call(
            "clients",
            qq,
            slot || null,
            mode === "sample" ? () => S?.clients(qq) : () => http("POST", BASE + "/clients", qq)
          );
        },
        /** @param {CopyKey} key */
        client(key) {
          const kk = keyOf(key);
          return call(
            "client",
            kk,
            null,
            mode === "sample"
              ? () => S?.client(kk)
              : () => http("GET", BASE + "/client?" + q(kk.id ? { id: kk.id } : { name: kk.name }))
          );
        },
        /**
         * @param {string} id
         * @param {number} [offset]
         */
        proposals(id, offset) {
          const o = offset || 0;
          return call(
            "proposals",
            [id, o],
            null,
            mode === "sample"
              ? () => S?.proposals(id, o)
              : () => http("GET", BASE + "/client/proposals?" + q({ id, offset: o }))
          );
        },
        /**
         * @param {string} id
         * @param {number} [offset]
         */
        activity(id, offset) {
          const o = offset || 0;
          return call(
            "activity",
            [id, o],
            null,
            mode === "sample"
              ? () => S?.activity(id, o)
              : () => http("GET", BASE + "/client/activity?" + q({ id, offset: o }))
          );
        },
        sync: {
          /** @param {string} [kind] */
          async start(kind) {
            cache.clear();
            if (mode === "sample") {
              if (S?.start) S.start();
              else S?.set("importing");
              return { started: true, id: "sample-run" };
            }
            return http("POST", "/api/v3/crm-sync/start", { kind: kind === "first" ? "first" : "manual" });
          },
          async stop() {
            cache.clear();
            if (mode === "sample") {
              S?.set("synced");
              return { stopped: true };
            }
            return http("POST", "/api/v3/crm-sync/stop", {});
          }
        },
        /* the last answer kept for this key, or null, with no call (the age does not matter: a tab switch reads this) */
        /**
         * @param {string} kind
         * @param {CopyKey} key
         */
        peek(kind, key) {
          const k =
            kind === "status"
              ? ck("status", null)
              : kind === "people" || kind === "clients"
                ? ck(kind, clean(key))
                : kind === "client"
                  ? ck("client", keyOf(key))
                  : kind === "person"
                    ? ck("person", key)
                    : ck(kind, [
                        typeof key === "object" && key && key.id ? key.id : key,
                        (typeof key === "object" && key && key.offset) || 0
                      ]);
          const h = cache.get(k);
          return h ? h.v : null;
        },
        forget() {
          cache.clear();
        },
        /* the invented provider's states of the drawings: "synced" | "importing" | "noanswer" | "empty" (sample mode only) */
        sample: {
          /** @param {string} state */
          set(state) {
            if (mode !== "sample" || !S) return false;
            const ok = S.set(state);
            if (ok) cache.clear();
            return ok;
          },
          get state() {
            return mode === "sample" && S ? S.state : null;
          },
          get delay() {
            return S ? S.delay : 0;
          },
          set delay(/** @type {number} */ ms) {
            if (S) S.delay = ms;
          }
        }
      };
      return api;
    }

    O01COPYMAKE = make; /* the page uses the one below; the check builds a second one over a mocked fetch */
    const M = O01MODE;
    O01COPY = make({ mode: M && M.mode === "real" ? "real" : "sample" });
  })();
}
