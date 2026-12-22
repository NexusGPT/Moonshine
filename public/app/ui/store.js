/* Moonshine state. One JSON document per key, kept in the app's database (table app_state) through /api/v3/state.
   This file loads once, before the kit and the screens, so every screen reads its data at start.

   AppStore.get(key, seed, version)  the live document of this key. The seed is used when the database holds none, or holds another version.
                                       Change the document in place, then call save(key).
   AppStore.set(key, value)          replace the document of this key and save it
   AppStore.save(key)                write the document to the database (grouped: 0.4 s after the last change)
   AppStore.flush()                  write now; resolves when every waiting document is written
   AppStore.load(key, version)       a document left out of the start load (LAZY below): asks the server for this one key, once, and resolves with
                                       the live document (as get), or null when the database holds none; rejects when the server cannot be read
                                       (a later load asks again). With nostore=1 it resolves with what this page holds, or null, and asks nothing.
   AppStore.ai(name, body)           POST /api/v3/ai/<name>; resolves with the JSON answer, rejects when the AI is not reached
   AppStore.me()                     the signed-in person { userId, email }, or null
   AppStore.online()                 true when the last read or write reached the database
   AppStore.onLeave(fn)              fn runs when the page goes away, just before the waiting documents leave; returns the function that removes it
   AppStore.off                      true with ?nostore=1 in the address: nothing is loaded, nothing is saved (seed data only; the click tests use it)
   AppStore.scope                    with ?store=<name> in the address (a to z, 0 to 9, dash, 1 to 20 characters): every document is read and
                                       written in that separate test scope, never in the normal documents. A badly formed name turns the store off.

   A key is 1 to 80 characters: a to z, 0 to 9, dot, dash, underscore. A document is plain JSON, under 1 MB.
   Shared documents: "data" (DATA: people, need, criteria, home) and "x.<name>" (see data.js). A screen keeps its own under "ui.<screen>".

   Two pages saving the same document: each save sends the version this page read. When another page saved in between,
   the server refuses (409) and sends the current document; this page then merges (AppStore.merge: records of a list
   by their id or key, the rest by place; what this page changed wins, what the other page changed stays) into its own
   copy, in place, and saves once more. */
/** @import { Store } from "../../../src/screen-types.ts" */
import { DATA_VERSION } from "../_data/data.js";
import { APPBRAND } from "./words.js";
import { O01MODE } from "./data.js";
import { shared } from "./shared.js";
import { answerOf } from "./read-ahead.js";

/**
 * @typedef {{ available?: boolean, reason?: string }} CrmBody
 * @typedef {{ access?: string }} SigninData
 * @typedef {{ name: string, label?: string, sample?: boolean }} BootConnector
 * @typedef {{ id: string, label?: string }} BootChannel
 * @typedef {{ words?: { roles?: { recruiter?: string, lead?: string }, stages?: string[] },
 *   brand?: { name?: string, logo?: string | null, colour?: string, accent?: string, chart?: string },
 *   connectors?: { [kind: string]: BootConnector },
 *   crm?: { views?: { id: string, label: string }[] },
 *   messaging?: { channels?: BootChannel[], live?: boolean, campaigns?: boolean, replies?: boolean },
 *   search?: { defaultPlace?: string, contact?: boolean },
 *   sending?: { start?: string, end?: string, zone?: string, place?: string } }} BootApp
 * @typedef {{ crm: { status: number, body: CrmBody }, signin: { status: number, body: SigninData & { data?: SigninData } }, app?: BootApp }} Boot
 */
/**
 * @typedef {string | number | boolean | null | undefined | StoreList | StoreRecord} StoreDoc
 * @typedef {Array<StoreDoc>} StoreList
 * @typedef {{ [key: string]: StoreDoc }} StoreRecord
 * @typedef {{ (base: StoreDoc, mine: StoreDoc, theirs: StoreDoc): (() => void) | null | undefined, ids?: boolean, emptyBase?: boolean }} MergeRule
 * @typedef {{ value: string, base: string | null, ka: boolean, n: number }} SentWrite
 * @typedef {{ merged: StoreDoc[], map: Map<number, number | null>, added: Set<number> }} KeptById
 */
/** @type {Boot | undefined} */
export let APPBOOT;
/** @type {Store} */
export let AppStore;

