/* One row of Connections (screen-connections.ts): the part of the app in a recruiter's words, the service behind it, its
   state, and the one thing to do next. The whole row is that button (its ::after covers the row, lane-connections.css), and
   it opens the connector's own window (connector-window.ts): nothing expands or scrolls. */

import type { TestFacts } from "../../../server/connectors/contracts/_shapes.ts";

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
  testedAt?: string | null;
  typedAt?: string | null;
  downAt?: string | null;
  can: string[];
  noAccount?: boolean;
  /** its data is invented */
  sample?: boolean;
  logo?: Logo;
};
/** The service shows invented data: it works, and nothing of the person's own is connected. */
export const isSample = (c: Card) => c.sample === true && c.state === "connected";
/** Set up here, so a test says something. A service nobody set up has nothing to test, and a sample one would always pass. */
export const canTest = (c: Card) =>
  /^(connected|failed)$/.test(c.state) && !isSample(c) && (c.can || []).includes("test");
export type RowKit = { esc: (s: unknown) => string; ic: (name: string, cls?: string) => string };
export type RowView = {
  admin: boolean;
  /** the network's name of the settings: the messaging service is known by it */
  network: string;
  /** the words of "Stop using it"; null when there is no other service to go back to */
  leaveWords: string | null;
  /** the person pressed "Stop using it": its words show, with the problem when it did not work */
  leaving?: { problem: string } | null;
  testing?: boolean;
  /** another row of its group is the next step: its button is not black */
  quiet?: boolean;
  /** what the last click has to say, when the state does not say it already */
  says?: string | null;
  reason: (message: unknown, fallback: string) => string;
  when: (at: string | null | undefined) => string;
  /** drawn under the row */
  below?: string;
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

/* each state: its colour, its icon (a colour alone tells some people nothing), its word, the main action, and whether a member
   can do it (with the key the server keeps, or on their own account). A failure is told apart by what the last test found, with
   the icons of the connect window (_kit/connect-kit-answers.js): red is something to fix there, amber something to wait for */
type Look = [tone: string, icon: string, word: string, act: string, anyone: boolean];
const STATES: { [state: string]: Look } = {
  "connected": ["good", "check", "Connected", "Change", false],
  "waits for its key": ["warn", "key-round", "Waiting for its key", "Connect", false],
  "not connected": ["plain", "unplug", "Not connected", "Connect", false],
  "failed": ["bad", "circle-alert", "Failed", "Try again", true],
  "stopped": ["bad", "circle-pause", "Stopped", "Reconnect", true],
  "switched off": ["plain", "power-off", "Off", "Connect", false]
};
const SAMPLE: Look = ["plain", "flask-conical", "Sample data", "Connect", false];
const MISSING: Look = ["bad", "lock", "Permission missing", "Reconnect", false];
const FAILURES: { [code: string]: Look } = {
  "refused": ["bad", "key-round", "Key refused", "Reconnect", false],
  "unavailable": ["warn", "cloud-off", "No answer", "Try again", true],
  "rate-limited": ["warn", "clock", "Asked to wait", "Try again", true]
};
/** Nobody's fault, and nothing to type: a press tests again. */
const canWait = (c: Card) => c.state === "failed" && (c.code === "unavailable" || c.code === "rate-limited");

function lookOf(c: Card): Look {
  if (isSample(c)) return SAMPLE;
  if (c.state === "failed" && c.code === "refused" && c.missing?.length) return MISSING;
  return (
    (c.state === "failed" && FAILURES[c.code ?? ""]) || STATES[c.state] || ["plain", "plug", c.state, "Connect", false]
  );
}
/** The state is the member's own account's, not the service's: each person connects theirs. */
const ownAccount = (c: Card) => c.kind === "messaging" && c.state === "not connected" && !c.noAccount;

/** A service's logo, from its connector's own drawing. The name beside it says what it is. */
export const logoOf = (esc: RowKit["esc"], { box, paths = [] }: Logo) =>
  `<svg viewBox="${esc(box)}" aria-hidden="true">${paths.map(([fill, d]) => `<path fill="${esc(fill)}" d="${esc(d)}"/>`).join("")}</svg>`;

/** The name of a part of the app, as a recruiter says it. */
export const partName = (kind: string, network: string) =>
  PARTS[kind]?.[1] || (kind === "messaging" ? `${network} messages` : kind);
/** An act with the part it is for, as a title or as a button's whole name: "Connect your CRM", "Connect people search". The
    network's name and "AI" keep their capitals. */
export const actOn = (act: string, kind: string, network = "") => {
  const name = partName(kind, network);
  return `${act} ${kind === "messaging" ? name : name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}`;
};

/** The one sentence of a row, only for what its chip does not say. */
function why(c: Card, v: RowView, acts: boolean) {
  if (c.state === "stopped")
    return `Stopped${c.downAt ? ` at ${v.when(c.downAt)}` : ""}: ${v.reason(c.reason, "the hourly check could not reach the account")}. On hold: ${ON_HOLD[c.kind] ?? "what it does"}.`;
  if (c.state === "connected" || c.state === "switched off") return "";
  if (!acts && !v.admin && !ON_SERVER.includes(c.kind)) return "An administrator connects it.";
  if (ownAccount(c)) return "Your own account is not connected yet.";
  if (lookOf(c) !== STATES.failed) return "";
  const reason = v.reason(c.reason, "no reason was given").replace(/\.$/, "");
  /* it waits for a key or a setting: no test was run */
  if (c.code === "not-connected") return `${reason.slice(0, 1).toUpperCase()}${reason.slice(1)}.`;
  return `The last test failed: ${reason}.`;
}

/** The service behind the part, then the account it reached or the permission it lacks. A service nobody chose is not named. */
function service(K: RowKit, c: Card, v: RowView, named: boolean) {
  if (!named) return "";
  const e = K.esc,
    [lacks, ...more] = lookOf(c) === MISSING ? (c.missing ?? []) : [];
  const line = lacks
    ? `<small class="o01cx-who"><code>${e(lacks).replace(/\./g, ".<wbr>")}</code>${more.length ? ` +${more.length}` : ""}</small>`
    : c.account && (c.state === "connected" || canWait(c))
      ? `<small class="o01cx-who">${e(c.account)}</small>`
      : "";
  const pill =
    c.testAccount && c.state === "connected" ? `<i class="o01cx-pill">${K.ic("flask-conical")}Test account</i>` : "";
  return `<span>${e(c.label || c.name)}</span>${v.admin ? line + pill : ""}`;
}

export function connectorRow(K: RowKit, c: Card, v: RowView): string {
  const e = K.esc,
    [icon, , does] = PARTS[c.kind] ?? ["plug", "", ""],
    [tone, sign, state, action, anyone] = lookOf(c),
    name = partName(c.kind, v.network),
    id = `${c.kind}/${c.name}`,
    off = c.state === "switched off",
    fixed = ON_SERVER.includes(c.kind),
    /* the CRM is the administrator's: nobody else has an account of their own there */
    acts = !fixed && (v.admin || ownAccount(c) || (anyone && c.kind !== "crm")),
    broken = c.state === "failed" || c.state === "stopped",
    named = !off && (c.state !== "not connected" || ownAccount(c) || !!c.source),
    tries = c.kind === "crm" && canWait(c),
    leaves = !fixed && broken && v.leaveWords;
  const words = [why(c, v, acts), v.says].filter(Boolean).map(w => `<p class="o01cx-why" role="status">${e(w)}</p>`);
  const way = !leaves
    ? ""
    : v.leaving
      ? `<div class="o01cx-leave"><p>${e(v.leaveWords)}</p><button class="o01cx-btn" data-cx-leave-yes="${e(c.kind)}">Stop using it</button><button class="o01cx-btn" data-cx-stay>Keep it</button>${v.leaving.problem ? `<p class="o01cx-msg no" role="alert">${e(v.leaving.problem)}</p>` : ""}</div>`
      : `<div class="o01cx-leave"><button class="o01cx-link" data-cx-leave="${e(c.kind)}">Stop using it</button></div>`;
  const label = action === "Try again" ? `${action}: ${name}` : actOn(action, c.kind, v.network);
  const button = `<button class="o01cx-btn${action === "Change" || off || v.quiet || canWait(c) ? "" : " pri"}" ${tries ? "data-cx-try" : "data-cx-open"}="${e(id)}" aria-label="${e(label)}" ${v.testing ? "disabled" : ""}>${action}</button>`;
  return `<div class="o01cx-row${acts ? " can" : ""}" role="group" data-cx-tile="${e(id)}" aria-label="${e(name)}: ${e(v.testing ? "Testing" : state)}">
    <div class="o01cx-line"><span class="o01cx-tile">${c.logo && named ? logoOf(e, c.logo) : K.ic(icon)}</span><div class="o01cx-tt"><b>${e(name)}</b><small>${e(does)}</small></div>
    <span class="o01cx-by">${service(K, c, v, named)}</span>
    <span class="o01cx-chip ${v.testing ? "plain" : tone}">${v.testing ? `<i class="o01cx-spin"></i>Testing` : `${K.ic(sign)}${e(state)}`}</span>
    <span class="o01cx-do">${fixed ? "Set on the server" : acts ? button : ""}</span></div>
    ${words.join("")}${way}${v.below ?? ""}</div>`;
}

/** The rows in groups, what is left to do first: what broke, what was never connected (only its first row is the next step), what
    is on invented data, what is switched off, then what works. */
export function connectorGroups(K: RowKit, cards: Card[], view: (c: Card) => RowView): string {
  const works = (c: Card) => c.state === "connected",
    off = (c: Card) => c.state === "switched off",
    never = (c: Card) => c.state === "not connected" || c.state === "waits for its key";
  const group = (label: string, list: Card[], words = "") =>
    list.length || label === "Connected"
      ? `<section class="o01cx-card"><div class="o01cx-lab">${label} <span class="o01cx-n">${list.length}</span></div>${words && `<p class="o01cx-none">${K.esc(words)}</p>`}${list.map((c, i) => connectorRow(K, c, { ...view(c), quiet: i > 0 && never(c) })).join("")}</section>`
      : "";
  const own = cards.filter(c => works(c) && !isSample(c));
  return [
    group(
      "Needs attention",
      cards.filter(c => !works(c) && !off(c) && !never(c))
    ),
    group("Not connected", cards.filter(never)),
    group(
      "Sample data",
      cards.filter(isSample),
      "Invented, so you can look around. Connect your own to start working."
    ),
    group("Switched off", cards.filter(off)),
    group("Connected", own, own.length ? "" : "No connector is connected yet.")
  ].join("");
}
