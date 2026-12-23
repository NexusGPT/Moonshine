/* Moonshine: Connections (docs/surfaces/connections.md: layout "2 What needs you first", style "C With a map strip";
   the picked page is design/connections/index.html, style C).
   One card per connector of the settings file, from GET /api/v3/connections (cards: kind, kindWords, name, label, state, reason,
   source, last4, testedAt, can, noAccount). A strip of tiles on top, one per kind with its state; "Needs attention" (a connector that waits
   for its key or failed: a full card with its key box, Test and its own Connect window); "Connected", one line per connector, a
   click opens its card in place; "Switched off" (a connector named off); on the right "What works now", "Today" and "History" (from the cards' own last test and key).
   A key typed here is read from its field at the click, sent once to POST /api/v3/connections/<kind>/<name>/test and dropped: it
   is never kept in this page, never logged; a kept key shows only its last 4 characters. "Connect" opens the connector's own
   window (/connectors/<kind>/<name>/connect-window.js) in the kit's pop-up frame (public/app/_kit/connect-kit.js).
   A connector is named only by its kind, its name in the settings and the label the connector declares.
   With ?nostore=1 (the pages' own sample mode) no server is asked: the cards are an invented sample and the head says so.

   O01CONN stays as the other screens read it (Inbox, Sequences, Team): accounts(), live(kind), refresh(), and the
   "o01conn" event after each answer. */
/** @import { App, Screen } from "../../../src/screen-types.ts" */
/** @typedef {{ kind: string, kindWords?: string, name: string, label?: string, state: string, reason?: string | null, source: string | null, last4: string | null, testedAt?: string | null, typedAt?: string | null, downAt?: string | null, can: string[], noAccount?: boolean }} Card */
/** @typedef {{ kind: string, state: string, real: boolean, paused: boolean, lim: number[], rules: { spread: boolean, wait: boolean }, reason?: string, downAt?: string }} Account */
/** @typedef {{ at: string, id: string | null, kind?: string, name?: string, ev: string, t?: string, ok?: boolean, reason?: string }} LogLine */
/** @typedef {{ accounts: { [id: string]: Account }, log: LogLine[], range: string, team: string }} Doc */
/** @typedef {{ id: string, kind: string, state: string, paused: boolean, sample: boolean, live: boolean, reason?: string | null, account?: string | null, label?: string | null, since?: string | null, cap?: number | null, lim: number[], rules: { spread: boolean, wait: boolean } }} AccountRow */
/** @typedef {{ read?: number | string, written?: number | string, failed?: number | string }} Counted */
/** @typedef {{ [object: string]: Counted | string | undefined }} Per */
/** @typedef {Per & { objects?: Per }} Progress */
/** @typedef {{ progress?: Progress, state?: string, endedAt?: string, ended_at?: string }} Run */
/** @typedef {{ memberId?: string, id?: string, name?: string, access?: string, inviteEndsAt?: string | null }} TeamLine */
/** @typedef {{ state: string, sample?: boolean, product?: string, stoppedAt?: string }} MeData */
/** @typedef {{ network?: boolean, email?: boolean }} MemberAccounts */
/** @typedef {{ ok?: boolean, state?: string, last4?: string, reason?: string, started?: boolean, available?: boolean, connected?: boolean, account?: string, since?: string, live?: boolean, cap?: number | string, cards?: Card[], me?: { admin?: boolean, reason?: string } | null, run?: Run | null, last?: Run, counts?: { [object: string]: number }, data?: { members?: TeamLine[], viewer?: { memberId?: string } | null } & MeData, members?: { [id: string]: MemberAccounts }, error?: { message?: string, field?: string, code?: string }, changes?: { field: string, after?: { url?: string, expiresAt?: string } }[] }} Body */
/** @typedef {{ busy: boolean, line: string, rows: [string, number, number, number][] | null, counts?: [string, number][] }} CopyState */
/** @typedef {{ open(mod: unknown, opts: { kind: string, name: string, state: { state: string, last4: string | null }, brand: unknown, done(a: { result?: string, reason?: string } | undefined): void }): { close?(): void } }} ConnectKitApi */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE } from "./words.js";
import { O01X } from "./data.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { connectorPick } from "./connector-pick.js";

