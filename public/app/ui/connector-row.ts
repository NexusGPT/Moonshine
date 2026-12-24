/* One row of Connections in words (connections/row.tsx draws it): the part of the app as a recruiter says it, its state, and
   the one thing to do next, which opens the connector's own window (connector-window.ts). */
import type { Tone } from "./screen-connections.ts";

export type Logo = { box: string; paths?: string[][] };
export type Card = {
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
  testedAt?: string | null;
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
export type RowView = {
  admin: boolean;
  /** the network's name of the settings: the messaging service is known by it */
  network: string;
  reason: (message: unknown, fallback: string) => string;
  when: (at: string | null | undefined) => string;
};

/* each part: its icon, its name, and what it does for the person */
const PARTS: { [kind: string]: [string, string, string] } = {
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

/* each state: its colour, its word, the main action, and whether a member can do it (with the key the server keeps, or on
   their own account) */
const STATES: { [state: string]: [tone: Tone, state: string, action: string, anyone: boolean] } = {
  "connected": ["success", "Connected", "Change", false],
  "waits for its key": ["warning", "Not connected", "Connect", false],
  "not connected": ["warning", "Not connected", "Connect", true],
  "failed": ["error", "Failed", "Try again", true],
  "stopped": ["error", "Stopped", "Reconnect", true],
  "switched off": ["neutral", "Off", "Connect", false]
};

const SAMPLE: (typeof STATES)[string] = ["neutral", "Sample data", "Connect", false];

/** The name of a part of the app, as a recruiter says it. */
export const partName = (kind: string, network: string) =>
  PARTS[kind]?.[1] || (kind === "messaging" ? `${network} messages` : kind);

function why(c: Card, v: RowView) {
  if (c.state === "stopped")
    return `Stopped${c.downAt ? ` at ${v.when(c.downAt)}` : ""}: ${v.reason(c.reason, "the hourly check could not reach the account")}. On hold: ${ON_HOLD[c.kind] ?? "what it does"}.`;
  if (c.state === "failed") return `The last test failed: ${v.reason(c.reason, "no reason was given")}.`;
  if (c.state === "not connected") return "Your own account is not connected yet.";
  if (c.state === "waits for its key" && !v.admin) return "An administrator connects it.";
  if (c.held)
    return v.admin
      ? "Scheduled searches wait: they cost money. Press Change, then Connect, to let them run."
      : "Scheduled searches wait for an administrator.";
  if (c.state === "connected" && c.account && v.admin) return `Connected as ${c.account}.`;
  return "";
}

export function connectorRow(c: Card, v: RowView) {
  const [icon, , does] = PARTS[c.kind] ?? ["plug", "", ""],
    [tone, state, action, anyone] = (isSample(c) ? SAMPLE : STATES[c.state]) ?? ["neutral", c.state, "Connect", false],
    fixed = ON_SERVER.includes(c.kind);
  return {
    icon,
    name: partName(c.kind, v.network),
    does,
    tone,
    state,
    /** the button of the row; "" when this person can do nothing here */
    action: !fixed && (v.admin || anyone) ? action : "",
    fixed,
    /** the service shows itself broken: it can be left from the row */
    broken: !fixed && (c.state === "failed" || c.state === "stopped"),
    why: why(c, v)
  };
}

/** The rows in groups, what is left to do first: needs attention, on invented data, switched off, then what works. */
export function connectorGroups(cards: Card[]) {
  const works = (c: Card) => c.state === "connected",
    off = (c: Card) => c.state === "switched off";
  return {
    attention: cards.filter(c => !works(c) && !off(c)),
    sample: cards.filter(isSample),
    off: cards.filter(off),
    connected: cards.filter(c => works(c) && !isSample(c))
  };
}