/* LAZY: asked one by one (AppStore.load); ?store=<name>: a test scope; ?nostore=1 (or a bad name): nothing read or written */
const LAZY = ["x.people-raw.", "needdoc-f.", "clientdoc-f.", "copy-logo."];
function placeOf() {
  const qs = new URLSearchParams(location.search);
  const sc = qs.get("store") || "";
  const SCOPE = /^[a-z0-9-]{1,20}$/.test(sc) ? sc : "";
  return { SCOPE, SQ: SCOPE && "?scope=" + SCOPE, OFF: qs.get("nostore") === "1" || (sc !== "" && !SCOPE) };
}
export function startAddresses() {
  const { OFF, SQ } = placeOf();
  const q = (SQ ? SQ + "&" : "?") + "skip=" + LAZY.join(",") + "&with=app";
  return OFF ? [] : ["/api/v3/boot" + q, "/api/v3/state" + q];
}
/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const { SCOPE, OFF, SQ } = placeOf();
    const API = "/api/v3/",
      /** @type {{ [key: string]: StoreDoc }} */ docs = {},
      /** @type {{ [key: string]: number | string }} */ ver = {},
      /** @type {{ [key: string]: StoreDoc }} */ stored = {},
      dirty = new Set(),
      /** @type {{ [key: string]: string }} */ at = {},
      /** @type {{ [key: string]: string }} */ seen = {},
      /** @type {{ [key: string]: MergeRule }} */ rules = {};
    /** @type {{ [key: string]: Promise<StoreDoc> | undefined }} */
    const loading =
      {}; /* "copy-logo.": the server's kept logo answers, one per client domain; no screen reads them, so they never ride along at start */
    let online = false,
      /** @type {ReturnType<Store["me"]>} */ me = null,
      /** @type {ReturnType<typeof setTimeout> | undefined} */ timer = undefined,
      lastError = OFF ? "store off" : null,
      /** @type {(() => void)[]} */ waiters = [],
      inflight = 0;
    const busy = new Set(),
      KEEPALIVE_MAX = 60000;
    let kaBytes = 0; /* busy: the keys whose write is on its way; kaBytes: the keepalive bodies in flight */
    /* unsure: the keys whose last write got no answer (the request failed: a reload that starts cuts the answer of a write already on its
     way). That write may have reached the database, so the version this page holds may be old; an answered write clears the key. */
    const unsure = new Set();
    let startStatus = 0; /* the status of the start read: 401 = no person is signed in (data.js reads it for the page's mode) */
    /* The start read main.js made: v3/boot (boot.mjs), the state answer with `status` and the parts crm, signin and app kept on APPBOOT;
     with no boot route (an older server) v3/state, and main.js reads what data.js, words.js and screen-people.js need on its own. */
    if (!OFF) {
      try {
        const [boot, state] = startAddresses(); /* main.js read them before this start */
        let x = answerOf(boot);
        if (x.status !== 200) x = answerOf(state);
        const r = x.status === 200 ? JSON.parse(x.responseText) : null,
          st = r && typeof r.status === "number" ? r.status : x.status;
        startStatus = st;
        if (r && r.crm && r.signin)
          APPBOOT = {
            crm: r.crm,
            signin: r.signin,
            ...(r.app && typeof r.app === "object" && !r.app.error ? { app: r.app } : {})
          };
        if (st === 200 && r) {
          Object.assign(stored, r.docs || {});
          Object.assign(at, r.at || {});
          for (const k in stored) seen[k] = JSON.stringify(stored[k]);
          me = r.me
            ? {
                ...r.me,
                ...(r.person && r.person.status === 200 && r.person.body
                  ? { name: r.person.body.name, team: r.person.body.team, role: r.person.body.role }
                  : {})
              }
            : null;
          online = true;
        } /* the person part: the name and the team */ else lastError = "the state answered " + st;
      } catch (e) {
        lastError = String((e instanceof Error && e.message) || e);
      }
    }
    /* A stored document never blanks the page. One that lacks a part is read with that part as the seed gives it (a list
     part: empty); one the page cannot read at all (not an object, or another kind of value than the seed's) is left
     out: the seed is used, the console names the key, and the page shows one plain line (badge below). */
    const /** @type {string[]} */ unreadable = [],
      /** @type {Set<string>} */ fromStore =
        new Set(); /* fromStore: the keys whose document came from the database, not from the page's seed */
    /** @type {(o: unknown) => o is StoreRecord} */
    const plain = o => !!o && typeof o === "object" && !Array.isArray(o);
    const kindOf = (/** @type {unknown} */ o) =>
      o === null ? "null" : Array.isArray(o) ? "list" : plain(o) ? "object" : typeof o;
    function readStored(
      /** @type {string} */ key,
      /** @type {StoreDoc} */ s,
      /** @type {number | string} */ v,
      /** @type {() => StoreDoc} */ seedOf
    ) {
      if (s == null) return seedOf();
      if (!plain(s)) {
        cannot(key, "the stored value is not an object");
        return seedOf();
      }
      if (s.v !== v || s.d === undefined || s.d === null) return seedOf(); /* another version: the seed, as before */
      const seed = seedOf();
      if (seed != null && kindOf(seed) !== kindOf(s.d)) {
        cannot(key, "the stored " + kindOf(s.d) + " is not the " + kindOf(seed) + " the page reads");
        return seed;
      }
      if (plain(seed) && plain(s.d))
        for (const k of Object.keys(seed)) if (!(k in s.d)) s.d[k] = Array.isArray(seed[k]) ? [] : seed[k];
      const d = sound(key, s.d, seed);
      fromStore.add(key);
      return d;
    }
    /* The sound part of a stored document, in ONE place so no screen has to defend itself:
     - a list keeps only items of the kind the page reads: the kind of the seed's first item; with an empty seed, plain objects
       (or texts, when every item that is there is a text); an item of another kind (null, a number, a text among objects) is dropped;
     - an item part of another kind than the same part of the seed's first item (a list stored as a number) is treated as absent;
     - an object document's list parts (in the seed) get the same treatment; a list part stored as something else is read as empty.
     Whatever is dropped is said once, for the document's key (console and the page's one plain line). */
    function soundList(/** @type {string} */ key, /** @type {StoreList} */ list, /** @type {StoreDoc} */ tpl) {
      const texts =
        !tpl &&
        list.length &&
        list.every(x => x == null || typeof x === "string") &&
        list.some(x => typeof x === "string");
      const want = tpl !== undefined ? kindOf(tpl) : texts ? "string" : "object";
      const out = list.filter(x => kindOf(x) === want);
      let bad = list.length - out.length;
      if (want === "object" && plain(tpl))
        out.forEach(it => {
          for (const k of Object.keys(tpl)) {
            const t = tpl[k];
            if (t == null || !plain(it) || !(k in it) || it[k] == null) continue;
            if ((Array.isArray(t) || plain(t)) && kindOf(it[k]) !== kindOf(t)) {
              delete it[k];
              bad++;
            }
          }
        });
      if (bad) cannot(key, bad + " part" + (bad > 1 ? "s" : "") + " of another kind than the page reads were left out");
      return out;
    }
    function sound(/** @type {string} */ key, /** @type {StoreDoc} */ d, /** @type {StoreDoc} */ seed) {
      if (Array.isArray(d)) return soundList(key, d, Array.isArray(seed) && seed.length ? seed[0] : undefined);
      if (plain(d) && plain(seed))
        for (const k of Object.keys(seed)) {
          if (!Array.isArray(seed[k]) || !(k in d)) continue;
          if (!Array.isArray(d[k])) {
            if (d[k] != null) cannot(key, 'its part "' + k + '" is not a list');
            d[k] = [];
            continue;
          }
          d[k] = soundList(key, d[k], seed[k].length ? seed[k][0] : undefined);
        }
      return d;
    }
    /* listOf(value, key, ok): a list a screen walks, sound: [] for a value that is not a list, the items ok() accepts (default:
     plain objects); what is left out is said once for the key. For a part the seed cannot describe (a search's runs). */
    /**
     * @template T
     * @overload
     * @param {unknown} value @param {string} key @param {(item: unknown) => item is T} ok
     * @returns {T[]}
     */
    /**
     * @overload
     * @param {unknown} value @param {string} [key] @param {(item: unknown) => boolean} [ok]
     * @returns {unknown[]}
     */
    /**
     * @param {unknown} value @param {string} [key] @param {(item: unknown) => boolean} [ok]
     * @returns {unknown[]}
     */
    function listOf(value, key, ok) {
      if (value == null) return [];
      if (!Array.isArray(value)) {
        cannot(key || "a stored list", "a part stored as " + kindOf(value) + " is not a list");
        return [];
      }
      const f = ok || plain,
        out = value.filter(x => f(x));
      if (out.length !== value.length)
        cannot(
          key || "a stored list",
          value.length - out.length + " items of another kind than the page reads were left out"
        );
      return out;
    }
    function cannot(/** @type {string} */ key, /** @type {string} */ why) {
      if (unreadable.includes(key)) return; /* said once per document */
      unreadable.push(key);
      try {
        console.error(
          'AppStore: the stored document "' + key + '" could not be read (' + why + "); the page goes on without it"
        );
      } catch (e) {
        /* no console */
      }
      if (document.body) badge();
    }
    /* The outbox: when the page goes away, every document that leaves (waiting, or with its write on its way and not yet answered) is
     also kept in localStorage, so that it crosses a reload: the next start read may come before that write reaches the database (the
     new page's read and the old page's write meet the server together), or the write may die with the page (a body beyond the
     keepalive budget). One entry per key: { n, tab, t, who, base, value, via? }
       value  the document the write sends ({ v, d }), the one copy kept
       base   the version that write is based on; via: a fingerprint (fp) of the write of that key that was already on its way
       n, tab the write the entry belongs to (n grows in each page; tab names the page): only the answer of THAT write removes it
       t      when it was written; who: the signed-in person.
     At a start, an entry of this person whose key still stands at base (or holds the write of via) is read in place of the stored
     document and saved again on the key's first read. An entry leaves when: its write is answered ok, or refused for good (a 4xx but
     401, 408 and 429; a 409 means the key moved on); the server already holds it, or its key moved on, at a start; it is older than
     OUT_AGE (any person's, at a start and at every write of the outbox); the person signs out (clearOutbox). At most OUT_MAX entries
     and OUT_CHARS characters in all: the oldest leave first; an entry that does not fit is not kept, and its write leaves all the same. */
    const OUTBOX = "app-store.outbox" + (SCOPE ? "." + SCOPE : ""),
      pend = new Set(),
      /** @type {{ [key: string]: SentWrite }} */ sent =
        {}; /* sent: the body of each key's write on its way, until it is answered */
    const OUT_MAX = 20,
      OUT_CHARS = 1000000,
      OUT_AGE = 15 * 60000,
      TAB = Math.random().toString(36).slice(2, 10),
      /** @type {{ [key: string]: StoreRecord }} */ adopt =
        {}; /* adopt: key -> the entry read at start, until its write again starts */
    let wseq = 0,
      outOff = false; /* wseq: the number of this page's last write; outOff: the person signed out, the page keeps no more entry */
    /** @param {string} [name] */
    const outRead = name => {
      try {
        const o = JSON.parse(localStorage.getItem(name || OUTBOX) || "{}");
        return plain(o) ? o : {};
      } catch (e) {
        return {};
      }
    };
    /** @param {StoreRecord} o @param {string} [name] */
    const outWrite = (o, name) => {
      try {
        if (Object.keys(o).length) localStorage.setItem(name || OUTBOX, JSON.stringify(o));
        else localStorage.removeItem(name || OUTBOX);
      } catch (e) {
        /* no storage or no room: the keepalive write alone */
      }
    };
    /** @type {(e: StoreDoc) => e is StoreRecord} */
    const young = e => plain(e) && typeof e.t === "number" && Date.now() - e.t < OUT_AGE && Date.now() >= e.t - 60000;
    const prune = (/** @type {StoreRecord} */ o) => {
      for (const k of Object.keys(o)) if (!young(o[k])) delete o[k];
      return o;
    };
    /* outPut(list of [key, entry]): the entries in, within the bounds; the oldest leave first, an entry alone beyond OUT_CHARS is not kept */
    const outPut = (/** @type {[string, StoreRecord][]} */ list) => {
      if (outOff || !list.length) return;
      const o = prune(outRead());
      list.forEach(([k, e]) => {
        if (JSON.stringify({ [k]: e }).length + 2 <= OUT_CHARS) o[k] = e;
        else delete o[k];
      });
      const num = (/** @type {StoreDoc} */ e, /** @type {string} */ f) => (plain(e) ? Number(e[f]) : NaN);
      const old = Object.keys(o).sort((a, b) => num(o[a], "t") - num(o[b], "t") || num(o[a], "n") - num(o[b], "n"));
      let size = JSON.stringify(o).length;
      while (old.length && (old.length > OUT_MAX || size > OUT_CHARS)) {
        const k = old.splice(0, 1)[0];
        size -= JSON.stringify({ [k]: o[k] }).length - 1;
        delete o[k];
      }
      outWrite(o);
    };
    const outDone = (/** @type {string} */ key, /** @type {number} */ n) => {
      const o = outRead(),
        e = o[key];
      if (plain(e) && e.n === n && e.tab === TAB) {
        delete o[key];
        outWrite(o);
      }
    };
    /* canon: JSON with the keys of every object sorted, so a document reads the same whether it comes from the page or from the
     database (jsonb gives the keys back in its own order); fp: a short fingerprint of it */
    /** @type {(x: StoreDoc) => StoreDoc} */
    const sorted = x =>
      Array.isArray(x)
        ? x.map(sorted)
        : plain(x)
          ? Object.keys(x)
              .sort()
              .reduce((/** @type {StoreRecord} */ a, k) => ((a[k] = sorted(x[k])), a), {})
          : x;
    const canon = (/** @type {StoreDoc} */ x) =>
      JSON.stringify(sorted(JSON.parse(JSON.stringify(x === undefined ? null : x))));
    const fp = (/** @type {StoreDoc} */ x) => {
      const s = canon(x);
      let a = 0x811c9dc5,
        b = 0x9747b28c;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        a = Math.imul(a ^ c, 0x01000193);
        b = Math.imul(b ^ c, 0x5bd1e995);
        b ^= b >>> 15;
      }
      return (a >>> 0).toString(36) + "." + (b >>> 0).toString(36) + "." + s.length;
    };
    /* outKeep: the entry of a write that starts while the page goes away (gone: the pagehide listeners and their promise steps; a page still there runs its next task and clears it); s: the write of that key on its way; n: the write that starts */
    let gone = false;
    const kept = new Set(); /* kept: the keys whose entry this leave wrote */
    /* who: the signed-in person whose page read the state (start read 200), named as the server names the owner of a person's rows: the
     person's id ("u:"), else the e-mail in lower case ("e:"), so an id and an e-mail never stand for one another; an entry carries it, and
     only a page of that same person reads it. A page that read no state (no one signed in) keeps no entry: its writes are refused, never pending. */
    const who = () =>
      startStatus !== 200 || !me
        ? ""
        : me.userId != null && me.userId !== ""
          ? "u:" + me.userId
          : me.email
            ? "e:" + String(me.email).trim().toLowerCase()
            : "";
    /** @param {StoreDoc} value @param {string | null} base @param {number} n @param {string | null} [via] */
    const entry = (value, base, n, via) => ({
      n,
      tab: TAB,
      t: Date.now(),
      who: who(),
      base,
      value,
      ...(via ? { via } : {})
    });
    /** @param {string} key @param {StoreDoc} value @param {SentWrite | undefined} s @param {number} n */
    const outKeep = (key, value, s, n) => {
      if (!who() || outOff) return;
      kept.add(key);
      outPut([[key, entry(value, s ? s.base : key in at ? at[key] : null, n, s ? fp(JSON.parse(s.value)) : null)]]);
    };
    function outApply(/** @type {string} */ key) {
      const o = outRead(),
        e = o[key];
      if (!(key in o)) return;
      if (!young(e) || !plain(e.value) || !e.who) {
        delete o[key];
        outWrite(o);
        return;
      }
      if (e.who !== who()) return; /* another person's entry stays for that person, until it is too old */
      const now = key in stored ? canon(stored[key]) : undefined;
      if (
        now !== canon(e.value) &&
        ((key in at ? at[key] : null) === e.base || (e.via && now !== undefined && fp(stored[key]) === e.via))
      ) {
        stored[key] = e.value;
        pend.add(key);
        adopt[key] = e;
        return;
      }
      delete o[key];
      outWrite(o); /* the server holds it, or the key moved on */
    }
    /* clearOutbox(): the signed-in person's entries leave, in every scope, and this page keeps no more (the person signs out) */
    function clearOutbox() {
      outOff = true;
      const w = who();
      if (!w) return;
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const name = localStorage.key(i);
          if (!name || !/^app-store\.outbox(\.|$)/.test(name)) continue;
          const o = outRead(name);
          let hit = false;
          for (const k of Object.keys(o))
            if (!plain(o[k]) || o[k].who === w) {
              delete o[k];
              hit = true;
            }
          if (hit) outWrite(o, name);
        }
      } catch (e) {
        /* no storage */
      }
    }
    if (!OFF) {
      const o = outRead(),
        n = Object.keys(o).length;
      prune(o);
      if (Object.keys(o).length !== n) outWrite(o);
    } /* too old: any person's */
    if (!OFF && online)
      Object.keys(outRead()).forEach(k => {
        if (k in stored || !LAZY.some(p => k.startsWith(p))) outApply(k);
      }); /* a lazy key: at its load */
    /**
     * @template T
     * @overload
     * @param {string} key @param {() => T} seed @param {number | string} [version]
     * @returns {T}
     */
    /**
     * @template T
     * @overload
     * @param {string} key @param {T} seed @param {number | string} [version]
     * @returns {T}
     */
    /**
     * @template T
     * @overload
     * @param {string} key
     * @returns {T | undefined}
     */
    /**
     * @param {string} key @param {StoreDoc | (() => StoreDoc)} [seed] @param {number | string} [version]
     * @returns {StoreDoc}
     */
    function get(key, seed, version) {
      if (key in docs) return docs[key];
      const v = version == null ? 1 : version,
        s = stored[key];
      ver[key] = v;
      docs[key] = readStored(key, s, v, () => (typeof seed === "function" ? seed() : seed));
      if (pend.delete(key) && fromStore.has(key))
        saveBody(
          key,
          stored[key]
        ); /* an outbox entry read in place of the stored document: that entry, as read, saved again */
      return docs[key];
    }
    function load(/** @type {string} */ key, /** @type {number | undefined} */ version) {
      if (docs[key] != null) return Promise.resolve(docs[key]);
      if (key in stored) {
        delete docs[key];
        return Promise.resolve(get(key, null, version));
      }
      if (OFF) return Promise.resolve(null);
      if (loading[key]) return loading[key];
      const p = fetch(API + "state/" + encodeURIComponent(key) + SQ)
        .then(async r => {
          if (r.status === 404) return null;
          let j = null;
          try {
            j = await r.json();
          } catch (e) {
            /* no JSON body */
          }
          if (!r.ok || !j || !("value" in j))
            throw new Error("the document " + key + " could not be read (" + r.status + ")");
          stored[key] = j.value;
          if (j.at) at[key] = j.at;
          seen[key] = JSON.stringify(j.value);
          outApply(key);
          if (docs[key] == null) {
            delete docs[key];
            return get(key, null, version);
          }
          return docs[key];
        })
        .finally(() => {
          delete loading[key];
        });
      loading[key] = p;
      return p;
    }
    /**
     * @template T
     * @overload
     * @param {string} key @param {T} value @param {number | string} [version]
     * @returns {T}
     */
    /**
     * @param {string} key @param {StoreDoc} value @param {number | string} [version]
     * @returns {StoreDoc}
     */
    function set(key, value, version) {
      docs[key] = value;
      if (version != null || !(key in ver)) ver[key] = version == null ? 1 : version;
      save(key);
      return value;
    }
    function save(/** @type {string} */ key) {
      if (OFF || OLDER || !(key in docs)) return;
      delete OVR[key]; /* a save of the page's own list supersedes a body waiting (saveBody) */
      dirty.add(key);
      clearTimeout(timer);
      timer = setTimeout(flush, 400);
      badge();
    }
    /* One write of a key at a time: a key whose write is on its way stays in the dirty set, and leaves once that write answered, with the
     version it made (no conflict with itself). A change made meanwhile is therefore always in the dirty set, where pagehide finds it. */
    async function flush() {
      clearTimeout(timer);
      let failed = false;
      for (const key of [...dirty]) {
        if (busy.has(key)) continue;
        dirty.delete(key);
        busy.add(key);
        inflight++; /* a write on its way: flush() waiters wait for it too (the key left the dirty set before the await) */
        try {
          let r = await put(key);
          /* candidate A2: a body of saveBody that meets a newer stored version is dropped; the save goes on as any save of that key (merge, then the page's list) */
          if (r.status === 409) {
            delete OVR[key];
            await mergeIn(key, r);
            r = await put(key);
          }
          if (r.status === 409) throw new Error("the save met a newer change twice");
          /* The
           refusal is final: nothing is saved or sent again from this tab (no retry, no other key), and the badge says so with a Reload button */
          if (r.status === 426) {
            OLDER = true;
            dirty.clear();
            Object.keys(OVR).forEach(k => delete OVR[k]);
            clearTimeout(timer);
            online = false;
            lastError = OLDER_LINE();
            break;
          }
          if (!r.ok) throw new Error("the save answered " + r.status);
          delete OVR[key];
          online = true;
          lastError = null;
        } catch (e) {
          dirty.add(key);
          online = false;
          lastError = String((e instanceof Error && e.message) || e);
          failed = true;
          break;
        } finally {
          inflight--;
          busy.delete(key);
        }
      }
      badge();
      /* a failed write tries again in 5 s; a key changed while its write was on its way leaves now (the store's short wait) */
      if (failed) {
        clearTimeout(timer);
        timer = setTimeout(flush, 5000);
      } else if ([...dirty].some(k => !busy.has(k))) {
        clearTimeout(timer);
        timer = setTimeout(flush, 400);
      } else if (!inflight) {
        const w = waiters;
        waiters = [];
        w.forEach(f => f());
      } /* nothing dirty AND no write in flight */
    }
    /* One PUT with the version this page read; on success the page holds the new version. */
    /** @param {string} key @param {boolean} [last] */
    async function put(key, last) {
      /* run-chips (fourth read): for a key whose rule asks for it (rule.ids: x.needs), every item leaves with a uid: an item made without one (a need
       pushed by any path, a list read before uids) gets it here, before its first write; FRESH holds the uids given this way and at load */
      if (!OVR[key] && typeof rules[key] === "function" && rules[key].ids === true && Array.isArray(docs[key]))
        docs[key].forEach(x => {
          if (x && typeof x === "object" && !Array.isArray(x) && x[NID] == null) {
            x[NID] = uid();
            FRESH.add(x[NID]);
          }
        });
      /* last: the page is going away while a write of this key is still on its way, whose new version this page will never read: the
       newest document leaves without a base (the last writer wins). Whichever of the two reaches the database first, the newest stays:
       the older write, coming second, meets a version it did not read and changes nothing. */
      const value = OVR[key] || { v: ver[key], d: docs[key] },
        body = JSON.stringify(
          last ? { value, gen: GEN } : { value, base: key in at ? at[key] : null, gen: GEN }
        ); /* OVR: a body given by saveBody, else the page's document */
      /* keepalive lets a write outlive the page (a reload, a closed tab, a write that started a moment before); a browser takes at most
       64 KB of such bodies in flight, so a larger one, or one beyond what is left of that, leaves as a plain write */
      const ka = body.length + kaBytes < KEEPALIVE_MAX;
      if (ka) kaBytes += body.length;
      const n = ++wseq; /* this write; its answer may remove the outbox entry of this write only */
      if (adopt[key]) {
        const a = adopt[key],
          o = outRead(),
          e = o[key];
        delete adopt[key];
        if (plain(e) && e.n === a.n && e.tab === a.tab) {
          e.n = n;
          e.tab = TAB;
          outWrite(o);
        }
      } /* the entry read at start now belongs to this write */
      if (gone) outKeep(key, value, sent[key], n);
      let r;
      sent[key] = { value: JSON.stringify(value), base: key in at ? at[key] : null, ka, n };
      try {
        r = await fetch(API + "state/" + encodeURIComponent(key) + SQ, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body,
          ...(ka ? { keepalive: true } : {})
        });
      } catch (e) {
        unsure.add(key);
        throw e;
      } finally {
        if (ka) kaBytes -= body.length;
      }
      unsure.delete(key);
      if (sent[key] && sent[key].n === n) delete sent[key];
      /* answered: held (ok), moved on (409), or refused for good (any other 4xx but 401, 408 and 429): the entry of this write leaves */
      if (r.ok || (r.status >= 400 && r.status < 500 && ![401, 408, 429].includes(r.status))) outDone(key, n);
      if (r.ok) {
        let j = null;
        try {
          j = await r.json();
        } catch (e) {
          /* no JSON body */
        }
        if (j && j.at) at[key] = j.at;
        seen[key] = JSON.stringify(JSON.parse(body).value);
      }
      return r;
    }
    /* The answer 409 carries the current document: merge it into this page's copy, in place, then take its version. */
    async function mergeIn(/** @type {string} */ key, /** @type {Response} */ r) {
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        /* no JSON body */
      }
      const cur = (j && j.current) || {},
        theirs = cur.value,
        base = seen[key] ? JSON.parse(seen[key]) : undefined;
      let after = null;
      if (theirs && typeof theirs === "object" && theirs.v === ver[key]) {
        const b0 = base && base.v === ver[key] ? base.d : undefined;
        const b =
          b0 === undefined &&
          typeof rules[key] === "function" &&
          rules[key].emptyBase === true &&
          Array.isArray(theirs.d) &&
          Array.isArray(docs[key])
            ? []
            : b0;
        if (typeof rules[key] === "function")
          try {
            after = rules[key](b, docs[key], theirs.d);
          } catch (e) {
            after = null;
          } /* two-tabs: the rule of the key first */
        const merged = merge(b, JSON.parse(JSON.stringify(docs[key])), theirs.d);
        docs[key] = place(docs[key], merged);
      }
      if (cur.at) at[key] = cur.at;
      else delete at[key];
      if (theirs != null) seen[key] = JSON.stringify(theirs);
      else delete seen[key];
      if (typeof after === "function")
        try {
          after();
        } catch (e) {
          /* the page's own drawing */
        }
    }
    /* two-tabs: rule(key, fn), the one hook a screen has on a merge. Before the three-way merge of that key, fn(base, mine, theirs)
     may change base (this page's private copy of what it read) and mine (this page's document) so that the merge keeps, on the fields fn decides,
     the side it chooses; it may return a function, called once the merged document is in place (to tell the person and draw again). The merge of
     every other field and every other key is unchanged. */
    /**
     * @template T
     * @overload
     * @param {string} key @param {(base: T, mine: T, theirs: T) => (() => void) | null | undefined} [fn]
     * @returns {void}
     */
    /**
     * @param {string} key @param {MergeRule} [fn]
     * @returns {void}
     */
    function rule(key, fn) {
      if (typeof fn === "function") rules[key] = fn;
      else delete rules[key];
    }
    /** @type {(o: StoreDoc) => o is StoreRecord | StoreList} */
    const isObj = o => o !== null && typeof o === "object",
      same = (/** @type {StoreDoc} */ a, /** @type {StoreDoc} */ b) => JSON.stringify(a) === JSON.stringify(b);
    const idOf = (/** @type {StoreDoc} */ e) =>
      isObj(e) && !Array.isArray(e)
        ? e.id != null
          ? "i:" + e.id
          : typeof e.key === "string"
            ? "k:" + e.key
            : null
        : null;
    const records = (/** @type {StoreDoc[]} */ ...as) => {
      const all = as.filter(a => Array.isArray(a) && a.length);
      return all.length > 0 && all.every(a => Array.isArray(a) && a.every(e => idOf(e) != null));
    };
    /* Three-way merge: base (what this page read, or undefined), mine (this page now), theirs (the database now). */
    /** @param {StoreDoc} base @param {StoreDoc} mine @param {StoreDoc} theirs @returns {StoreDoc} */
    function merge(base, mine, theirs) {
      if (base !== undefined && same(mine, base)) return theirs;
      if (base !== undefined && same(theirs, base)) return mine;
      if (same(mine, theirs)) return mine;
      /** @returns {[true, StoreDoc] | [false]} */
      const field = (
        /** @type {string | null} */ k,
        /** @type {StoreDoc} */ b,
        /** @type {StoreDoc} */ m,
        /** @type {StoreDoc} */ t,
        /** @type {boolean} */ inB,
        /** @type {boolean} */ inM,
        /** @type {boolean} */ inT
      ) => {
        if (!inM)
          return inB && !same(t, b)
            ? [true, t]
            : inB
              ? [false]
              : [true, t]; /* this page removed it: gone unless the other page changed it */
        if (!inT)
          return inB && !same(m, b)
            ? [true, m]
            : inB
              ? [false]
              : [true, m]; /* the other page removed it: gone unless this page changed it */
        return [true, merge(inB ? b : undefined, m, t)];
      };
      if (Array.isArray(mine) && Array.isArray(theirs)) {
        if (records(base, mine, theirs)) {
          const B = new Map((Array.isArray(base) ? base : []).map(e => [idOf(e), e])),
            M = new Map(mine.map(e => [idOf(e), e])),
            T = new Map(theirs.map(e => [idOf(e), e]));
          const out = [];
          for (const id of [...T.keys(), ...[...M.keys()].filter(k => !T.has(k))]) {
            const r = field(id, B.get(id), M.get(id), T.get(id), B.has(id), M.has(id), T.has(id));
            if (r[0]) out.push(r[1]);
          }
          return out;
        }
        if (!Array.isArray(base)) {
          const out = [];
          for (let i = 0; i < Math.max(mine.length, theirs.length); i++)
            out.push(
              i < mine.length && i < theirs.length
                ? merge(undefined, mine[i], theirs[i])
                : i < mine.length
                  ? mine[i]
                  : theirs[i]
            );
          return out;
        } /* no common copy: by place */
        const n = base.length;
        if (mine.length < n) return [...mine, ...theirs.slice(n)];
        if (theirs.length < n) return [...theirs, ...mine.slice(n)];
        const out = [];
        for (let i = 0; i < Math.max(mine.length, theirs.length, n); i++)
          if (i < n) out.push(merge(base[i], mine[i], theirs[i]));
        return [...out, ...theirs.slice(n), ...mine.slice(n)];
      }
      if (isObj(mine) && isObj(theirs) && !Array.isArray(mine) && !Array.isArray(theirs)) {
        const /** @type {StoreRecord} */ b = isObj(base) && !Array.isArray(base) ? base : {},
          /** @type {StoreRecord} */ out = {};
        for (const k of [...new Set([...Object.keys(theirs), ...Object.keys(mine)])]) {
          const r = field(k, b[k], mine[k], theirs[k], k in b, k in mine, k in theirs);
          if (r[0]) out[k] = r[1];
        }
        return out;
      }
      return mine;
    }
    /* uid() makes one. keepById(base, mine, theirs, idOf) -> { merged, map, added }: the merge of a list by id ONLY. The stored
     list (theirs) keeps its order and loses nothing; a page item whose id the store holds lands on it (its changed fields, a rename included);
     a page item whose id the store no longer holds but its base held was removed outside: dropped (map null); any other page item (an id in
     neither, or no id) is new and goes at the end. A base item missing from the page (a removal by the page) is not applied. map: each place of
     the page's list -> its place in merged, or null; added: the places of the page's new items. No content, key, place or twin match. */
    const FRESH = new Set();
    /* candidate A2: saveBody(key, value) saves a GIVEN body { v, d } for that key instead of the page's document, through the same
     flush, put, base version, generation, 426 and retry as any save of the key; a 409 drops the body and the save goes on as any save (merge, then the
     page's list); a save(key) of the page supersedes it. readCopy(key): the document of that key AS READ at load (before any code of the page touched
     it), or null when none was read or its version is not the page's. The one-time uid step of data.js uses both: it saves the list as read plus uids. */
    /** @type {{ [key: string]: StoreDoc }} */
    const OVR = {};
    function saveBody(/** @type {string} */ key, /** @type {StoreDoc} */ value) {
      if (OFF || OLDER || !(key in docs) || !value || typeof value !== "object") return;
      OVR[key] = JSON.parse(JSON.stringify(value));
      dirty.add(key);
      clearTimeout(timer);
      timer = setTimeout(flush, 400);
      badge();
    }
    const readCopy = (/** @type {string} */ key) => {
      if (!(key in seen)) return null;
      let v = null;
      try {
        v = JSON.parse(seen[key]);
      } catch (e) {
        return null;
      }
      return v && typeof v === "object" && v.v === ver[key] ? v : null;
    };
    const GEN = 2; /* the generation of this code, sent with every save; server/app/routes/v3/state.mjs MIN_GEN changes with it */
    let OLDER = false;
    const OLDER_LINE = () =>
      "This tab runs an older " + ((APPBRAND && APPBRAND.name) || "app") + ". Reload to keep working.";
    const NID = "uid",
      uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
    /**
     * @template T
     * @overload
     * @param {T[]} base @param {T[]} mine @param {T[]} theirs @param {(x: T) => string | number | null} idOf
     * @returns {{ merged: T[], map: Map<number, number | null>, added: Set<number> }}
     */
    /**
     * @param {StoreDoc[] | null | undefined} base @param {StoreDoc[]} mine @param {StoreDoc[]} theirs
     * @param {(x: StoreDoc) => string | number | null} idOf
     * @returns {KeptById}
     */
    function keepById(base, mine, theirs, idOf) {
      const B = new Map(),
        T = new Map(),
        merged = theirs.slice(),
        map = new Map(),
        added = new Set(),
        id = (/** @type {StoreDoc} */ x) => {
          try {
            const k = idOf(x);
            return k == null ? null : String(k);
          } catch (e) {
            return null;
          }
        };
      (base || []).forEach((x, i) => {
        const k = id(x);
        if (k != null && !B.has(k)) B.set(k, i);
      });
      theirs.forEach((x, j) => {
        const k = id(x);
        if (k != null && !T.has(k)) T.set(k, j);
      });
      mine.forEach((m, i) => {
        const k = id(m);
        if (k != null && T.has(k)) {
          const j = T.get(k);
          merged[j] = merge(B.has(k) ? base?.[B.get(k)] : undefined, m, theirs[j]);
          map.set(i, j);
          return;
        }
        if (k != null && B.has(k)) {
          map.set(i, null);
          return;
        }
        map.set(i, merged.length);
        added.add(i);
        merged.push(m);
      });
      return { merged, map, added };
    }
    /* Puts src into dst without changing dst's identity (screens hold references to the documents and their records). */
    /** @param {StoreDoc} dst @param {StoreDoc} src @returns {StoreDoc} */
    function place(dst, src) {
      if (Array.isArray(dst) && Array.isArray(src)) {
        const rec = records(dst, src),
          by = new Map(rec ? dst.map(e => [idOf(e), e]) : []);
        const out = src.map((e, i) => {
          const o = rec ? by.get(idOf(e)) : dst[i];
          return isObj(o) && isObj(e) && Array.isArray(o) === Array.isArray(e) ? place(o, e) : e;
        });
        dst.length = 0;
        out.forEach(e => dst.push(e));
        return dst;
      }
      if (isObj(dst) && isObj(src) && !Array.isArray(dst) && !Array.isArray(src)) {
        for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
        for (const k of Object.keys(src))
          dst[k] =
            isObj(dst[k]) && isObj(src[k]) && Array.isArray(dst[k]) === Array.isArray(src[k])
              ? place(dst[k], src[k])
              : src[k];
        return dst;
      }
      return src;
    }
    /* A small mark at the bottom left, only when a change could not be saved. */
    function badge() {
      if (OFF || !document.body) return;
      let el = document.getElementById("app-store-badge");
      if (OLDER) {
        let o = document.getElementById("app-store-badge");
        if (!o) {
          o = document.createElement("div");
          o.id = "app-store-badge";
          document.body.appendChild(o);
        }
        o.style.cssText =
          "position:fixed;left:12px;bottom:12px;z-index:9999;font:500 12px/1.3 Inter,system-ui,sans-serif;background:#111827;color:#fff;border-radius:8px;padding:6px 6px 6px 10px;box-shadow:0 4px 14px rgba(0,0,0,.18);display:flex;align-items:center;gap:10px";
        if (o.dataset.older !== "1") {
          o.dataset.older = "1";
          o.setAttribute("role", "alert");
          o.textContent = "";
          const t = document.createElement("span");
          t.textContent = OLDER_LINE();
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = "Reload";
          b.style.cssText =
            "font:600 12px/1 Inter,system-ui,sans-serif;background:#fff;color:#111827;border:0;border-radius:6px;padding:5px 9px;cursor:pointer";
          b.addEventListener("click", () => location.reload());
          o.appendChild(t);
          o.appendChild(b);
        }
        return;
      }
      /* the page in its real mode (data.js, O01MODE) that could not read the app's data, or a stored document it could not read */
      const M = O01MODE,
        unread = !!(M && M.mode === "real" && M.unread) || unreadable.length > 0;
      /* only the CRM's mode answer failed and the app's own documents were read: the line says that, not "the app's data" */
      const crmOnly = unread && unreadable.length === 0 && !!(M && M.part === "crm");
      /* no person signed in (401): no sample is shown and nothing failed, so no line (the Welcome page is the first script's work) */
      const bad = (!online && (dirty.size > 0 || (lastError && startStatus !== 401))) || unread;
      if (!bad) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement("div");
        el.id = "app-store-badge";
        el.style.cssText =
          "position:fixed;left:12px;bottom:12px;z-index:9999;font:500 12px/1.3 Inter,system-ui,sans-serif;background:#111827;color:#fff;border-radius:8px;padding:6px 10px;box-shadow:0 4px 14px rgba(0,0,0,.18)";
        document.body.appendChild(el);
      }
      el.setAttribute("role", "status");
      el.dataset.storeLine = unread ? "unread" : dirty.size ? "unsaved" : "sample";
      el.textContent = dirty.size
        ? "Not saved yet. " + ((APPBRAND && APPBRAND.name) || "The app") + " tries again."
        : crmOnly
          ? "The CRM's state could not be read. Your own data is shown."
          : unread
            ? "The app's data could not be read."
            : "Shown from the sample data: the database did not answer.";
    }
    async function ai(/** @type {string} */ name, /** @type {object} */ body) {
      const r = await fetch(API + "ai/" + encodeURIComponent(name), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {})
      });
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        /* no JSON body */
      }
      if (!r.ok) throw new Error((j && j.error && (j.error.message || j.error.code)) || "the AI answered " + r.status);
      return j;
    }
    /* J10.9: a save still waiting (the 0.4 s grouping) when the page goes away (a reload, a closed tab) was lost: flush() sent one key, awaited
     it, and the page was gone before the next; that write itself was cut ("aborted" in the server log). Now every waiting key leaves at once,
     with keepalive; a key whose write is still on its way, or whose last write got no answer (unsure), leaves too (put, last). A write that fails stays waiting, for this page if it
     comes back (back and forward cache). Each of these documents, and each write still on its way, is kept in the outbox first (above). */
    const sendAll = () => {
      if (OFF || OLDER) return;
      const ks = [...dirty],
        fly = Object.keys(sent).filter(k => !dirty.has(k) && !kept.has(k));
      if (fly.length && who())
        outPut(
          fly.map(k => [k, entry(JSON.parse(sent[k].value), sent[k].base, sent[k].n)])
        ); /* the waiting keys: put, below */
      if (!ks.length) return;
      clearTimeout(timer);
      dirty.clear();
      ks.forEach(k => {
        const last = busy.has(k) || unsure.has(k);
        inflight++;
        busy.add(k);
        put(k, last)
          .then(
            r => {
              if (!r.ok) dirty.add(k);
            },
            () => dirty.add(k)
          )
          .then(() => {
            inflight--;
            if (!last) busy.delete(k);
          });
      });
    };
    /* onLeave(fn) -> off(): fn runs when the page goes away, before the waiting writes leave. A change fn starts (in a promise
     chain, with no request) is made before sendAll: the browser runs every promise step between two listeners of one event. */
    const leaving = new Set();
    const onLeave = (/** @type {() => void} */ fn) => {
      leaving.add(fn);
      return () => leaving.delete(fn);
    };
    window.addEventListener("pagehide", () => {
      gone = true;
      setTimeout(() => {
        gone = false;
        kept.clear();
      }, 0);
      [...leaving].forEach(f => {
        leaving.delete(f);
        try {
          f();
        } catch (e) {
          /* the page's own step */
        }
      });
    });
    window.addEventListener("pagehide", sendAll);
    window.addEventListener("pageshow", () => {
      gone = false;
      kept.clear();
      if (dirty.size) {
        clearTimeout(timer);
        timer = setTimeout(flush, 400);
      }
    });
    AppStore = {
      startStatus: () => startStatus,
      listOf,
      unreadable: () => unreadable.slice(),
      showLine: badge /* main.js, once the page's mode is known */,
      fromStore: key => fromStore.has(key),
      get,
      set,
      save,
      load,
      flush: () =>
        new Promise(res => {
          if (!dirty.size && !inflight) return res();
          waiters.push(res);
          if (dirty.size) flush();
        }),
      ai,
      me: () => me,
      online: () => online,
      error: () => lastError,
      off: OFF,
      scope: SCOPE,
      merge,
      keepById,
      NID,
      uid,
      fresh: () => FRESH,
      gen: GEN,
      older: () => OLDER,
      saveBody,
      readCopy,
      rule,
      onLeave,
      clearOutbox,
      has: key => Object.hasOwn(stored, key) || Object.hasOwn(docs, key),
      keys: () => Object.keys(docs)
    };
    /* The shared data of the kit (people, need, criteria, home figures) is one stored document. */
    if (shared.DATA) shared.DATA = get("data", shared.DATA, DATA_VERSION || 1);
  })();
}
