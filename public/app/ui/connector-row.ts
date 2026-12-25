/* One row of Connections in words (connections/row.tsx draws it): the part of the app as a recruiter says it, its state, and
   the one thing to do next, which opens the connector's own window (connector-window.ts). */
import type { TestFacts, WindowGroup } from "../../../server/connectors/contracts/_shapes.ts";
import type { Tone } from "./screen-connections.ts";

export type Logo = { box: string; paths?: string[][] };
/** What the server says of one connector, with what its last test found. */
export type Card = Omit<TestFacts, "field"> & {
  kind: string;
  kindWords?: string;
  name: string;
  label?: string;
  state: string;
  reason?: string | null;
  source: string | null;
  last4: string | null;
  /** whose account the last test signed in, in the connector's words */
  account?: string | null;
  /** the only people of a CRM that are copied; absent: everybody */
  group?: WindowGroup;
  testedAt?: string | null;
  /** the CRM's copy was refused then, though the last test of its key passed */
  refusedAt?: string | null;
  typedAt?: string | null;
  downAt?: string | null;
  can: string[];
  noAccount?: boolean;
  /** its data is invented */
  sample?: boolean;
  /** its scheduled searches wait for an administrator to connect it */
  held?: boolean;
  logo?: Logo;
};
/** The service shows invented data: it works, and nothing of the person's own is connected. */
export const isSample = (c: Card) => c.sample === true && c.state === "connected";
/** Set up here, so a test says something. A service nobody set up has nothing to test, and a sample one would always pass. */
export const canTest = (c: Card) =>
  /^(connected|failed)$/.test(c.state) && !isSample(c) && (c.can || []).includes("test");
export type RowView = {
  admin: boolean;
  /** the network's name of the settings: the messaging service is known by it */
  network: string;
  reason: (message: unknown, fallback: string) => string;
  when: (at: string | null | undefined) => string;
};

/** Each part: its icon, its name, and what it does for the person. */
export const PARTS: { [kind: string]: [string, string, string] } = {
  "people-search": ["search", "People search", "Finds people who fit a need"],
  "messaging": ["send", "", "Sends your messages and reads the replies"],
  "crm": ["database", "Your CRM", "Copies in your clients, contacts and needs"],
  "email": ["mail", "Email", "Sends invitations and sign-in codes"],
  "ai-steps": ["sparkles", "AI", "Reads job descriptions and CVs, and drafts messages"],
  "file-reading": ["file-text", "File reading", "Reads the CVs and documents you add"],
  "typing-suggestions": ["text-cursor-input", "Typing help", "Suggests the rest while you type"],
  "company-logos": ["image", "Company logos", "Shows each company's logo"],
  "sign-in": ["key-round", "Sign-in", "How your team signs in"],
  "scheduled-jobs": ["clock", "Scheduled jobs", "Runs the nightly work"]
};
/* the server binds these two at its start, and a wrong sign-in would lock everybody out: they are read here, not changed */
const ON_SERVER = ["sign-in", "scheduled-jobs"];
/* what waits while an account is stopped */
const ON_HOLD: { [kind: string]: string } = { "messaging": "messages, replies", "people-search": "searches" };

/* each state: its colour, its icon (a colour alone tells some people nothing), its word, the main action, and whether a member can
   do it (with the key the server keeps, or on their own account). A failure is told apart by what the last test found, with the
   icons of the connect window (_kit/connect-kit-answers.js): red is something to fix there, amber something to wait for */
type Look = [tone: Tone, sign: string, state: string, action: string, anyone: boolean];
const STATES: { [state: string]: Look } = {
  "connected": ["success", "check", "Connected", "Change", false],
  "waits for its key": ["warning", "key-round", "Waiting for its key", "Connect", false],
  "not connected": ["neutral", "unplug", "Not connected", "Connect", false],
  "failed": ["error", "circle-alert", "Failed", "Try again", true],
  "stopped": ["error", "circle-pause", "Stopped", "Reconnect", true],
  "switched off": ["neutral", "power-off", "Off", "Connect", false]
};
const SAMPLE: Look = ["neutral", "flask-conical", "Sample data", "Connect", false];
const MISSING: Look = ["error", "lock", "Permission missing", "Reconnect", false];
const FAILURES: { [code: string]: Look } = {
  "refused": ["error", "key-round", "Key refused", "Reconnect", false],
  "unavailable": ["warning", "cloud-off", "No answer", "Try again", true],
  "rate-limited": ["warning", "clock", "Asked to wait", "Try again", true]
};
/** Nobody's fault, and nothing to type: a press tests again. */
const canWait = (c: Card) => c.state === "failed" && (c.code === "unavailable" || c.code === "rate-limited");

