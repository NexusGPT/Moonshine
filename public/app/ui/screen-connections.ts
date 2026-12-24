/* Connections without its drawing: the connectors of the settings file (GET /api/v3/connections), the signed-in person's own
   accounts, and what every other screen asks about them (O01CONN). connections/connections.tsx draws the page and
   connections/run.ts holds what its buttons do (test, connect, repair).
   A connector is named only by its kind, its name in the settings and the label the connector declares.
   With ?nostore=1 (the pages' own sample mode) no server is asked: the cards are an invented sample.

   O01CONN: accounts(), live(kind), refresh(), and the "o01conn" event after each answer. */
import type { App } from "../../../src/screen-types.ts";
export type Tone = "success" | "warning" | "error" | "neutral";
/** what a test or a sign-in answered */
export type Said = { ok: boolean; t: string };
export type Card = {
  kind: string;
  kindWords?: string;
  name: string;
  label?: string;
  state: string;
  reason?: string | null;
  source: string | null;
  last4: string | null;
  testedAt?: string | null;
  typedAt?: string | null;
  downAt?: string | null;
  can: string[];
  noAccount?: boolean;
};
export type Account = {
  kind: string;
  state: string;
  real: boolean;
  paused: boolean;
  lim: number[];
  rules: { spread: boolean; wait: boolean };
  reason?: string;
  downAt?: string;
};
export type LogLine = {
  at: string;
  id: string | null;
  kind?: string;
  name?: string;
  ev: string;
  t?: string;
  ok?: boolean;
  reason?: string;
};
export type Doc = { accounts: { [id: string]: Account }; log: LogLine[]; range: string; team: string };
export type AccountRow = {
  id: string;
  kind: string;
  state: string;
  paused: boolean;
  sample: boolean;
  live: boolean;
  reason?: string | null;
  account?: string | null;
  label?: string | null;
  since?: string | null;
  cap?: number | null;
  lim: number[];
  rules: { spread: boolean; wait: boolean };
};
type Counted = { read?: number | string; written?: number | string; failed?: number | string };
type Per = { [object: string]: Counted | string | undefined };
type Run = {
  progress?: Per & { objects?: Per };
  state?: string;
  endedAt?: string;
  ended_at?: string;
};
export type TeamLine = { memberId?: string; id?: string; name?: string; access?: string; inviteEndsAt?: string | null };
type MeData = { state: string; sample?: boolean; product?: string; stoppedAt?: string };
export type MemberAccounts = { network?: boolean; email?: boolean };
export type Body = {
  ok?: boolean;
  state?: string;
  last4?: string;
  reason?: string;
  started?: boolean;
  available?: boolean;
  connected?: boolean;
  account?: string;
  since?: string;
  live?: boolean;
  cap?: number | string;
  cards?: Card[];
  me?: { admin?: boolean; reason?: string } | null;
  run?: Run | null;
  last?: Run;
  counts?: { [object: string]: number };
  data?: { members?: TeamLine[]; viewer?: { memberId?: string } | null } & MeData;
  members?: { [id: string]: MemberAccounts };
  error?: { message?: string; field?: string; code?: string };
  changes?: { field: string; after?: { url?: string; expiresAt?: string } }[];
};
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";
import { O01X } from "./data.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { connectorPick } from "./connector-pick.ts";

export let O01CONN: { refresh(): Promise<AccountRow[]>; accounts(): AccountRow[]; live(kind: string): boolean };
export let CONN: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  CONN = model();
}