/** @type {{ refresh(): Promise<AccountRow[]>, accounts(): AccountRow[], live(kind: string): boolean }} */
export let O01CONN;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (
      /** @type {string} */ id,
      /** @type {Omit<Screen, "states"> & Partial<Pick<Screen, "states">>} */ def
    ) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };

    /* ---------- the accounts other screens read (O01CONN), unchanged in what they answer ---------- */
    const ST = AppStore;
    /* a person's own accounts (li: messaging, pd: people search) start not connected; the sample of ?nostore=1 draws messaging connected */
    /** @returns {Doc} */
    const SEED = () => ({
      accounts: {
        li: {
          kind: "linkedin",
          state: ST && !ST.off ? "off" : "ok",
          real: false,
          paused: false,
          lim: [80, 150, 150],
          rules: { spread: true, wait: true }
        },
        ol: {
          kind: "outlook",
          state: "ok",
          real: false,
          paused: false,
          lim: [300, 0, 0],
          rules: { spread: true, wait: true }
        },
        bd: {
          kind: "crm",
          state: "ok",
          real: false,
          paused: false,
          lim: [5000, 0, 0],
          rules: { spread: true, wait: true }
        },
        pd: {
          kind: "people",
          state: "off",
          real: false,
          paused: false,
          lim: [50, 0, 0],
          rules: { spread: true, wait: true }
        }
      },
      log: [],
      range: "7 days",
      team: ""
    });
    /** @type {Doc} */
    const CD = ST ? ST.get("x.connections", SEED, 1) : SEED();
    O01CONN = {
      /* state: ok, fresh, fixed (connected), off (not connected), down (stopped); live: connected for real; sample: true while the account is the drawing.
       refresh(): asks the servers once (never with nostore=1) and resolves when the answers are in; a "o01conn" event fires on window after each answer. */
      /* the server serves no per-vendor account route (the messaging connector stands behind it): the people search's status and the
       member's own network account (their connection row, read as the card "Your ... account" reads it) are asked */
      refresh: () =>
        Promise.all([
          !PS.asked && !OFFLINE ? ((PS.asked = true), psStatus()) : 0,
          !ME.d && !OFFLINE ? loadMe() : 0
        ]).then(() => O01CONN.accounts()),
      accounts: () =>
        Object.keys(CD.accounts).map(id =>
          id === "bd" && isReal()
            ? {
                id,
                kind: "crm",
                state: BD().available ? "ok" : "off",
                paused: !!CD.accounts.bd.paused,
                sample: false,
                live: BD().available,
                reason: BD().available ? null : BD().reason,
                lim: CD.accounts.bd.lim.slice(),
                rules: { ...CD.accounts.bd.rules }
              }
            : id === "li" && !OFFLINE && ME.d
              ? {
                  id,
                  kind: "linkedin",
                  state: ME.d.state === "connected" ? "ok" : ME.d.state === "not connected" ? "off" : "down",
                  paused: !!CD.accounts.li.paused,
                  sample: !!ME.d.sample,
                  live: meLive(),
                  account: null,
                  label: meLive() ? `${APPSERVICE.networkHead} account connected` : null,
                  since: null,
                  lim: CD.accounts.li.lim.slice(),
                  rules: { ...CD.accounts.li.rules }
                }
              : id === "pd" && !OFFLINE && PS.answered
                ? {
                    id,
                    kind: "people",
                    state: PS.live ? "ok" : "off",
                    paused: !!CD.accounts.pd.paused,
                    sample: false,
                    live: PS.live,
                    cap: PS.cap,
                    lim: CD.accounts.pd.lim.slice(),
                    rules: { ...CD.accounts.pd.rules }
                  }
                : olReal(id)
                  ? {
                      id,
                      kind: "outlook",
                      state: OL.connected ? "ok" : "off",
                      paused: false,
                      sample: false,
                      live: OL.connected,
                      account: OL.account,
                      since: OL.since,
                      lim: CD.accounts.ol.lim.slice(),
                      rules: { ...CD.accounts.ol.rules }
                    }
                  : {
                      id,
                      kind: CD.accounts[id].kind,
                      state: CD.accounts[id].state,
                      paused: !!CD.accounts[id].paused,
                      sample: !CD.accounts[id].real,
                      live:
                        CD.accounts[id].real === true &&
                        !CD.accounts[id].paused &&
                        CD.accounts[id].state !== "off" &&
                        CD.accounts[id].state !== "down",
                      lim: CD.accounts[id].lim.slice(),
                      rules: { ...CD.accounts[id].rules }
                    }
        ),
      /* the network account: the member's own row whenever the server answered; the drawing only when it did not */
      live: (/** @type {string} */ kind) =>
        kind === "linkedin" && !OFFLINE && ME.d
          ? meLive()
          : (kind === "crm" && isReal() && BD().available) ||
            (kind === "outlook" && !OFFLINE && OL.connected) ||
            (kind === "people" && !OFFLINE && PS.live) ||
            Object.values(CD.accounts).some(
              a => a.kind === kind && a.real === true && !a.paused && a.state !== "off" && a.state !== "down"
            )
    };
    const XX = () => O01X || (typeof shared.O01 === "function" && APP ? shared.O01(APP) : null);
    const isReal = () => {
      const x = XX();
      return !!(x && x.crm && x.crm.mode === "real");
    };
    /** @type {{ init: boolean, available: boolean, reason: string | null, at: Date | null }} */
    const BDS = { init: false, available: false, reason: null, at: null };
    const BD = () => {
      if (!BDS.init) {
        const b = (XX() || {}).crm || {};
        BDS.init = true;
        BDS.available = b.available === true;
        BDS.reason = b.reason || null;
        BDS.at = new Date();
      }
      return BDS;
    };
    const OFFLINE = !ST || ST.off,
      OLAPI = "/api/v3/outlook/";
    /** @type {{ connected: boolean, account: string | null, since: string | null, asked: boolean }} */
    const OL = { connected: false, account: null, since: null, asked: false };
    const told = () => {
      try {
        window.dispatchEvent(new CustomEvent("o01conn"));
      } catch (e) {
        console.info("[app connections] event: " + e);
      }
    };
    /** @returns {Promise<Body>} */
    async function getJson(/** @type {string} */ url) {
      const r = await fetch(url, { method: "GET" });
      /** @type {Body | null} */
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        j = null;
      }
      if (!r.ok) throw new Error((j && j.error && j.error.message) || url + " answered " + r.status);
      if (!j || typeof j !== "object") throw new Error(url + " answered with no readable data");
      return j;
    }
    function olStatus() {
      if (OFFLINE) return Promise.resolve();
      return getJson(OLAPI + "status")
        .then(j => {
          OL.connected = j.connected === true;
          OL.account = OL.connected ? String(j.account || "") : null;
          OL.since = OL.connected ? j.since || null : null;
          told();
        })
        .catch(e => {
          console.info("[app connections] e-mail status: " + ((e && e.message) || e));
          told();
        });
    }
    const olReal = (/** @type {string} */ id) => id === "ol" && !OFFLINE;
    /* the paid people search: GET /api/v3/people-search/status -> { live, cap }, no vendor call. Never with nostore=1. */
    /** @type {{ asked: boolean, answered: boolean, live: boolean, cap: number | null }} */
    const PS = { asked: false, answered: false, live: false, cap: null };
    function psStatus() {
      if (OFFLINE) return Promise.resolve();
      return fetch("/api/v3/people-search/status")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (j && typeof j.live === "boolean") {
            PS.answered = true;
            told();
          }
          if (j && j.live === true) {
            PS.live = true;
            PS.cap = Number.isFinite(+j.cap) && +j.cap > 0 ? +j.cap : null;
            told();
          }
        })
        .catch(e => console.info("[app connections] people search status: " + ((e && e.message) || e)));
    }
    /* the network account of a person: the member's own connection row (the card "Your ... account" below reads it, ME) */
    const meOn = () => !!(ME.d && !ME.d.sample && ME.d.state === "connected");
    const meLive = () => meOn() && !CD.accounts.li.paused;

    /* ---------- the Connections page ---------- */
    const API = "/api/v3/connections";
    /* the kinds, in the order of the settings file (server/connectors/kinds.ts), each with its icon and the short name of its tile */
    /** @type {{ [kind: string]: [string, string] }} */
    const KINDS = {
      "crm": ["database", "CRM"],
      "people-search": ["search", "People search"],
      "messaging": ["send", "Messaging"],
      "ai-steps": ["sparkles", "AI steps"],
      "file-reading": ["file-text", "File reading"],
      "typing-suggestions": ["text-cursor-input", "Typing help"],
      "company-logos": ["image", "Company logos"],
      "sign-in": ["key-round", "Sign-in"],
      "scheduled-jobs": ["clock", "Scheduled jobs"],
      "email": ["mail", "E-mail"]
    };
    const icOf = (/** @type {string} */ k) => (KINDS[k] || ["plug"])[0],
      shortOf = (/** @type {Card} */ c) => (KINDS[c.kind] || [null, c.kindWords || c.kind])[1];
    /* A server message may name a setting, a file or an address: the page never shows those. The detail goes to the console only. */
    const SECRETY = /[A-Z][A-Z0-9]*_[A-Z0-9_]+|https?:\/\/|~\/|\.key\b|\/[\w.-]+\/[\w.-]+|environment variable/i;
    function safeMsg(/** @type {unknown} */ m, /** @type {string} */ fallback) {
      const t = String(m || "").trim();
      if (!t || SECRETY.test(t)) {
        if (t) console.info("[app connections] " + t);
        return fallback;
      }
      return t;
    }
    const cap1 = (/** @type {string | null | undefined} */ s) => {
      const t = String(s || "");
      return t ? t[0].toUpperCase() + t.slice(1) : t;
    };
    const keyOf = (/** @type {Card} */ c) => c.kind + "/" + c.name;
    /* A person's own accounts in x.connections, the signed-in person's own document (the state route keeps one per person and
     answers only the caller's: routes/v3/state.ts PERSONAL): messaging (li) and the people search (pd). Their card says the account's own state
     over the connector's: "off" is not connected until the person connects it in the connector's window or a test passes.
     A card with noAccount (the sample people search, the dry run: no outside account) has no own account: the server's state stands. */
    /** @type {{ [kind: string]: string }} */
    const OWN = { "messaging": "li", "people-search": "pd" };
    /* the live document of x.connections, read at each use: the store may hand a newer copy after this file loaded */
    /** @returns {Doc} */
    const doc = () => {
      const d = ST && !OFFLINE ? ST.get("x.connections", SEED, 1) : CD;
      if (!d.accounts) d.accounts = SEED().accounts;
      return d;
    };
    const ownOf = (/** @type {Card} */ c) => (!c.noAccount && OWN[c.kind] && doc().accounts[OWN[c.kind]]) || null;
    /* The hourly check writes into x.connections: accounts.<id>.state "down" with .reason and .downAt when an account stops, and one
     line per check in log: { at, id, ev: "check", ok } (ev "stop" when it stops). An own account that stopped is "stopped". */
    /* the messaging connector's own account is the member's network account: its connection row connected (meOn), it is not "off" */
    /** @returns {Card} */
    const view = (/** @type {Card} */ c) => {
      const a = ownOf(c);
      if (a && a.state === "down")
        return {
          ...c,
          state: "stopped",
          reason: a.reason || "the hourly check could not reach the account",
          downAt: a.downAt || null
        };
      return a && a.state === "off" && c.state === "connected" && !(c.kind === "messaging" && meOn())
        ? { ...c, state: "not connected" }
        : c;
    };
    /* what waits while an own account is stopped */
    /** @type {{ [kind: string]: string[] }} */
    const WAITS = { "messaging": ["Messages", "Replies"], "people-search": ["Searches"] };
    const cardsNow = () => (N.cards || []).map(view);
    function logOwn(/** @type {Card} */ c, /** @type {string} */ ev, /** @type {string} */ t) {
      const D = doc();
      D.log = Array.isArray(D.log) ? D.log : [];
      D.log.unshift({ at: new Date().toISOString(), id: OWN[c.kind] || null, kind: c.kind, name: c.name, ev, t });
      D.log.length = Math.min(D.log.length, 400);
    }
    /* a passed test or Connect of an own account connects it; every test is one line of the log; saved in x.connections */
    function keepOwn(/** @type {Card} */ c, /** @type {boolean} */ ok, /** @type {string} */ how) {
      const a = ownOf(c);
      if (a && ok && a.state === "down") {
        a.state = "ok";
        delete a.reason;
        logOwn(c, "repair", `Repaired: ${c.kindWords || c.kind}`);
      }
      if (a && ok) a.state = "ok";
      logOwn(
        c,
        how,
        `${cap1(c.kindWords || c.kind)} ${how === "connect" ? "connected" : "tested"}: ${ok ? "connected" : "failed"}`
      );
      /* written at once: the screen says connected only once x.connections holds it */
      if (!ST || OFFLINE) return Promise.resolve();
      ST.save("x.connections");
      return ST.flush().catch(e => console.info("[app connections] save: " + ((e && e.message) || e)));
    }
    const PHONE = () => !!(typeof window.matchMedia === "function" && matchMedia("(max-width:760px)").matches);
    /* the top bar's History (a phone) does what the page's own History does */
    document.addEventListener("click", e => {
      const p = e.target instanceof Element ? e.target.closest("[data-cx-px]") : null;
      if (!(p instanceof HTMLElement)) return;
      const b = document.querySelector(`#view [data-cx-${p.dataset.cxPx}]`);
      if (b instanceof HTMLElement) b.click();
    });
    /* the window crosses 760 px: the top bar is drawn again, with or without the phone's History */
    if (typeof window.matchMedia === "function")
      matchMedia("(max-width:760px)").addEventListener("change", () => {
        if (document.body.dataset.cur === "o01-connections" && APP && APP.redraw) APP.redraw();
      });
    /** @type {{ cards: Card[] | null, me: { admin?: boolean, reason?: string } | null, err: string, busy: { [key: string]: string | null }, msg: { [key: string]: { ok: boolean, t: string } | null }, open: string | null, ev: number | null, all: { done: number, of: number } | null, copy: CopyState | null, asked: boolean, tab: string, top?: number, keep?: boolean, win?: string | null, rep?: { k: string, step: number, res: { ok: boolean, t: string } | null } | null, heatOf?: string, copyAsked?: boolean }} */
    const N = {
      cards: null,
      me: null,
      err: "",
      busy: {},
      msg: {},
      open: null,
      ev: null,
      all: null,
      copy: null,
      asked: false,
      tab: "connectors"
    };
    /**
     * the sample of ?nostore=1, as the picked page draws it
     * @param {string} kind
     * @param {string} kindWords
     * @param {string} name
     * @param {string} label
     * @param {string} state
     * @param {string[]} can
     * @param {{ noAccount?: boolean }} [more]
     * @returns {Card}
     */
    const card0 = (kind, kindWords, name, label, state, can, more = {}) => ({
      kind,
      kindWords,
      name,
      label,
      state,
      source: null,
      last4: null,
      can,
      ...more
    });
    const SAMPLE = () => [
      card0("crm", "CRM", "sample", "Invented CRM of the sample agency", "waits for its key", ["test"]),
      card0("people-search", "people search", "sample", "Invented people", "connected", ["test"], { noAccount: true }),
      card0("messaging", "messaging", "dry-run", "Sends nothing: every message is a dry run", "connected", ["test"], {
        noAccount: true
      }),
      card0("file-reading", "file reading", "builtin", "Reads PDF and Word files", "connected", ["test"]),
      card0("typing-suggestions", "typing suggestions", "off", "No typing suggestions", "switched off", []),
      card0("company-logos", "company logos", "site", "Reads a company's own site", "connected", ["test"]),
      card0("sign-in", "sign-in", "local", "Accounts of this app", "connected", []),
      card0("scheduled-jobs", "scheduled jobs", "timer", "Runs the nightly jobs", "connected", []),
      card0("ai-steps", "AI steps", "canned", "Sample answers: no AI is connected", "connected", []),
      card0("email", "e-mail", "off", "No e-mail: the app sends none", "switched off", [])
    ];
    const redraw = () => {
      const K = APP;
      if (K && document.querySelector(".scr.v-o01-connections")) {
        const r = document.querySelector("#view .scr");
        N.top = r ? r.scrollTop : 0;
        N.keep = true;
        K.redraw();
      }
    };
    const PICK = connectorPick({ redraw, reload: () => location.reload(), say: safeMsg });
    function load() {
      if (OFFLINE) {
        N.cards = N.cards || SAMPLE();
        N.me = { admin: true };
        return Promise.resolve();
      }
      return PICK.with(getJson(API))
        .then(j => {
          N.cards = Array.isArray(j.cards) ? j.cards : [];
          N.me = j.me || null;
          N.err = "";
        })
        .catch(e => {
          N.err = safeMsg(e && e.message, "The connections could not be read. Try again in a moment.");
          if (!N.cards) N.cards = [];
        })
        .then(redraw);
    }
    /**
     * @param {string} url
     * @param {{ [field: string]: string | undefined }} [body]
     * @param {{ [header: string]: string }} [extra]
     * @returns {Promise<{ status: number, j: Body | null }>}
     */
    async function post(url, body, extra) {
      let r;
      try {
        r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", ...(extra || {}) },
          body: JSON.stringify(body || {})
        });
      } catch (e) {
        return { status: 0, j: null };
      }
      return { status: r.status, j: await r.json().catch(() => null) };
    }
    const why = (/** @type {{ status: number, j: Body | null }} */ r, /** @type {string} */ fb) =>
      safeMsg(r && r.j && (r.j.reason || (r.j.error && r.j.error.message)), fb);
    /* Test: the key of the field (or the key the server keeps when the field is empty), sent once; the field is emptied */
    async function test(/** @type {Card} */ c, /** @type {string} */ key) {
      const k = keyOf(c);
      if (N.busy[k]) return;
      N.busy[k] = "test";
      N.msg[k] = null;
      redraw();
      if (OFFLINE) {
        await new Promise(r => setTimeout(r, 300));
        N.busy[k] = null;
        N.msg[k] = { ok: false, t: "Sample: no server is asked, nothing was tested." };
        return redraw();
      }
      const r = await post(
        `${API}/${encodeURIComponent(c.kind)}/${encodeURIComponent(c.name)}/test`,
        key ? { key } : {}
      );
      N.busy[k] = null;
      if (r.status === 200 && r.j) await keepOwn(c, r.j.state === "connected", "test");
      if (r.status === 200 && r.j && r.j.state === "connected")
        N.msg[k] = { ok: true, t: r.j.last4 ? `Connected. The kept key ends in ${r.j.last4}.` : "Connected." };
      else if (r.status === 200 && r.j)
        N.msg[k] = { ok: false, t: "Not connected: " + safeMsg(r.j.reason, "the test failed") + "." };
      else if (r.status === 0)
        N.msg[k] = {
          ok: false,
          t: APPBRAND.name + "'s server does not answer. Check that it runs, then try again."
        };
      else N.msg[k] = { ok: false, t: why(r, "The test could not run here.") };
      return load();
    }
    async function testAll(/** @type {App} */ K) {
      if (N.all || !N.cards) return;
      const list = N.cards.filter(c => (c.can || []).includes("test"));
      if (!list.length) {
        K.toast("No connector of the settings has a test.");
        return;
      }
      N.all = { done: 0, of: list.length };
      redraw();
      for (const c of list) {
        await test(c, "");
        N.all.done++;
        redraw();
      }
      const failed = cardsNow().filter(c => c.state === "failed").length;
      N.all = null;
      K.toast(failed ? `${list.length} tested: ${failed} failed` : `${list.length} tested: all connected`);
      redraw();
    }
    /* the connector's own Connect window, in the kit's pop-up frame */
    /** @type {Promise<ConnectKitApi> | null} */
    let kitP = null;
    /** the kit the page loads from _kit/connect-kit.js: it sets window.ConnectKit */
    const kitNow = () => {
      /** @type {ConnectKitApi | undefined} */
      const k = Reflect.get(window, "ConnectKit");
      return k;
    };
    /** @returns {Promise<ConnectKitApi>} */
    const kit = () => {
      const loaded = kitNow();
      return loaded
        ? Promise.resolve(loaded)
        : (kitP =
            kitP ||
            new Promise((res, rej) => {
              const s = document.createElement("script");
              s.src = "../_kit/connect-kit.js";
              s.onload = () => {
                const k = kitNow();
                if (k) res(k);
                else rej(new Error("the window kit did not load"));
              };
              s.onerror = () => rej(new Error("the window kit did not load"));
              document.head.appendChild(s);
            }));
    };
    /**
     * @param {Card} c
     * @param {(a: { result?: string, reason?: string } | undefined) => void} [then]
     */
    async function connect(c, then) {
      const k = keyOf(c);
      try {
        const ck = await kit();
        const mod = await import(
          /* @vite-ignore */ `/connectors/${encodeURIComponent(c.kind)}/${encodeURIComponent(c.name)}/connect-window.js`
        );
        const st = c.state === "connected" ? "connected" : c.state === "failed" ? "failed" : "not-connected";
        N.win = k;
        /** @type {{ close?(): void } | null} */
        let fr = null;
        fr = ck.open(mod, {
          kind: c.kind,
          name: c.name,
          state: { state: st, last4: c.last4 || null },
          brand: APPBRAND || {},
          done: (/** @type {{ result?: string, reason?: string } | undefined} */ a) => {
            N.win = null;
            /* a window that answered closes; its answer is kept for the person's own account */
            if (a && a.result !== "closed" && fr && fr.close) fr.close();
            let kept = Promise.resolve();
            if (a && a.result === "connected") {
              kept = keepOwn(c, true, "connect");
              N.msg[k] = { ok: true, t: "Connected through its window." };
            } else if (a && a.result === "failed") {
              kept = keepOwn(c, false, "connect");
              N.msg[k] = { ok: false, t: "Not connected: " + safeMsg(a.reason, "the window says it failed") + "." };
            }
            kept.then(() => {
              if (then) then(a);
              return load();
            });
          }
        });
      } catch (e) {
        N.msg[k] = { ok: false, t: "Its Connect window could not open here." };
        console.info("[app connections] window: " + (e instanceof Error ? e.message : String(e)));
        redraw();
      }
    }
    /* "Copy now" on the CRM card: POST /api/v3/crm-sync/start, then the run's progress per object until it ends, then the last counts */
    async function copyNow() {
      if (N.copy && N.copy.busy) return;
      N.copy = { busy: true, line: "Starting the copy", rows: null };
      redraw();
      if (OFFLINE) {
        N.copy = { busy: false, line: "Sample: no server is asked, nothing was copied.", rows: null };
        return redraw();
      }
      const s = await post("/api/v3/crm-sync/start", { kind: "manual" });
      if (!(s.status === 200 && s.j && (s.j.started || s.j.reason === "already-running"))) {
        N.copy = {
          busy: false,
          line:
            s.j && s.j.available === false
              ? safeMsg(s.j.reason, "No CRM is connected.")
              : why(s, "The copy did not start."),
          rows: null
        };
        return redraw();
      }
      copyFollow();
    }
    /* the people first, then the clients and the needs, then any other object of the run */
    /** @type {(keyof Counted)[]} */
    const COUNTED = ["read", "written", "failed"];
    const COPY_ORDER = ["people", "clients", "needs", "candidate", "resource", "company", "contact", "opportunity"];
    /* GET /api/v3/crm-sync: the running run per object (asked again each second until it ends), else the counts and the time of the last copy */
    async function copyFollow() {
      let j = null;
      try {
        j = await getJson("/api/v3/crm-sync");
      } catch (e) {
        N.copy = { busy: false, line: "The copy's progress could not be read.", rows: null };
        return redraw();
      }
      if (j.available === false) {
        N.copy = { busy: false, line: safeMsg(j.reason, "No CRM is connected."), rows: null };
        return redraw();
      }
      const run = j.run || j.last,
        p = run && run.progress && typeof run.progress === "object" ? run.progress : {};
      const per = p.objects && typeof p.objects === "object" ? p.objects : p,
        rank = (/** @type {string} */ o) => {
          const i = COPY_ORDER.indexOf(o);
          return i < 0 ? COPY_ORDER.length : i;
        };
      /** @type {[string, number, number, number][]} */
      const rows = [];
      for (const o of Object.keys(per).sort((a, b) => rank(a) - rank(b))) {
        const c = per[o];
        if (c && typeof c === "object" && COUNTED.some(x => Number.isFinite(Number(c[x]))))
          rows.push([o, Number(c.read) || 0, Number(c.written) || 0, Number(c.failed) || 0]);
      }
      const counts = j.counts && typeof j.counts === "object" ? Object.entries(j.counts) : [];
      if (j.run) {
        N.copy = { busy: true, line: "Copying", rows };
        redraw();
        setTimeout(copyFollow, 1000);
        return;
      }
      const end = run && (run.endedAt || run.ended_at),
        /** @type {{ [state: string]: string }} */
        said = { done: "ended", failed: "failed", stopped: "was stopped" };
      const line = !run
        ? "No copy has run yet."
        : `The last copy ${said[run.state || ""] || "ended"}${end ? " at " + when(end) : ""}${run.state === "failed" && p.reason ? ": " + safeMsg(p.reason, "no reason was given") : ""}`;
      N.copy = { busy: false, line, rows, counts };
      redraw();
    }

    /* ---------- the Team tab: one line per member of the signed-in person's team who signed in (GET /api/screens/team; an
     invitation nobody took yet has no account to show: it is one line below the members, with "Remind to sign in"), each member's own
     accounts (GET /api/v3/connections/team-accounts: two states per member, nothing else of another person), "Needs
     attention" (a member not signed in yet, or with an account not connected), the team's daily limits (the rules of contact
     in x.team), and on an opened member "Remind": a dry run, nothing is sent. Never with nostore=1. ---------- */
    /** @type {{ asked: boolean, members: TeamLine[] | null, viewer: { memberId?: string } | null, acc: { [id: string]: MemberAccounts }, failed: boolean, f: string, open: string | null }} */
    const TM = { asked: false, members: null, viewer: null, acc: {}, failed: false, f: "all", open: null };
    function loadTeam() {
      if (TM.asked) return;
      TM.asked = true;
      if (OFFLINE) {
        TM.members = [];
        TM.failed = true;
        return;
      }
      const acc = getJson("/api/v3/connections/team-accounts").catch(e => {
        console.info("[app connections] team accounts: " + ((e && e.message) || e));
        /** @type {Body} */
        const none = { members: {} };
        return none;
      });
      Promise.all([getJson("/api/screens/team"), acc])
        .then(([t, a]) => {
          const d = t && t.data;
          TM.members = d && Array.isArray(d.members) ? d.members : [];
          TM.viewer = (d && d.viewer) || null;
          TM.acc = a && a.members && typeof a.members === "object" ? a.members : {};
          TM.failed = !d;
        })
        .catch(e => {
          TM.members = [];
          TM.failed = true;
          console.info("[app connections] team: " + ((e && e.message) || e));
        })
        .then(redraw);
    }
    const midOf = (/** @type {TeamLine} */ m) => String(m.memberId != null ? m.memberId : m.id);
    const accOf = (/** @type {TeamLine} */ m) => TM.acc[midOf(m)] || { network: false, email: false };
    const isMe = (/** @type {TeamLine} */ m) => !!(TM.viewer && String(TM.viewer.memberId) === midOf(m));
    const needs = (/** @type {TeamLine} */ m) => m.access !== "active" || !accOf(m).network || !accOf(m).email;
    /* the team's daily limits: the rules of contact the Team screen keeps in x.team */
    const LIMW = [
      ["inv", "invitations"],
      ["msg", "messages"],
      ["inm", "paid messages"],
      ["mail", "e-mails"]
    ];
    const lims = () => {
      try {
        const d =
          ST && !OFFLINE
            ? ST.get("x.team", /** @returns {{ rules?: { lim?: { [limit: string]: number } } }} */ () => ({}), 1)
            : null;
        const L = d && d.rules && d.rules.lim;
        return L && typeof L === "object" ? L : null;
      } catch (e) {
        return null;
      }
    };
    const limLine = () => {
      const L = lims();
      const parts = L ? LIMW.filter(([k]) => Number.isFinite(+L[k])).map(([k, w]) => `${+L[k]} ${w}`) : [];
      return parts.length ? `A day, for each member: ${parts.join(", ")}` : "";
    };
    const remindWhat = (/** @type {TeamLine} */ m) => (m.access === "active" ? "connect" : "sign in");
    function teamTab(/** @type {App} */ K) {
      if (!TM.members)
        return `<section class="o01cx-card"><p class="o01cx-wait" role="status">Reading the members of the team…</p></section>`;
      if (TM.failed)
        return `<section class="o01cx-card"><p class="o01cx-err" role="alert">The members of the team could not be read here. Try again in a moment.</p></section>`;
      const all = TM.members.filter(m => m.access === "active"),
        inv = TM.members.filter(m => m.access === "invited"),
        need = all.filter(needs),
        list = TM.f === "need" ? need : all,
        L = lims(),
        lim = limLine();
      const fb = (/** @type {string} */ f, /** @type {string} */ l, /** @type {number} */ n) =>
        `<button class="o01cx-btn ${TM.f === f ? "pri" : ""}" data-cn-tf="${f}" aria-pressed="${TM.f === f}">${l} <span class="o01cx-n">${n}</span></button>`;
      const ini = (/** @type {string | undefined} */ n) =>
        String(n || "")
          .split(/\s+/)
          .filter(Boolean)
          .map(w => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "?";
      /* one account cell: its icon with a dot, its name and its state in words */
      const cell = (/** @type {string} */ ic, /** @type {string} */ name, /** @type {boolean | undefined} */ on) =>
        `<span class="o01cn-tc ${on ? "" : "off"}"><span class="o01cn-ti">${K.ic(ic)}<span class="o01cn-dot ${on ? "good" : ""}"></span></span><span class="t"><b>${on ? "Connected" : "Not connected"}</b><small>${K.esc(name)}</small></span></span>`;
      const limCell = (/** @type {string} */ k, /** @type {string} */ w) =>
        L && Number.isFinite(+L[k])
          ? `<span class="o01cn-tu"><b>${+L[k]} <small>${K.esc(w)} a day</small></b></span>`
          : `<span class="o01cn-tu"><b><small>No limit set</small></b></span>`;
      const row = (/** @type {TeamLine} */ m) => {
        const id = midOf(m),
          a = accOf(m),
          open = TM.open === id,
          me = isMe(m);
        return `<div class="o01cn-trw ${open ? "on" : ""}" role="button" tabindex="0" data-cn-row="${K.esc(id)}" aria-expanded="${open}"><span class="o01cn-tb"><span class="av" style="--s:28px">${K.esc(ini(m.name))}</span><span class="t"><b>${K.esc(m.name || "Not stated")}${me ? " (you)" : ""}</b><small>${needs(m) ? "Needs attention" : "All connected"}</small></span></span>
        ${cell("share-2", APPSERVICE.networkHead, a.network)}${cell("mail", APPSERVICE.emailHead, a.email)}<span class="o01cn-tc"><span class="t"><b>Signed in</b><small>Sign-in</small></span></span>${limCell("msg", "messages")}${limCell("mail", "e-mails")}</div>
        ${
          open
            ? `<div class="o01cn-pa" data-cn-open="${K.esc(id)}">${lim ? `<div><span class="t"><b>Limits of the rules of contact</b><small>${K.esc(lim)}. Today's use of another member is not counted on this page.</small></span></div>` : ""}
          <div>${me ? `<span class="t"><b>Your own accounts</b><small>They are on the Connectors tab.</small></span>` : needs(m) ? `<span class="t"><b>${a.network || a.email ? "One account is not connected" : "No account connected"}</b><small>A reminder is a dry run: nothing is sent.</small></span><button class="o01cx-btn pri" data-cn-remind="${K.esc(id)}">${K.ic("bell")}Remind to ${remindWhat(m)}</button>` : `<span class="t"><b>Nothing to remind</b><small>Signed in, both accounts connected.</small></span>`}</div></div>`
            : ""
        }`;
      };
      const invRow = (/** @type {TeamLine} */ m) => {
        const id = midOf(m),
          open = TM.open === id;
        return `<div class="o01cn-inv-l ${open ? "on" : ""}" role="button" tabindex="0" data-cn-row="${K.esc(id)}" aria-expanded="${open}" style="display:flex;align-items:center;gap:9px;padding:9px 8px;border-top:1px solid var(--line-2);cursor:pointer"><span class="o01cn-tb"><span class="av" style="--s:28px">${K.esc(ini(m.name))}</span><span class="t"><b>${K.esc(m.name || "Not stated")}</b><small>Invited${m.inviteEndsAt ? ", the code works until " + K.esc(when(m.inviteEndsAt)) : ""}</small></span></span></div>
        ${open ? `<div class="o01cn-pa"><div><span class="t"><b>Not signed in yet</b><small>A reminder is a dry run: nothing is sent.</small></span><button class="o01cx-btn pri" data-cn-remind="${K.esc(id)}">${K.ic("bell")}Remind to sign in</button></div></div>` : ""}`;
      };
      return `<section class="o01cx-card o01cn-team"><div class="o01cx-head"><div class="o01cx-lab">Accounts of the team <span class="o01cx-n">${all.length}</span></div><span class="o01cx-sp"></span>${fb("all", "All", all.length)}${fb("need", "Needs attention", need.length + inv.length)}</div>
      <div class="o01cn-tt"><div class="o01cn-trw th" aria-hidden="true"><span>Member</span><span>${K.esc(APPSERVICE.networkHead)}</span><span>${K.esc(APPSERVICE.emailHead)}</span><span>Sign-in</span><span>Messages a day</span><span>E-mails a day</span></div>
      ${list.length ? list.map(row).join("") : `<p class="o01cx-none">${TM.f === "need" ? "Every member who signed in has both accounts connected." : "No member yet."}</p>`}</div>
      ${inv.length ? `<div class="o01cx-lab">Invited, not signed in yet <span class="o01cx-n">${inv.length}</span></div><div class="o01cn-tt">${inv.map(invRow).join("")}</div>` : ""}</section>`;
    }
    function remind(/** @type {App} */ K, /** @type {string} */ id) {
      const m = (TM.members || []).find(x => midOf(x) === id);
      if (!m) return;
      K.toast(`Not sent: dry run. Would remind ${m.name || "the member"} to ${remindWhat(m)}.`);
    }

    /* ---------- the signed-in member's own network account: its connection row (GET /api/screens/connect-signin?a=li, the
     member is the session's), the one source of the network account other screens read through O01CONN ("li"). Connect, or Sign in again when it stopped, asks the action connect-connection for a sign-in link
     (the server takes the member from the session: the page names only the product) and opens it; the line is read again
     every 5 seconds until the account is connected or the link expires. A read that fails forgets the last answer; a failed
     read is asked again by refresh(), by Try again and when the screen is drawn anew. A sample row is never connected.
     Never with nostore=1. ---------- */
    /** @type {{ d: MeData | null, failed: boolean, reading: Promise<void> | null, busy: boolean, msg: { ok: boolean, t: string } | null, link: string | null, wait: ReturnType<typeof setTimeout> | 0 }} */
    const ME = { d: null, failed: false, reading: null, busy: false, msg: null, link: null, wait: 0 };
    /** @type {{ [state: string]: [string, string] }} */
    const ME_STATE = {
      "connected": ["good", "Connected"],
      "stopped": ["bad", "Needs signing in again"],
      "out of date": ["bad", "Needs signing in again"],
      "not connected": ["warn", "Not connected"]
    };
    const loadMe = () =>
      ME.reading ||
      (ME.reading = getJson("/api/screens/connect-signin?a=li")
        .then(j => {
          ME.d = (j && j.data) || null;
          ME.failed = !ME.d;
        })
        .catch(e => {
          ME.d = null;
          ME.failed = true;
          console.info("[app connections] own account: " + ((e && e.message) || e));
        })
        .then(() => {
          ME.reading = null;
          told();
          redraw();
        }));
    function followMe(/** @type {number} */ until) {
      clearTimeout(ME.wait);
      ME.wait = setTimeout(
        () =>
          loadMe().then(() => {
            if (meOn()) {
              ME.msg = { ok: true, t: "Connected." };
              ME.link = null;
              return redraw();
            }
            if (Date.now() < until) followMe(until);
          }),
        5000
      );
    }
    async function signIn() {
      if (ME.busy || !ME.d) return;
      ME.busy = true;
      ME.msg = null;
      ME.link = null;
      redraw();
      const r = await post("/api/actions/connect-connection", { product: ME.d.product });
      ME.busy = false;
      const link =
        r.status === 200 && r.j && r.j.ok
          ? ((r.j.changes || []).find(c => c.field === "signInLink") || {}).after
          : null;
      const err = (r.j && r.j.error) || {};
      if (!link || !link.url) {
        ME.msg = {
          ok: false,
          t:
            r.status === 0
              ? APPBRAND.name + "'s server does not answer. Check that it runs, then try again."
              : err.field === "origin"
                ? "The sign-in cannot report back: this app has no public address yet. Ask the administrator to set it."
                : err.code === "unavailable"
                  ? "Signing in is not set up on this server yet. Ask the administrator."
                  : why(r, "The sign-in could not start.")
        };
        return redraw();
      }
      const w = window.open(link.url, "connect-network", "popup,width=520,height=720");
      ME.link = w ? null : link.url;
      ME.msg = {
        ok: true,
        t: w
          ? "Finish signing in in the window that opened. This line changes when it is done."
          : "Open the sign-in page and finish signing in there. This line changes when it is done."
      };
      followMe(Date.parse(link.expiresAt || "") || Date.now() + 30 * 6e4);
      redraw();
    }
    function meBlock(/** @type {App} */ K) {
      if (OFFLINE) return "";
      if (!ME.d && !ME.failed) loadMe();
      const head = `<div class="o01cx-lab">Your ${K.esc(APPSERVICE.networkHead)} account</div>`;
      if (!ME.d)
        return `<section class="o01cx-card" data-cx-me-card>${head}<p class="${ME.failed ? "o01cx-err" : "o01cx-wait"}" role="${ME.failed ? "alert" : "status"}">${ME.failed ? "Your account could not be read here." : "Reading your account…"}</p>${ME.failed ? `<button class="o01cx-btn" data-cx-me-again>Try again</button>` : ""}</section>`;
      const on = meOn(),
        smp = !!ME.d.sample,
        again = !smp && (ME.d.state === "stopped" || ME.d.state === "out of date");
      const s = smp ? ["warn", "Sample"] : ME_STATE[ME.d.state] || ["warn", cap1(ME.d.state)];
      const line = on
        ? "Your own account is connected: sends go from it."
        : smp
          ? "A sample account is drawn here: connect your own to send from it."
          : again
            ? `It stopped${ME.d.stoppedAt ? " at " + when(ME.d.stoppedAt) : ""}. Sign in again to send from it.`
            : "Connect it to send from your own account. You sign in on the network's own page: this app never sees your password.";
      return `<section class="o01cx-card" data-cx-me-card>${head}<div class="o01cx-top"><span class="o01cx-tile">${K.ic("share-2")}</span><div class="o01cx-tt"><b>${K.esc(APPSERVICE.networkHead)}</b><small>Your own account</small></div><span class="o01cx-sp"></span><span class="o01cx-chip ${s[0]}">${K.esc(s[1])}</span></div>
      <p class="o01cx-why">${K.esc(line)}</p>
      ${on ? "" : `<div class="o01cx-key"><button class="o01cx-btn pri" data-cx-me ${ME.busy ? "disabled" : ""}>${ME.busy ? `<i class="o01cx-spin"></i>Opening` : again ? "Sign in again" : "Connect"}</button>${ME.link ? `<a class="o01cx-btn" href="${K.esc(ME.link)}" target="_blank" rel="noopener">Open the sign-in page</a>` : ""}</div>`}
      ${ME.msg ? `<p class="o01cx-msg ${ME.msg.ok ? "ok" : "no"}" role="status">${K.esc(ME.msg.t)}</p>` : ""}</section>`;
    }

    /* ---------- drawing ---------- */
    /** @type {{ [state: string]: [string, string] }} */
    const STATE = {
      "connected": ["good", "Connected"],
      "waits for its key": ["warn", "Waits for its key"],
      "not connected": ["warn", "Not connected"],
      "failed": ["bad", "Failed"],
      "stopped": ["bad", "Stopped"],
      "switched off": ["plain", "Switched off"]
    };
    /** @type {{ [state: string]: [string, string] }} */
    const TILE = {
      "connected": ["", "Connected"],
      "waits for its key": ["warn", "Waits"],
      "not connected": ["warn", "Not connected"],
      "failed": ["bad", "Failed"],
      "stopped": ["bad", "Stopped"],
      "switched off": ["plain", "Off"]
    };
    const chip = (/** @type {App} */ K, /** @type {Card} */ c) => {
      const s = STATE[c.state] || ["plain", cap1(c.state)];
      return `<span class="o01cx-chip ${s[0]}">${K.esc(s[1])}</span>`;
    };
    const when = (/** @type {string | null | undefined} */ v) => {
      const d = v ? new Date(v) : null;
      if (!d || isNaN(d.getTime())) return "";
      const t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      return d.toDateString() === new Date().toDateString()
        ? t
        : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " " + t;
    };
    const lineOf = (/** @type {Card} */ c) =>
      c.state === "failed" ? "The last test failed" : c.testedAt ? `Tested ${when(c.testedAt)}` : c.label || "";
    function card(/** @type {App} */ K, /** @type {Card} */ c, /** @type {boolean} */ attn) {
      const k = keyOf(c),
        m = N.msg[k],
        busy = N.busy[k],
        can = (c.can || []).includes("test");
      /* the key box takes a key for the administrator only (can "put-key"); for every other person it stays shut */
      const typer = (c.can || []).includes("put-key") || !!(N.me && N.me.admin),
        shut = busy || !typer;
      const reason =
        c.state === "stopped"
          ? `Stopped${c.downAt ? " at " + when(c.downAt) : ""}: ${safeMsg(c.reason, "the hourly check could not reach the account")}.`
          : c.state === "failed"
            ? `The last test failed: ${safeMsg(c.reason, "no reason was given")}.`
            : c.state === "waits for its key"
              ? "This connector waits for its key. Paste it below and press Test."
              : c.state === "not connected"
                ? "Your own account is not connected yet. Press Connect: its window tests it and connects it."
                : c.state === "switched off"
                  ? "Switched off: it does nothing. The administrator picks a service to use one."
                  : c.last4
                    ? `Connected with the key that ends in ${c.last4}.`
                    : "Connected.";
      return `<div class="o01cx-card ${attn ? "o01cx-attn" : "o01cx-in"}${c.state === "stopped" ? " o01cx-down" : ""}" data-cx-card="${K.esc(k)}">
      <div class="o01cx-top"><span class="o01cx-tile">${K.ic(icOf(c.kind))}</span><div class="o01cx-tt"><b>${K.esc(cap1(c.kindWords || c.kind))} · ${K.esc(c.name)}</b><small>${K.esc(c.label || "")}</small></div><span class="o01cx-sp"></span>${chip(K, c)}</div>
      <p class="o01cx-why">${K.esc(reason)}</p>${typer && !OFFLINE ? PICK.html(K, c.kind) : ""}
      ${c.state === "stopped" ? `<div class="o01cx-stops"><b>What stops working</b>${(WAITS[c.kind] || []).map(w => `<span>${K.esc(w)}<i>Waits</i></span>`).join("")}<button class="o01cx-btn pri" data-cx-repair="${K.esc(k)}">${K.ic("wrench")}Repair</button></div>` : ""}
      ${
        c.state === "switched off" || PICK.waits(c.kind)
          ? ""
          : can
            ? `<div class="o01cx-key"><label class="o01cx-in-k">${K.ic("key-round")}<input type="password" autocomplete="off" spellcheck="false" data-cx-key="${K.esc(k)}" aria-label="Key of ${K.esc(c.kindWords || c.kind)}" placeholder="${c.last4 ? "•••• " + K.esc(String(c.last4).slice(-4)) : typer ? "Paste the key" : "The administrator types the key"}" ${shut ? "disabled" : ""}></label>
        <button class="o01cx-btn" data-cx-test="${K.esc(k)}" ${busy ? "disabled" : ""}>${busy === "test" ? `<i class="o01cx-spin"></i>Testing` : "Test"}</button><button class="o01cx-btn pri" data-cx-connect="${K.esc(k)}" ${busy ? "disabled" : ""}>Connect</button></div>
        <p class="o01cx-note">${typer ? "The key stays on the server. This page shows only its last 4 characters." : "Only the administrator types a key. Test and Connect use the key the server keeps."}</p>`
            : `<p class="o01cx-note">${K.esc(safeMsg(N.me && N.me.reason, "Only an admin of the firm can change a key here."))}</p>`
      }
      ${m ? `<p class="o01cx-msg ${m.ok ? "ok" : "no"}" role="status">${K.esc(m.t)}</p>` : ""}
      ${c.kind === "crm" && c.state === "connected" && can ? copyBlock(K) : ""}</div>`;
    }
    function copyBlock(/** @type {App} */ K) {
      /* the counts of the last copy are asked once when the card first shows */
      if (!N.copy && !N.copyAsked && !OFFLINE) {
        N.copyAsked = true;
        setTimeout(copyFollow, 0);
      }
      const C = N.copy;
      /* one line per object, each count with its word: People · Read 3 · Written 3 · Failed 0 */
      return `<div class="o01cx-copy"><button class="o01cx-btn" data-cx-copy ${C && C.busy ? "disabled" : ""}>${C && C.busy ? `<i class="o01cx-spin"></i>Copying` : `${K.ic("refresh-cw")}Copy now`}</button>${C ? `<span class="o01cx-cl" role="status">${K.esc(C.line)}</span>` : ""}
      ${C && C.rows && C.rows.length ? `<div class="o01cx-ct" data-cx-copy-counts>${C.rows.map(([o, r, w, f]) => `<span>${K.esc(cap1(o))}</span><i>Read ${r}</i><i>Written ${w}</i><i>Failed ${f}</i>`).join("")}</div>` : ""}
      ${C && !C.busy && C.counts && C.counts.length ? `<div class="o01cx-kv2">${C.counts.map(([o, n]) => `<span>${K.esc(cap1(o))}</span><b>${Number(n).toLocaleString("en")}</b>`).join("")}</div>` : ""}</div>`;
    }
    /* the columns of the strip for n tiles and at most max a row: the fewest rows, the tiles spread evenly over them, and never
     one tile alone on the last row (10 at most 9 a row: two rows of 5; 10 at most 3 a row: five rows of 2); when no count of
     2 or more columns avoids it, as many as fit */
    function cols(/** @type {number} */ n, /** @type {number} */ max) {
      for (let r = Math.max(1, Math.ceil(n / max)); r <= n; r++) {
        const c = Math.ceil(n / r);
        if (c < 2) break;
        if (n - (Math.ceil(n / c) - 1) * c !== 1) return c;
      }
      return Math.max(1, Math.min(n, max));
    }
    function strip(/** @type {App} */ K, /** @type {Card[]} */ cards) {
      return `<div class="o01cx-strip" role="list" style="--cx-cols:${cols(cards.length, 9)};--cx-cols-s:${cols(cards.length, 3)}">${cards
        .map(c => {
          const t = TILE[c.state] || ["", cap1(c.state)];
          return `<button class="o01cx-st ${t[0]}" role="listitem" data-cx-tile="${K.esc(keyOf(c))}" aria-label="${K.esc(cap1(c.kindWords || c.kind))}: ${K.esc(t[1])}">${K.ic(icOf(c.kind))}<b>${K.esc(shortOf(c))}</b><small><span class="o01cx-dot ${t[0]}"></span>${K.esc(t[1])}</small></button>`;
        })
        .join("")}</div>`;
    }
    function row(/** @type {App} */ K, /** @type {Card} */ c) {
      const k = keyOf(c),
        open = N.open === k;
      return `<div class="o01cx-row ${open ? "open" : ""}"><button class="o01cx-rb" data-cx-row="${K.esc(k)}" aria-expanded="${open}"><span class="k">${K.ic(icOf(c.kind))}${K.esc(cap1(c.kindWords || c.kind))}</span><span class="nm">${K.esc(c.name)}</span><span class="st">${K.esc(lineOf(c))}</span>${chip(K, c)}${K.ic(open ? "chevron-up" : "chevron-down", "ch")}</button>${open ? card(K, c, false) : ""}</div>`;
    }
    /* the right column, from the cards only: nothing is counted that the server did not answer */
    const WORKS = [
      ["people-search", "Searches"],
      ["messaging", "Messages"],
      ["crm", "CRM copy"],
      ["ai-steps", "AI answers"]
    ];
    /**
     * @param {Card[]} cards
     * @returns {{ at: string, c: Card, t: string, d: string }[]}
     */
    function events(cards) {
      /** @type {{ at: string, c: Card, t: string, d: string }[]} */
      const out = [];
      cards.forEach(c => {
        /* the test of a messaging connector asks its account only, it sends no message: the line says so */
        const dry = c.kind === "messaging" ? ". A dry run: Nothing was sent" : "";
        if (c.testedAt)
          out.push({
            at: c.testedAt,
            c,
            t:
              c.state === "failed"
                ? `${cap1(c.kindWords || c.kind)} tested: failed`
                : `${cap1(c.kindWords || c.kind)} tested: connected${dry}`,
            d:
              c.state === "failed"
                ? safeMsg(c.reason, "no reason was given")
                : c.last4
                  ? `The key that ends in ${c.last4} works.`
                  : "The connector answered."
          });
        if (c.typedAt)
          out.push({
            at: c.typedAt,
            c,
            t: `${cap1(c.kindWords || c.kind)}: a key was kept`,
            d: `Typed on this page. It ends in ${c.last4 || "····"}.`
          });
      });
      /* the stops and repairs of the person's own accounts, from the log of x.connections */
      const since = Date.now() - 7 * 864e5;
      (doc().log || []).forEach(l => {
        const c = l && cards.find(x => OWN[x.kind] === l.id);
        if (!c || !(l.ev === "stop" || l.ev === "repair") || new Date(l.at).getTime() < since) return;
        out.push({
          at: l.at,
          c,
          t: l.ev === "stop" ? `Stopped: ${c.kindWords || c.kind}` : `Repaired: ${c.kindWords || c.kind}`,
          d:
            l.ev === "stop"
              ? safeMsg(l.reason, "the hourly check could not reach the account")
              : "Connected again; the test passed."
        });
      });
      return out
        .filter(e => !isNaN(new Date(e.at).getTime()))
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        .slice(0, 40);
    }
    /* the hourly checks of 7 days of one own account at a time (one cell per hour: passed, stopped or not checked): the account
     picked with its button, else the one that stopped last, else the first checked */
    function heat(/** @type {App} */ K, /** @type {Card[]} */ cards) {
      const log = doc().log || [],
        now = Date.now(),
        H = 36e5,
        checked = (/** @type {LogLine} */ l) => l && (l.ev === "check" || l.ev === "stop");
      const list = cards.filter(c => OWN[c.kind] && log.some(l => checked(l) && l.id === OWN[c.kind]));
      if (!list.length) return "";
      const lastStop = log.find(l => l && l.ev === "stop" && list.some(c => OWN[c.kind] === l.id));
      const c =
        list.find(x => keyOf(x) === N.heatOf) || (lastStop && list.find(x => OWN[x.kind] === lastStop.id)) || list[0];
      const cell = Array(168).fill("");
      log.forEach(l => {
        if (!checked(l) || l.id !== OWN[c.kind]) return;
        const i = 167 - Math.floor((now - new Date(l.at).getTime()) / H);
        if (i >= 0 && i < 168) cell[i] = l.ev === "stop" || l.ok === false ? "bad" : cell[i] || "good";
      });
      const pick =
        list.length > 1
          ? `<div class="o01cx-head">${list.map(x => `<button class="o01cx-btn ${x === c ? "pri" : ""}" data-cx-heat-of="${K.esc(keyOf(x))}" aria-pressed="${x === c}">${K.esc(shortOf(x))}</button>`).join("")}</div>`
          : "";
      return `${pick}<div class="o01cx-heat" data-cx-heat="${K.esc(keyOf(c))}" aria-label="Hourly checks of 7 days: ${K.esc(c.kindWords || c.kind)}"><small>${K.esc(cap1(c.kindWords || c.kind))}: the hourly checks of 7 days</small><span>${cell.map(x => `<i class="${x}"></i>`).join("")}</span></div>`;
    }
    function right(/** @type {App} */ K, /** @type {Card[]} */ cards) {
      const by = (/** @type {string} */ k) => cards.find(c => c.kind === k);
      const today = cards.filter(c => c.testedAt && new Date(c.testedAt).toDateString() === new Date().toDateString());
      const ev = events(cards),
        sel = N.ev != null ? ev[N.ev] : null;
      return `<div class="o01cx-right">
      <section class="o01cx-card"><div class="o01cx-lab">What works now</div>${WORKS.filter(([k]) => by(k))
        .map(
          ([k, l]) =>
            `<div class="o01cx-kv"><span>${l}</span><b${by(k)?.state === "stopped" ? ` class="o01cx-waits" data-cx-waits` : ""}>${K.esc(by(k)?.state === "stopped" ? "Waits" : (STATE[by(k)?.state || ""] || [0, cap1(by(k)?.state)])[1])}</b></div>`
        )
        .join("")}</section>
      <section class="o01cx-card"><div class="o01cx-lab">Today</div><div class="o01cx-kv"><span>Tested today</span><b>${today.length}</b></div><div class="o01cx-kv"><span>Passed</span><b>${today.filter(c => c.state === "connected").length}</b></div><div class="o01cx-kv"><span>Waiting</span><b>${cards.filter(c => c.state === "waits for its key").length}</b></div></section>
      <section class="o01cx-card o01cx-hist" id="o01cx-hist" tabindex="-1" aria-label="History"><div class="o01cx-lab">History</div>${heat(K, cards)}${ev.length ? ev.map((e, i) => `<button class="o01cx-ev ${N.ev === i ? "on" : ""}" data-cx-ev="${i}"><time>${K.esc(when(e.at))}</time><span>${K.esc(e.t)}</span></button>`).join("") : `<p class="o01cx-none">No test yet. Test all runs one test per connector.</p>`}
        ${sel ? `<aside class="o01cx-evp" role="dialog" aria-label="${K.esc(sel.t)}"><header><b>${K.esc(sel.t)}</b><button class="o01cx-x" data-cx-evx aria-label="Close">${K.ic("x")}</button></header><p>${K.esc(sel.d)}</p><small>${K.esc(when(sel.at))} · ${K.esc(sel.c.kindWords || sel.c.kind)} · ${K.esc(sel.c.name)}</small></aside>` : ""}</section></div>`;
    }
    /* the banner of an own account the hourly check found stopped: what waits, and Repair (the same as the red card's) */
    function banner(/** @type {App} */ K, /** @type {Card[]} */ cards) {
      return cards
        .filter(c => c.state === "stopped")
        .map(
          c =>
            `<div class="o01cx-ban" role="alert">${K.ic("triangle-alert")}<span><b>${K.esc(cap1(c.kindWords || c.kind))} stopped${c.downAt ? " at " + K.esc(when(c.downAt)) : ""}.</b> Waits until it is repaired: ${K.esc((WAITS[c.kind] || []).join(", ").toLowerCase())}.</span><span class="o01cx-sp"></span><button class="o01cx-btn pri" data-cx-repair-ban="${K.esc(keyOf(c))}">Repair</button></div>`
        )
        .join("");
    }
    /* Repair, three steps in a pop-up: 1 connect again (the server's test of the account; when it fails, the connector's own
     window), 2 the test runs by itself, 3 what waited runs now */
    function repairBox(/** @type {App} */ K) {
      const R = N.rep,
        c = R && cardsNow().find(x => keyOf(x) === R.k);
      if (!c) return "";
      const steps = ["Connect again", "The test runs by itself", "What waited runs now"];
      const body =
        R.step === 1
          ? `<p data-cx-repair-why>${K.esc(cap1(c.kindWords || c.kind))} stopped: ${K.esc(safeMsg(c.reason, "the hourly check could not reach the account"))}. Connect it again: its test runs at once.</p><button class="o01cx-btn pri" data-cx-repair-next>Connect again</button>`
          : R.step === 2
            ? `<p>${R.res ? "" : `<i class="o01cx-spin"></i> `}The test of ${K.esc(c.kindWords || c.kind)} runs by itself.</p>${R.res ? `<p class="o01cx-msg ${R.res.ok ? "ok" : "no"}" data-cx-repair-res role="status">${K.esc(R.res.t)}</p>${R.res.ok ? `<button class="o01cx-btn pri" data-cx-repair-next>Next</button>` : `<button class="o01cx-btn" data-cx-repair-again>Open its Connect window</button>`}` : ""}`
            : `<p>These work again from now:</p><div class="o01cx-stops">${(WAITS[c.kind] || []).map(w => `<span>${K.esc(w)}<i>Runs now</i></span>`).join("")}</div><button class="o01cx-btn pri" data-cx-repair-done>Done</button>`;
      return `<div class="o01cx-veil" data-cx-veil><div class="o01cx-card o01cx-rep" role="dialog" aria-modal="true" aria-label="Repair ${K.esc(c.kindWords || c.kind)}"><header><b>Repair ${K.esc(c.kindWords || c.kind)}</b><button class="o01cx-x" data-cx-repair-x aria-label="Close">${K.ic("x")}</button></header>
      <ol class="o01cx-steps">${steps.map((t, i) => `<li class="${i + 1 === R.step ? "on" : i + 1 < R.step ? "done" : ""}">${K.esc(t)}</li>`).join("")}</ol>${body}</div></div>`;
    }
    function repairNext() {
      const R = N.rep,
        c = R && cardsNow().find(x => keyOf(x) === R.k);
      if (!c) return;
      const run = () => {
        R.step = 2;
        R.res = null;
        redraw();
        return test(c, "").then(() => {
          const v = cardsNow().find(x => keyOf(x) === R.k);
          R.res =
            v && v.state === "connected"
              ? { ok: true, t: "Connected: the test passed." }
              : { ok: false, t: N.msg[R.k]?.t || "The test did not pass." };
          redraw();
        });
      };
      if (R.step === 1) return run();
      if (R.step === 2 && R.res && R.res.ok) {
        R.step = 3;
        return redraw();
      }
    }
    /* the connector's own window, when the test of Connect again failed: connected there, the test runs again */
    function repairWindow() {
      const R = N.rep,
        c = R && cardsNow().find(x => keyOf(x) === R.k);
      if (c)
        connect(c, a => {
          if (a && a.result === "connected") {
            R.step = 1;
            repairNext();
          }
        });
    }
    function page(/** @type {App} */ K) {
      if (!N.cards)
        return `<div class="o01cx"><p class="o01cx-wait" role="status">Reading the connectors of the settings…</p></div>`;
      const cards = cardsNow(),
        attn = cards.filter(c => c.state !== "connected" && c.state !== "switched off"),
        ok = cards.filter(c => c.state === "connected"),
        off = cards.filter(c => c.state === "switched off");
      const tabs = `<div class="o01cx-head" role="tablist" aria-label="Connections">${[
        ["connectors", "Connectors", "plug"],
        ["team", "Team", "users-round"]
      ]
        .map(
          ([t, l, i]) =>
            `<button class="o01cx-btn ${N.tab === t ? "pri" : ""}" role="tab" data-cn-tab="${t}" aria-selected="${N.tab === t}">${K.ic(i)}${l}</button>`
        )
        .join("")}</div>`;
      if (N.tab === "team") {
        loadTeam();
        return `<div class="o01cx"><div class="o01cx-head"><div><h3>Connections</h3><p>The accounts of each member of your team</p></div></div>${tabs}${teamTab(K)}</div>`;
      }
      return `<div class="o01cx">
      <div class="o01cx-head"><div><h3>Connections</h3><p>${cards.length} connector${cards.length === 1 ? "" : "s"}${OFFLINE ? ". Sample: no server is asked" : ""}</p></div><span class="o01cx-sp"></span>
        <button class="o01cx-btn" data-cx-history>${K.ic("history")}History</button><button class="o01cx-btn pri" data-cx-all data-phone-main ${N.all ? "disabled" : `aria-label="Test all"`}>${N.all ? `<i class="o01cx-spin"></i>Testing ${N.all.done} of ${N.all.of}` : `${K.ic("play")}Test all ${K.kbd("T")}`}</button></div>
      ${tabs}
      ${N.err ? `<p class="o01cx-err" role="alert">${K.esc(N.err)}</p>` : ""}
      ${banner(K, cards)}${strip(K, cards)}
      <div class="o01cx-cols"><div class="o01cx-left">
        ${meBlock(K)}
        ${attn.length ? `<section class="o01cx-card o01cx-attn-g"><div class="o01cx-lab">Needs attention <span class="o01cx-n">${attn.length}</span></div>${attn.map(c => card(K, c, true)).join("")}</section>` : ""}
        <section class="o01cx-card"><div class="o01cx-lab">Connected <span class="o01cx-n">${ok.length}</span></div>${ok.length ? ok.map(c => row(K, c)).join("") : `<p class="o01cx-none">No connector is connected yet.</p>`}</section>
        ${off.length ? `<section class="o01cx-card"><div class="o01cx-lab">Switched off <span class="o01cx-n">${off.length}</span></div>${off.map(c => row(K, c)).join("")}</section>` : ""}
      </div>${right(K, cards)}</div>${repairBox(K)}</div>`;
    }

    reg("o01-connections", {
      title: "Connections",
      icon: "plug",
      nav: "o01-connections",
      states: [["loaded", "Loaded"]],
      crumbs: () => `<b>Connections</b>`,
      /* on a phone "Test all" is the top bar's main action (data-phone-main) and History is in its "more actions" sheet */
      acts: (/** @type {App} */ K) =>
        PHONE() && N.cards && N.tab !== "team"
          ? `<button class="btn" data-cx-px="history">${K.ic("history")}<span class="lbl">History</span></button>`
          : "",
      html(/** @type {App} */ K) {
        if (!N.asked) {
          N.asked = true;
          load();
        }
        return page(K);
      },
      mount(root, /** @type {App} */ K) {
        if (N.keep) {
          root.scrollTop = N.top ?? 0;
          N.keep = false;
        } else if (ME.failed) loadMe(); /* drawn anew: a failed read is asked again */
        root.addEventListener("click", e => {
          const et = e.target instanceof Element ? e.target : null;
          if (!et) return;
          const tt = et.closest("[data-cn-tab],[data-cn-tf],[data-cn-row],[data-cn-remind]");
          if (tt instanceof HTMLElement) {
            const d = tt.dataset;
            if (d.cnTab) {
              N.tab = d.cnTab === "team" ? "team" : "connectors";
              return redraw();
            }
            if (d.cnTf) {
              TM.f = d.cnTf === "need" ? "need" : "all";
              return redraw();
            }
            if (d.cnRow) {
              TM.open = TM.open === d.cnRow ? null : d.cnRow;
              return redraw();
            }
            if (d.cnRemind) return remind(K, d.cnRemind);
          }
          if (et.closest("[data-cx-me]:not([disabled])")) return signIn();
          if (et.closest("[data-cx-me-again]")) return loadMe();
          const t = et.closest(
            "[data-cx-test],[data-cx-connect],[data-cx-row],[data-cx-all],[data-cx-history],[data-cx-ev],[data-cx-evx],[data-cx-tile],[data-cx-copy],[data-cx-repair],[data-cx-repair-next],[data-cx-repair-again],[data-cx-repair-ban],[data-cx-heat-of],[data-cx-repair-done],[data-cx-repair-x]"
          );
          if (!(t instanceof HTMLButtonElement) || t.disabled) return;
          const d = t.dataset,
            find = (/** @type {string} */ k) => cardsNow().find(c => keyOf(c) === k);
          if (d.cxTest) {
            const f = root.querySelector(`[data-cx-key="${CSS.escape(d.cxTest)}"]`),
              v = f instanceof HTMLInputElement ? f.value.trim() : "";
            if (f instanceof HTMLInputElement) f.value = "";
            const c = find(d.cxTest);
            if (c) test(c, v);
            return;
          }
          if (d.cxConnect) {
            const c = find(d.cxConnect);
            if (c) connect(c);
            return;
          }
          if (d.cxRow) {
            N.open = N.open === d.cxRow ? null : d.cxRow;
            return redraw();
          }
          if (t.hasAttribute("data-cx-all")) return testAll(K);
          if (t.hasAttribute("data-cx-history")) {
            const h = root.querySelector("#o01cx-hist");
            if (h instanceof HTMLElement) {
              h.scrollIntoView({ block: "nearest" });
              h.focus();
            }
            return;
          }
          if (d.cxEv != null) {
            N.ev = N.ev === +d.cxEv ? null : +d.cxEv;
            return redraw();
          }
          if (t.hasAttribute("data-cx-evx")) {
            N.ev = null;
            return redraw();
          }
          if (d.cxTile) {
            const c = find(d.cxTile);
            if (!c) return;
            if (c.state === "connected") {
              N.open = d.cxTile;
              redraw();
            }
            const el =
              document.querySelector(`[data-cx-card="${CSS.escape(d.cxTile)}"]`) ||
              document.querySelector(`[data-cx-row="${CSS.escape(d.cxTile)}"]`);
            if (el) el.scrollIntoView({ block: "nearest" });
            return;
          }
          if (t.hasAttribute("data-cx-copy")) return copyNow();
          if (d.cxRepair) {
            N.rep = { k: d.cxRepair, step: 1, res: null };
            return redraw();
          }
          if (t.hasAttribute("data-cx-repair-next")) return repairNext();
          if (t.hasAttribute("data-cx-repair-again")) return repairWindow();
          if (d.cxRepairBan) {
            N.rep = { k: d.cxRepairBan, step: 1, res: null };
            return redraw();
          }
          if (d.cxHeatOf) {
            N.heatOf = d.cxHeatOf;
            return redraw();
          }
          if (t.hasAttribute("data-cx-repair-x") || t.hasAttribute("data-cx-repair-done")) {
            N.rep = null;
            return redraw();
          }
        });
        PICK.listen(root);
        /* a member line opens with Enter or Space too */
        root.addEventListener("keydown", e => {
          const r = e.target instanceof Element ? e.target.closest("[data-cn-row]") : null;
          if (r instanceof HTMLElement && (e.key === "Enter" || e.key === " ") && e.target === r) {
            e.preventDefault();
            r.click();
          }
        });
        root.addEventListener("keydown", e => {
          const t = e.target;
          if (e.key === "Enter" && t instanceof HTMLInputElement && t.matches("[data-cx-key]")) {
            e.preventDefault();
            const b = root.querySelector(`[data-cx-test="${CSS.escape(t.dataset.cxKey || "")}"]`);
            if (b instanceof HTMLElement) b.click();
          }
        });
      },
      key(k, e, /** @type {App} */ K) {
        if (N.tab === "team") return;
        if (k === "t") {
          testAll(K);
          return true;
        }
        if (k === "h") {
          const h = document.querySelector("#o01cx-hist");
          if (h instanceof HTMLElement) h.focus();
          return true;
        }
      }
    });
    /* Escape: the open event of the history first, then an open card (the kit's own Escape handles pop-ups and fields) */
    document.addEventListener(
      "keydown",
      e => {
        if (e.key !== "Escape" || !document.querySelector(".scr.v-o01-connections")) return;
        const veil = document.querySelector("[data-ck-veil]");
        if (veil) {
          const x = veil.querySelector(".ck-close");
          if (x instanceof HTMLElement) {
            e.preventDefault();
            e.stopImmediatePropagation();
            x.click();
          }
          return;
        }
        if (N.rep) {
          e.preventDefault();
          e.stopImmediatePropagation();
          N.rep = null;
          redraw();
          return;
        }
        if (N.ev != null) {
          e.preventDefault();
          e.stopImmediatePropagation();
          N.ev = null;
          redraw();
          return;
        }
        if (N.open && !(e.target instanceof Element && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) {
          e.preventDefault();
          e.stopImmediatePropagation();
          N.open = null;
          redraw();
        }
      },
      true
    );
  })();
}