function lookOf(c: Card): Look {
  if (isSample(c)) return SAMPLE;
  if (c.state === "failed" && c.code === "refused" && c.missing?.length) return MISSING;
  return (
    (c.state === "failed" && FAILURES[c.code ?? ""]) ||
    STATES[c.state] || ["neutral", "plug", c.state, "Connect", false]
  );
}
/** The state is the member's own account's, not the service's: each person connects theirs. */
const ownAccount = (c: Card) => c.kind === "messaging" && c.state === "not connected" && !c.noAccount;

/** The name of a part of the app, as a recruiter says it. */
export const partName = (kind: string, network: string) =>
  PARTS[kind]?.[1] || (kind === "messaging" ? `${network} messages` : kind);

/** An act with the part it is for, as a title or as a button's whole name: "Connect your CRM", "Connect people search". The
    network's name and "AI" keep their capitals. */
export const actOn = (act: string, kind: string, network = "") => {
  const name = partName(kind, network);
  return `${act} ${kind === "messaging" ? name : name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}`;
};

/** The one sentence of a row, only for what its state does not say. */
function why(c: Card, v: RowView, acts: boolean) {
  if (c.state === "stopped")
    return `Stopped${c.downAt ? ` at ${v.when(c.downAt)}` : ""}: ${v.reason(c.reason, "the hourly check could not reach the account")}. On hold: ${ON_HOLD[c.kind] ?? "what it does"}.`;
  if (c.held && c.state === "connected")
    return v.admin
      ? "Scheduled searches wait: they cost money. Press Change, then Connect, to let them run."
      : "Scheduled searches wait for an administrator.";
  if (c.state === "connected" || c.state === "switched off") return "";
  if (!acts && !v.admin && !ON_SERVER.includes(c.kind)) return "An administrator connects it.";
  if (ownAccount(c)) return "Your own account is not connected yet.";
  if (lookOf(c) !== STATES.failed) return "";
  const reason = v.reason(c.reason, "no reason was given").replace(/\.$/, "");
  /* it waits for a key or a setting: no test was run */
  if (c.code === "not-connected") return `${reason.slice(0, 1).toUpperCase()}${reason.slice(1)}.`;
  return `The last test failed: ${reason}.`;
}

export function connectorRow(c: Card, v: RowView) {
  const [icon, , does] = PARTS[c.kind] ?? ["plug", "", ""],
    look = lookOf(c),
    [tone, sign, state, action, anyone] = look,
    name = partName(c.kind, v.network),
    fixed = ON_SERVER.includes(c.kind),
    works = c.state === "connected",
    /* the CRM is the administrator's: nobody else has an account of their own there */
    acts = !fixed && (v.admin || ownAccount(c) || (anyone && c.kind !== "crm")),
    /* a service nobody chose is not named */
    named = c.state !== "switched off" && (c.state !== "not connected" || ownAccount(c) || !!c.source);
  return {
    icon,
    name,
    does,
    /** the service behind the part; "" when nobody chose one */
    by: named ? c.label || c.name : "",
    /** for an administrator: the account the service reached, or the permissions it lacks */
    who: named && v.admin && (works || canWait(c)) ? (c.account ?? "") : "",
    /** for an administrator: the group of people that is copied, when it is not everybody */
    group: named && v.admin && works ? (c.group?.label ?? "") : "",
    lacks: named && v.admin && look === MISSING ? (c.missing ?? []) : [],
    testAccount: named && v.admin && works && !!c.testAccount,
    tone,
    sign,
    state,
    /** the button of the row; "" when this person can do nothing here */
    action: acts ? action : "",
    /** the button's whole name */
    label: action === "Try again" ? `${action}: ${name}` : actOn(action, c.kind, v.network),
    /** it tests again from the row: there is nothing to type in a window */
    tries: acts && c.kind === "crm" && canWait(c),
    /** the next thing to do, not one that can wait */
    main: acts && !works && c.state !== "switched off" && !canWait(c),
    fixed,
    /** the service shows itself broken: it can be left from the row */
    broken: !fixed && (c.state === "failed" || c.state === "stopped"),
    why: why(c, v, acts)
  };
}

/** The one service that needs attention, in the head of the page. A copy that was refused is no test that failed. */
export function brokeSaid(c: Card, name: string, when: RowView["when"]) {
  if (c.refusedAt) return `The CRM copy of ${when(c.refusedAt)} was refused`;
  if (c.state === "failed") return `${name} failed its last test`;
  return `${name} ${c.state === "stopped" ? "stopped" : "needs attention"}`;
}

/** The rows in groups, what is left to do first: what broke, what was never connected, what is on invented data, what is switched
    off, then what works. */
export function connectorGroups(cards: Card[]) {
  const works = (c: Card) => c.state === "connected",
    off = (c: Card) => c.state === "switched off",
    never = (c: Card) => c.state === "not connected" || c.state === "waits for its key";
  return {
    attention: cards.filter(c => !works(c) && !off(c) && !never(c)),
    never: cards.filter(never),
    sample: cards.filter(isSample),
    off: cards.filter(off),
    connected: cards.filter(c => works(c) && !isSample(c))
  };
}
