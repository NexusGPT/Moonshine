/* O01COPY: the browser's reader of Moonshine's own copy of CRM (lane copy-client).
   Every call resolves to the server's answer or { available: false, reason }; none throws. Its mode is the PAGE's mode (O01MODE.mode
   of data.ts: "real" whenever the store is on and a person is signed in), never the server's word "sample": in real mode every call asks
   the server's copy, and an empty copy answers its own empty shapes. In sample mode (nostore=1, or no person signed in) nothing leaves the
   page: copy-sample.ts answers.
   An answer is kept 60 seconds per exact query; a tab switch or a fold makes no call. A newer call of people() with the same slot makes the older one resolve { stale: true }. */
import type { CopyAnswer, CopyQuery } from "../../../src/screen-types.ts";
export type CopyKey = string | (CopyQuery & { id?: string; name?: string }) | null | undefined;
import { O01MODE } from "./data.ts";
import { shared } from "./shared.ts";

/** an answer of the server, as the platform parses it */
export type CopyJson = ReturnType<typeof JSON.parse>;
/** what a screen asks: the server refuses what it cannot read */
export type CopyAsk =
  | CopyQuery
  | { [field: string]: string | number | boolean | null | undefined | (string | number)[] };
export type CopyReader = {
  mode: string;
  status(): Promise<CopyJson>;
  people(query: CopyAsk | null | undefined, slot?: string): Promise<CopyJson>;
  marks(ids: string[]): Promise<CopyJson>;
  person(id: string): Promise<CopyJson>;
  clients(query: CopyAsk | null | undefined, slot?: string): Promise<CopyJson>;
  client(key: CopyKey): Promise<CopyJson>;
  proposals(id: string, offset?: number): Promise<CopyJson>;
  activity(id: string, offset?: number): Promise<CopyJson>;
  sync: { start(kind?: string): Promise<CopyJson>; stop(): Promise<CopyJson> };
  peek(kind: string, key?: CopyKey): CopyJson;
  forget(): void;
  sample: { set(state: string): boolean; state: string | null; delay: number };
};
export let O01COPY: CopyReader;
export let O01COPYMAKE: (opt: {
  mode?: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}) => CopyReader;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const BASE = "/api/v3/copy",
      TTL = 60000;

    function make(opt: { mode?: string; fetch?: (url: string, init: RequestInit) => Promise<Response> }) {
      const mode = opt.mode === "real" ? "real" : "sample",
        S = shared.O01COPYSAMPLE,
        doFetch = opt.fetch || ((u, o) => window.fetch(u, o));
      const cache: Map<string, { t: number; v: CopyAnswer }> = new Map(),
        tokens: { [slot: string]: number } = Object.create(null),
        now = () => Date.now();
      const text = (v: unknown) => (typeof v === "string" && v ? v : null);
      const fail = (reason: string) => ({ available: false, reason });

      async function http(method: string, url: string, body?: CopyQuery | { kind: string }): Promise<CopyAnswer> {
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
      const ck = (kind: string, key: unknown) => kind + "|" + JSON.stringify(key === undefined ? null : key);
      const clean = (q: CopyKey): CopyQuery =>
        Object.fromEntries(Object.entries(q || {}).filter(([k]) => k !== "slot"));
      const keyOf = (key: CopyKey): { id?: string; name?: string } =>
        typeof key === "string"
          ? key.indexOf("company:") === 0
            ? { id: key }
            : { name: key }
          : key && key.id
            ? { id: key.id }
            : { name: key ? key.name : undefined };

      /* one call: cache hit, else the provider; a slot makes an older call stale once a newer one is made */
      async function call(
        kind: string,
        key: unknown,
        slot: string | null | undefined,
        produce: () => CopyAnswer | Promise<CopyAnswer> | undefined
      ): Promise<CopyAnswer> {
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
      const q = (o: { [name: string]: string | number | null | undefined }) =>
        Object.keys(o)
          .filter(k => o[k] !== undefined && o[k] !== null)
          .map(k => encodeURIComponent(k) + "=" + encodeURIComponent(String(o[k])))
          .join("&");

      const api = {
        mode,
        status() {
          return call("status", null, null, mode === "sample" ? () => S?.status() : () => http("GET", BASE));
        },
        people(query: CopyQuery | null | undefined, slot?: string) {
          const qq = clean(query);
          return call(
            "people",
            qq,
            slot || "people",
            mode === "sample" ? () => S?.people(qq) : () => http("POST", BASE + "/people", qq)
          );
        },
        /* who of these has a mark (contact-marks.ts) */
        marks(ids: string[]) {
          return call("marks", ids, null, () =>
            mode === "sample" ? undefined : http("POST", BASE + "/marks", { ids })
          );
        },
        person(id: string) {
          return call(
            "person",
            id,
            null,
            mode === "sample" ? () => S?.person(id) : () => http("GET", BASE + "/person?" + q({ id }))
          );
        },
        clients(query: CopyQuery | null | undefined, slot?: string) {
          const qq = clean(query);
          return call(
            "clients",
            qq,
            slot || null,
            mode === "sample" ? () => S?.clients(qq) : () => http("POST", BASE + "/clients", qq)
          );
        },
        client(key: CopyKey) {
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
        proposals(id: string, offset?: number) {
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
        activity(id: string, offset?: number) {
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
          async start(kind?: string) {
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
        peek(kind: string, key: CopyKey) {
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
          set(state: string) {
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
          set delay(ms: number) {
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
