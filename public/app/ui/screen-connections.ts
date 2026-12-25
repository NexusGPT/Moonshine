/* Connections without its drawing: the connectors of the settings file (GET /api/v3/connections), the signed-in person's own
   accounts, and what every other screen asks about them (O01CONN). connections/connections.tsx draws the page and
   connections/run.ts holds what its buttons do (test, connect, repair).
   A connector is named only by its kind, its name in the settings and the label the connector declares.
   With ?nostore=1 (the pages' own sample mode) no server is asked: the cards are an invented sample.

   O01CONN: accounts(), live(kind), refresh(), and the "o01conn" event after each answer. */
import type { App } from "../../../src/screen-types.ts";
import { connectorGroups, connectorRow, isSample, partName, type Card } from "./connector-row.ts";
export type { Card };
export type Tone = "success" | "warning" | "error" | "neutral";
/** what a test or a sign-in answered */
export type Said = { ok: boolean; t: string };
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
export type TeamLine = { memberId?: string; id?: string; name?: string; access?: string; inviteEndsAt?: string | null };
export type MemberAccounts = { network?: boolean; email?: boolean };
export type Body = {
  ok?: boolean;
  state?: string;
  last4?: string;
  reason?: string;
  connected?: boolean;
  account?: string;
  since?: string;
  live?: boolean;
  cap?: number | string;
  cards?: Card[];
  /** real sending (GET /api/v3/connections/live-sends) */
  on?: boolean;
  by?: string;
  /** GET /api/v3/people-search/balance */
  credits?: number | null;
  me?: { admin?: boolean; reason?: string } | null;
  data?: { members?: TeamLine[]; viewer?: { memberId?: string } | null } & MeData;
  members?: { [id: string]: MemberAccounts };
  error?: { message?: string; field?: string; code?: string };
};
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";
import { O01X } from "./data.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { connectorChoices } from "./connector-pick.ts";
import { connectionsDoc, ownOf, refusedCard, signInPage, signInWindow } from "./connect-part.ts";
import { copyFollower, type CopyView, lineView } from "./crm-copy-state.ts";
import { when } from "./when.ts";
import { accountSaid, type MeData } from "./own-account.ts";
import { safeWords } from "./safe-words.ts";

export let O01CONN: { refresh(): Promise<AccountRow[]>; accounts(): AccountRow[]; live(kind: string): boolean };
export let CONN: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  CONN = model();
}