function model() {
  /* ---------- the accounts other screens read (O01CONN), unchanged in what they answer ---------- */
  const ST = AppStore;
  /* a person's own accounts (li: messaging, pd: people search) start not connected; the sample of ?nostore=1 draws messaging connected */
  const SEED = (): Doc => ({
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
  const CD: Doc = ST ? ST.get("x.connections", SEED, 1) : SEED();
  O01CONN = {
    /* state: ok, fresh, fixed (connected), off (not connected), down (stopped); live: connected for real; sample: true while the account is the drawing.
     refresh(): asks the servers once (never with nostore=1) and resolves when the answers are in; a "o01conn" event fires on window after each answer. */
    /* the server serves no per-vendor account route (the messaging connector stands behind it): the people search's status and the
     member's own network account (their connection row, read as the card "Your ... account" reads it) are asked */
    refresh: () =>
      Promise.all([!PS.asked && !OFFLINE ? ((PS.asked = true), psStatus()) : 0, !ME.d && !OFFLINE ? loadMe() : 0]).then(
        () => O01CONN.accounts()
      ),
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
    live: (kind: string) =>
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
  const BDS: { init: boolean; available: boolean; reason: string | null; at: Date | null } = {
    init: false,
    available: false,
    reason: null,
    at: null
  };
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
  const OL: { connected: boolean; account: string | null; since: string | null; asked: boolean } = {
    connected: false,
    account: null,
    since: null,
    asked: false
  };
  const told = () => {
    try {
      window.dispatchEvent(new CustomEvent("o01conn"));
    } catch (e) {
      console.info("[app connections] event: " + e);
    }
  };
  async function getJson(url: string): Promise<Body> {
    const r = await fetch(url, { method: "GET" });
    let j: Body | null = null;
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
  const olReal = (id: string) => id === "ol" && !OFFLINE;
  /* the paid people search: GET /api/v3/people-search/status -> { live, cap }, no vendor call. Never with nostore=1. */
  const PS: { asked: boolean; answered: boolean; live: boolean; cap: number | null } = {
    asked: false,
    answered: false,
    live: false,
    cap: null
  };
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
  /** the icon of each kind of connector (server/connectors/kinds.ts) */
  const ICON: { [kind: string]: string } = {
    "crm": "database",
    "people-search": "search",
    "messaging": "send",
    "ai-steps": "sparkles",
    "file-reading": "file-text",
    "typing-suggestions": "text-cursor-input",
    "company-logos": "image",
    "sign-in": "key-round",
    "scheduled-jobs": "clock",
    "email": "mail"
  };
  const iconOf = (c: Card) => ICON[c.kind] || "plug",
    nameOf = (c: Card) => cap1(c.kindWords || c.kind);
  /* A server message may name a setting, a file or an address: the page never shows those. The detail goes to the console only. */
  const SECRETY = /[A-Z][A-Z0-9]*_[A-Z0-9_]+|https?:\/\/|~\/|\.key\b|\/[\w.-]+\/[\w.-]+|environment variable/i;
  function safeMsg(m: unknown, fallback: string) {
    const t = String(m || "").trim();
    if (!t || SECRETY.test(t)) {
      if (t) console.info("[app connections] " + t);
      return fallback;
    }
    return t;
  }
  const cap1 = (s: string | null | undefined) => {
    const t = String(s || "");
    return t ? t[0].toUpperCase() + t.slice(1) : t;
  };
  const keyOf = (c: Card) => c.kind + "/" + c.name;
  /* A person's own accounts in x.connections, the signed-in person's own document (the state route keeps one per person and
   answers only the caller's: routes/v3/state.ts PERSONAL): messaging (li) and the people search (pd). Their card says the account's own state
   over the connector's: "off" is not connected until the person connects it in the connector's window or a test passes.
   A card with noAccount (the sample people search, the dry run: no outside account) has no own account: the server's state stands. */
  const OWN: { [kind: string]: string } = { "messaging": "li", "people-search": "pd" };
  /* the live document of x.connections, read at each use: the store may hand a newer copy after this file loaded */
  const doc = (): Doc => {
    const d = ST && !OFFLINE ? ST.get("x.connections", SEED, 1) : CD;
    if (!d.accounts) d.accounts = SEED().accounts;
    return d;
  };
  const ownOf = (c: Card) => (!c.noAccount && OWN[c.kind] && doc().accounts[OWN[c.kind]]) || null;
  /* The hourly check writes into x.connections: accounts.<id>.state "down" with .reason and .downAt when an account stops, and one
   line per check in log: { at, id, ev: "check", ok } (ev "stop" when it stops). An own account that stopped is "stopped". */
  /* the messaging connector's own account is the member's network account: its connection row connected (meOn), it is not "off" */
  const view = (c: Card): Card => {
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
  const cards = () => (N.cards || []).map(view);
  /** the connectors in the order the page draws them */
  const groups = () => {
    const all = cards(),
      on = (c: Card) => c.state === "connected",
      off = (c: Card) => c.state === "switched off";
    return { attention: all.filter(c => !on(c) && !off(c)), connected: all.filter(on), off: all.filter(off) };
  };
  const N: {
    cards: Card[] | null;
    me: { admin?: boolean; reason?: string } | null;
    err: string;
    busy: { [key: string]: boolean };
    msg: { [key: string]: Said | null };
    /** the opened connector, the opened line of the history, the part of the page shown */
    open: string | null;
    event: string | null;
    tab: string;
    all: { done: number; of: number } | null;
    /** the open repair window, and whether a connector's own window lies over the page */
    repair: { key: string; step: number; res: Said | null } | null;
    win: boolean;
  } = {
    cards: null,
    me: null,
    err: "",
    busy: {},
    msg: {},
    open: null,
    event: null,
    tab: "connectors",
    all: null,
    repair: null,
    win: false
  };
  /** the sample of ?nostore=1, as the picked page draws it */
  const card0 = (
    kind: string,
    kindWords: string,
    name: string,
    label: string,
    state: string,
    can: string[],
    more: { noAccount?: boolean } = {}
  ): Card => ({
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
    if (APP && document.body.dataset.cur === "o01-connections") APP.redraw();
  };
  const PICK = connectorPick({ redraw, reload: () => location.reload(), say: safeMsg });
  function load() {
    if (OFFLINE) {
      N.cards = N.cards || SAMPLE();
      N.me = { admin: true };
      redraw();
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
  async function post(
    url: string,
    body?: { [field: string]: string | undefined },
    extra?: { [header: string]: string }
  ): Promise<{ status: number; j: Body | null }> {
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
  const why = (r: { status: number; j: Body | null }, fb: string) =>
    safeMsg(r && r.j && (r.j.reason || (r.j.error && r.j.error.message)), fb);
  /* ---------- the signed-in member's own network account: its connection row (GET /api/screens/connect-signin?a=li, the
   member is the session's), the one source of the network account other screens read through O01CONN ("li"). Connect, or Sign in again when it stopped, asks the action connect-connection for a sign-in link
   (the server takes the member from the session: the page names only the product) and opens it; the line is read again
   every 5 seconds until the account is connected or the link expires. A read that fails forgets the last answer; a failed
   read is asked again by refresh(), by Try again and when the screen is drawn anew. A sample row is never connected.
   Never with nostore=1. ---------- */
  const ME: {
    d: MeData | null;
    failed: boolean;
    reading: Promise<void> | null;
    busy: boolean;
    msg: { ok: boolean; t: string } | null;
    link: string | null;
    wait: ReturnType<typeof setTimeout> | 0;
  } = { d: null, failed: false, reading: null, busy: false, msg: null, link: null, wait: 0 };
  const ME_STATE: { [state: string]: [string, string] } = {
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
  function followMe(until: number) {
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
      r.status === 200 && r.j && r.j.ok ? ((r.j.changes || []).find(c => c.field === "signInLink") || {}).after : null;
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
  /** the signed-in person's own account in words: its state, what it means and what its button does ("" for none) */
  function own(): { tone: Tone; state: string; line: string; does: string } | null {
    if (!ME.d) return null;
    const { state, sample, stoppedAt } = ME.d;
    if (meOn())
      return {
        tone: "success",
        state: "Connected",
        line: "Your own account is connected: sends go from it.",
        does: ""
      };
    if (sample)
      return {
        tone: "warning",
        state: "Sample",
        line: "A sample account is drawn here: connect your own to send from it.",
        does: "Connect"
      };
    if (state === "stopped" || state === "out of date")
      return {
        tone: "error",
        state: "Needs signing in again",
        line: `It stopped${stoppedAt ? ` at ${when(stoppedAt)}` : ""}. Sign in again to send from it.`,
        does: "Sign in again"
      };
    return {
      tone: "warning",
      state: cap1(state),
      line: "Connect it to send from your own account. You sign in on the network's own page: this app never sees your password.",
      does: "Connect"
    };
  }

  /** the state of a connector: the tone and words of its badge, and the short word a screen reader hears on its line */
  const STATE: { [state: string]: [tone: Tone, words: string, short: string] } = {
    "connected": ["success", "Connected", "Connected"],
    "waits for its key": ["warning", "Waits for its key", "Waits"],
    "not connected": ["warning", "Not connected", "Not connected"],
    "failed": ["error", "Failed", "Failed"],
    "stopped": ["error", "Stopped", "Stopped"],
    "switched off": ["neutral", "Switched off", "Off"]
  };
  const stateOf = (c: Card) => STATE[c.state] || ["neutral", cap1(c.state), cap1(c.state)];
  /** whether this person may type a key: the administrator, or a connector that lets everyone */
  const types = (c: Card) => (c.can || []).includes("put-key") || !!N.me?.admin;
  /** what a connector that is not connected waits for */
  const waits = (c: Card) =>
    c.state === "stopped"
      ? `Stopped${c.downAt ? ` at ${when(c.downAt)}` : ""}: ${safeMsg(c.reason, "the hourly check could not reach the account")}.`
      : c.state === "failed"
        ? `The last test failed: ${safeMsg(c.reason, "no reason was given")}.`
        : c.state === "waits for its key"
          ? "Paste its key below and press Test."
          : c.state === "not connected"
            ? "Your own account is not connected yet. Press Connect: its window tests it and connects it."
            : c.state === "switched off"
              ? `${types(c) ? "Pick a service" : "An administrator picks a service"} to turn it on.`
              : "";
  const when = (v: string | null | undefined) => {
    const d = v ? new Date(v) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    const t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return d.toDateString() === new Date().toDateString()
      ? t
      : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${t}`;
  };

  /* on a phone the history is below the connectors: the top bar's button goes to it */
  const toHistory = () => {
    const h = document.getElementById("o01cx-history");
    h?.scrollIntoView({ block: "nearest" });
    h?.focus();
  };
  const testAll = (K: App) => import("./connections/run.ts").then(run => run.testAll(K));
  document.addEventListener("click", e => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest("[data-cx-history]")) toHistory();
    else if (e.target.closest("[data-cx-all]:not([disabled])") && APP) testAll(APP);
  });

  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-connections"] = {
    title: "Connections",
    icon: "plug",
    nav: "o01-connections",
    states: [["loaded", "Loaded"]],
    crumbs: () => `<b>Connections</b>`,
    /* History is for the phone, where it is below the connectors (connections.css hides it elsewhere) */
    acts: (K: App) =>
      !N.cards || N.tab === "team"
        ? ""
        : `<button class="btn o01cx-to" data-cx-history>${K.ic("history")}<span class="lbl">History</span></button><button class="btn pri" data-cx-all ${N.all ? "disabled" : ""}>${N.all ? `Testing ${N.all.done} of ${N.all.of}` : `${K.ic("play")}<span class="lbl">Test all</span>${K.kbd("T")}`}</button>`,
    view: () => import("./connections/connections.tsx"),
    key(k, _e, K: App) {
      if (N.tab === "team") return;
      if (k === "t") testAll(K);
      else if (k === "h") toHistory();
      else return;
      return true;
    },
    /* Escape: a connector's own window first, then the opened line of the history, then the opened connector */
    esc() {
      const close = document.querySelector("[data-ck-veil] .ck-close");
      if (close instanceof HTMLElement) {
        close.click();
        return true;
      }
      if (N.event != null) N.event = null;
      else if (N.open) N.open = null;
      else return;
      redraw();
      return true;
    }
  };

  /** The page opens: the connectors are read once, the person's own account again until an answer came. */
  let asked = false;
  function open() {
    if (!asked) load();
    asked = true;
    if (!OFFLINE && !ME.d) loadMe();
  }

  return {
    N,
    ME,
    OFFLINE,
    API,
    PICK,
    OWN,
    open,
    load,
    redraw,
    cards,
    groups,
    doc,
    ownOf,
    keyOf,
    nameOf,
    iconOf,
    stateOf,
    types,
    waits,
    when,
    own,
    signIn,
    loadMe,
    getJson,
    post,
    why,
    safeMsg
  };
}