function model() {
  /* ---------- the accounts other screens read (O01CONN), unchanged in what they answer ---------- */
  const ST = AppStore;
  const CD = connectionsDoc();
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
  const nameOf = (c: Card) => partName(c.kind, APPSERVICE.networkHead);
  const safeMsg = (m: unknown, fallback: string) => safeWords(m, fallback, !!N.me?.admin);
  const keyOf = (c: Card) => c.kind + "/" + c.name;
  /* The hourly check writes into x.connections: accounts.<id>.state "down" with .reason and .downAt when an account stops, and one
   line per check in log: { at, id, ev: "check", ok } (ev "stop" when it stops). An own account that stopped is "stopped". */
  /* the messaging connector's own account is the member's network account: its connection row connected (meOn), it is not "off" */
  /* a CRM that refused its key during the copy is one to reconnect, whatever its last test said */
  const canCopy = (c: Card) => c.state === "connected" && hasCopy(c);
  /** a CRM of the agency's own: what its copies did stays in the History, also after a test that failed */
  const hasCopy = (c: Card) =>
    c.kind === "crm" && /^(connected|failed)$/.test(c.state) && !isSample(c) && (c.can || []).includes("test");
  const view = (c: Card): Card => {
    const a = ownOf(c);
    if (a && a.state === "down")
      return {
        ...c,
        state: "stopped",
        reason: a.reason || "the hourly check could not reach the account",
        downAt: a.downAt || null
      };
    const copy = canCopy(c) && COPY.now();
    if (copy && copy !== "unread" && copy.state === "refused") return refusedCard(c, copy);
    return a && a.state === "off" && c.state === "connected" && c.kind === "messaging" && !meOn()
      ? { ...c, state: "not connected" }
      : c;
  };
  const cards = () => (N.cards || []).map(view);
  const groups = () => connectorGroups(cards());
  const N: {
    cards: Card[] | null;
    me: { admin?: boolean; reason?: string } | null;
    err: string;
    busy: { [key: string]: boolean };
    /** what a click has to say when the state of the row does not */
    says: { [key: string]: string };
    /** "Stop using it" was pressed on this kind: its words show, with the problem when it did not work */
    leaving: { kind: string; problem: string } | null;
    /** whether messages really leave, and who decides it; null while it says nothing (no service sends) */
    sending: { on: boolean; by: string } | null;
    /** "Turn on real sending" was pressed and waits for its second click */
    turning: boolean;
    /** what the people search's account has left; null when it does not say */
    credits: number | null;
    /** another service is in use: the page is read again once no window is open */
    stale: boolean;
    /** the opened line of the history, the part of the page shown */
    event: string | null;
    tab: string;
    all: { done: number; of: number } | null;
  } = {
    cards: null,
    me: null,
    err: "",
    busy: {},
    says: {},
    leaving: null,
    sending: null,
    turning: false,
    credits: null,
    stale: false,
    event: null,
    tab: "connectors",
    all: null
  };
  /** the sample of ?nostore=1, as the picked page draws it */
  const card0 = (
    kind: string,
    name: string,
    label: string,
    state: string,
    can: string[],
    more: { noAccount?: boolean; sample?: boolean } = {}
  ): Card => ({ kind, name, label, state, source: null, last4: null, can, ...more });
  const SAMPLE = () => [
    card0("crm", "sample", "Sample clients", "waits for its key", ["test"], { sample: true }),
    card0("people-search", "sample", "Sample people search", "connected", ["test"], { noAccount: true, sample: true }),
    card0("messaging", "dry-run", "Practice, nothing is sent", "connected", ["test"], {
      noAccount: true,
      sample: true
    }),
    card0("file-reading", "builtin", "Built-in file reading", "connected", ["test"]),
    card0("typing-suggestions", "off", "No typing suggestions", "switched off", []),
    card0("company-logos", "site", "Reads a company's own site", "connected", ["test"]),
    card0("sign-in", "local", "Accounts of this app", "connected", []),
    card0("scheduled-jobs", "timer", "Runs the nightly jobs", "connected", []),
    card0("ai-steps", "canned", "Sample answers, no AI yet", "connected", [], { sample: true }),
    card0("email", "off", "Email off", "switched off", [])
  ];
  const here = () => document.body.dataset.cur === "o01-connections";
  const redraw = () => {
    if (APP && here()) APP.redraw();
  };
  const COPY = copyFollower({ redraw, here });
  /** a label may say what the service does after its name: "Name: what it does" */
  const serviceOf = (c: Card) => c.label?.split(":")[0];
  /** how the copy of this CRM stands; null for a connector that copies nothing */
  const copyOf = (c: Card): CopyView | null =>
    canCopy(c) && !OFFLINE ? lineView(COPY.now(), APPBRAND.name, serviceOf(c)) : null;
  /** the state of the row says what was refused; under it, which copy that was and when the last whole one was */
  const refusedCopy = (c: Card) => {
    const copy = c.kind === "crm" && c.state === "failed" && COPY.now();
    if (!copy || copy === "unread" || copy.state !== "refused") return "";
    return `The copy of ${when(copy.at)} was refused.${copy.whole ? ` Last full copy ${when(copy.whole)}.` : ""}`;
  };
  const readChoices = () => connectorChoices({ reload: () => location.reload(), say: safeMsg });
  let CHOICES = readChoices();
  /** a service is in use, though a member may still have to sign in to it */
  const real = (kind: string) => cards().some(c => c.kind === kind && !!rowOf(c).by);
  /* neither holds back the rows: without an answer their line is not drawn */
  const quiet = (url: string): Promise<Body | null> =>
    getJson(url).catch(e => {
      console.info(`[app connections] ${url}: ${e}`);
      return null;
    });
  async function readSending() {
    const j = real("messaging") ? await quiet(`${API}/live-sends`) : null;
    N.sending = j && typeof j.on === "boolean" ? { on: j.on, by: j.by ?? "" } : null;
  }
  /* asked beside the page, for the service itself answers it */
  function readCredits() {
    N.credits = null;
    if (!real("people-search")) return;
    quiet("/api/v3/people-search/balance").then(j => {
      N.credits = j?.credits ?? null;
      redraw();
    });
  }
  function load() {
    if (OFFLINE) {
      N.cards = N.cards || SAMPLE();
      N.me = { admin: true };
      redraw();
      return Promise.resolve();
    }
    return CHOICES.with(getJson(API))
      .then(j => {
        N.cards = Array.isArray(j.cards) ? j.cards : [];
        N.me = j.me || null;
        N.err = "";
        /* its key may have passed a test since: the server is asked again, at the next draw */
        const copy = COPY.now();
        if (copy && copy !== "unread" && copy.state === "refused") COPY.leave();
        readCredits();
        return readSending();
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
            ME.msg = null; /* the card says it is connected */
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
    const to = await signInPage(ME.d.product, safeMsg);
    ME.busy = false;
    if ("problem" in to) {
      ME.msg = { ok: false, t: to.problem };
      return redraw();
    }
    const w = signInWindow(to.url);
    ME.link = w ? null : to.url;
    ME.msg = {
      ok: true,
      t: w
        ? "Finish signing in in the window that opened. This line changes when it is done."
        : "Open the sign-in page and finish signing in there. This line changes when it is done."
    };
    followMe(to.until);
    redraw();
  }
  /** the signed-in person's own account in words; null while there is nothing to do about it */
  const own = () =>
    ME.d
      ? accountSaid(ME.d, { admin: N.me?.admin !== false, cards: cards(), when, sends: N.sending?.on !== false })
      : null;
  const rowOf = (c: Card) => {
    const r = connectorRow(c, { admin: !!N.me?.admin, network: APPSERVICE.networkHead, reason: safeMsg, when });
    const left = c.kind === "people-search" && r.by ? N.credits : null;
    return left == null
      ? r
      : { ...r, who: `${left.toLocaleString("en-US")} ${left === 1 ? "credit" : "credits"} left` };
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
        : `<button class="btn o01cx-to" data-cx-history>${K.ic("history")}<span class="lbl">History</span></button><button class="btn" data-cx-all ${N.all ? "disabled" : ""}>${N.all ? `Testing ${N.all.done} of ${N.all.of}` : `${K.ic("play")}<span class="lbl">Test all</span>${K.kbd("T")}`}</button>`,
    view: () => import("./connections/connections.tsx"),
    key(k, _e, K: App) {
      if (N.tab === "team") return;
      if (k === "t") testAll(K);
      else if (k === "h") toHistory();
      else return;
      return true;
    },
    /* Escape: a connector's own window first, then the opened line of the history, then "Stop using it" waiting for its second click */
    esc() {
      const close = document.querySelector("[data-ck-veil] .ck-close");
      if (close instanceof HTMLElement) {
        close.click();
        return true;
      }
      if (N.event != null) N.event = null;
      else if (N.leaving) N.leaving = null;
      else if (N.turning) N.turning = false;
      else return;
      redraw();
      return true;
    }
  };

  /** The page opens: the connectors are read once, the person's own account again until an answer came. */
  let asked = false;
  /* a part was connected over another screen: what this one read before is old */
  document.addEventListener("app:connected", e => {
    asked = false;
    N.cards = null;
    CHOICES = readChoices();
    const kind = e instanceof CustomEvent && e.detail;
    if (kind === "messaging") loadMe();
    if (kind === "people-search") psStatus();
  });
  function open(): Promise<void> {
    COPY.leave(); /* opened from another screen: the copy is asked about again */
    const read = asked ? Promise.resolve() : load();
    asked = true;
    if (!OFFLINE && !ME.d) loadMe();
    return read;
  }

  return {
    N,
    ME,
    OFFLINE,
    API,
    choices: () => CHOICES,
    COPY,
    hasCopy,
    copyOf,
    refusedCopy,
    here,
    open,
    load,
    redraw,
    cards,
    groups,
    keyOf,
    nameOf,
    rowOf,
    isSample,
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
