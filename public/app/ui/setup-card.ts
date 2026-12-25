/* "Get set up" on Home, for the administrator: the CRM first, then the people search, messaging, AI and a first need, each with
   where it stands and the one thing to do next; and the way to clear a sample agency that is on this installation. The order
   guides and locks nothing. A part is connected over Home (not-connected.ts) and the first copy is followed there
   (crm-copy-state.ts). What is set up is the server's answer (GET /api/v3/setup), read before the page is drawn (main.ts), so
   Home never moves under a click. Gone once every part is done or done without. home/setup.tsx draws it.
   What needs a person about the CRM's copy (homeSaid: a refused key, who it kept, a day with no whole copy) is said once on Home, to everybody: in the CRM's row while the card
   shows it, else in a line of its own (copyLine). */
import type { SetupAnswer, SetupPart, Skippable } from "../../../src/contracts/setup.ts";
import { actOn, PARTS, partName } from "./connector-row.ts";
import { copyFollower, type CopySaid, copySaid, type CopySeen, homeSaid, lineView } from "./crm-copy-state.ts";
import { type Act, partState } from "./not-connected.ts";
import { answerOf, readAnew, SETUP_URL } from "./read-ahead.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";

type Page = { redraw(): void };
/** The server's answer, with the copy as this page sees it. */
type Setup = Omit<Extract<SetupAnswer, { admin: true }>, "copy"> & { copy: CopySeen };
export type Seen = { admin: false; copy: CopySeen } | Setup;

/** The question before the sample goes, the wait for the server, and that it refused. */
export const SETUP = { sure: false, busy: false, failed: false };
export function change(K: Page, v: Partial<typeof SETUP>) {
  if (SETUP.busy && !("busy" in v)) return;
  Object.assign(SETUP, v);
  K.redraw();
}

/** The copy as it is followed here; null until Home was shown. */
let copy: ReturnType<typeof copyFollower> | null = null;
/** The parts done without a moment ago, while the server has not said so yet. */
const gone = new Set<Skippable>();

function seen(): Seen {
  const a = answerOf(SETUP_URL);
  const state: SetupAnswer = a.status === 200 ? JSON.parse(a.responseText) : { admin: false, copy: null };
  const now = copy?.now() ?? state.copy ?? null;
  return state.admin ? { ...state, skipped: [...state.skipped, ...gone], copy: now } : { admin: false, copy: now };
}

/** The parts in the order they help: the CRM's people come first, and everything after works better with them. */
const ORDER = [
  { kind: "crm", step: "crm", skip: { part: "crm", says: "We don't use a CRM" } },
  { kind: "people-search", step: "search", skip: null },
  { kind: "messaging", step: "messaging", skip: null },
  { kind: "ai-steps", step: "ai", skip: { part: "ai-steps", says: "Work without AI" } }
] as const;

export type Row = {
  kind: string;
  icon: string;
  name: string;
  done: boolean;
  /** it worked and does not any more, for a cause of theirs to mend: its icon says it, in place of the check of what is done */
  broken: boolean;
  logos: SetupPart["logos"];
  account: string | null;
  /** where it stands, when there is more to say than its button does */
  said: CopySaid | null;
  /** the words that do without the part */
  skip: { part: Skippable; says: string } | null;
  act: Act | null;
};

/** The CRM in use. A label may say what the service does after its name: "Name: what it does". */
const crmName = () => partState("crm")?.label.split(":")[0];
/** What Home has to say of the copy. */
const saidOf = (now: CopySeen, admin: boolean) => homeSaid(now, admin, does, copy?.mine(), crmName());
const does = { start: () => void copy?.start(), again: () => copy?.again() };

/** No CRM is connected, or the agency does without one, and its people came from a file: they are here, so this step is done. */
const byFile = ({ parts, skipped, fromFile }: Setup) =>
  fromFile > 0 && (skipped.includes("crm") || parts.crm.state === "not connected");
const isDone = (state: Setup, step: keyof Setup["steps"]) => {
  const { steps, copy: c } = state;
  return steps[step] || (step === "crm" && ((!!c && c !== "unread" && c.state === "whole") || byFile(state)));
};

const fromFileSaid = ({ fromFile: n }: Setup) =>
  `${n.toLocaleString("en")} ${n === 1 ? "person" : "people"} from a file`;
function partRow(state: Setup, { kind, step, skip }: (typeof ORDER)[number]): Row {
  const { account, logo, logos } = state.parts[kind],
    network = APPSERVICE.networkHead,
    row = {
      kind,
      icon: PARTS[kind][0],
      name: partName(kind, network),
      account,
      broken: false,
      said: null,
      skip: null,
      act: null
    },
    done = isDone(state, step),
    /* a CRM whose key works and that was never copied whole: how its first copy stands. Later: only what Home has to say of it */
    line =
      kind !== "crm" || !state.copy
        ? null
        : done
          ? saidOf(state.copy, true)
          : (saidOf(state.copy, true) ?? copySaid(lineView(state.copy, APPBRAND.name, crmName()), true, does));
  if (kind === "crm" && !state.steps.crm && byFile(state))
    return { ...row, done, logos: [], account: fromFileSaid(state) };
  if (done && !line) return { ...row, done, logos: logo ? [logo] : [] };
  if (line) {
    const { act = null, ...said } = line;
    return {
      ...row,
      done,
      broken: said.tone === "bad",
      logos: logo ? [logo] : [],
      said,
      act: act && !act.busy ? { ...act, name: act.name ?? `${act.says}: ${row.name}` } : null
    };
  }
  return {
    ...row,
    done: false,
    logos,
    account: null,
    skip,
    act: { says: "Connect", name: actOn("Connect", kind, network), connect: kind }
  };
}
/** Never waits for another part, and never done where it shows: with a need of their own, Home is not empty and the row is gone. */
const NEED: Row = {
  kind: "need",
  icon: "briefcase",
  name: "First need",
  done: false,
  broken: false,
  logos: [],
  account: null,
  said: null,
  skip: null,
  act: { says: "Create", name: "Create first need", go: "o01-newneed" }
};

/**
 * The rows, and whether a sample is still there; null when there is nothing left to set up or the person is not the administrator.
 * @param o empty: Home has no need yet, so the card is the page: what is done stays, with its check
 */
export function setup({ empty = false }: { empty?: boolean } = {}, state: Seen = seen()) {
  if (!state.admin) return null;
  const { steps, skipped, sample } = state;
  const rows = ORDER.filter(
    p => (!skipped.some(s => s === p.kind) || (p.kind === "crm" && byFile(state))) && (empty || !isDone(state, p.step))
  ).map(p => partRow(state, p));
  if (empty || !steps.need) rows.push(NEED);
  return rows.length || sample ? { rows, sample } : null;
}

/** The row whose button is the black one: what broke, then the next step. */
export const leading = (rows: Row[]) => rows.find(r => r.broken && r.act) ?? rows.find(r => r.act && !r.done);

/** The line of Home about the CRM's copy; null when there is nothing to say, or the card says it in the CRM's row. */
export function copyLine(state: Seen = seen()): CopySaid | null {
  if (setup({}, state)?.rows.some(r => r.kind === "crm")) return null;
  return saidOf(state.copy, state.admin);
}

const onHome = () => document.body.dataset.cur === "o01-home";
/** Follows the copy from here on. What was followed before says nothing of a key or a CRM that was just connected. */
function followAnew(K: Page, ended: () => void) {
  copy?.leave();
  let ran = false;
  const follower = copyFollower({
    here: onHome,
    redraw() {
      const now = follower.now(),
        runs = !!now && now !== "unread" && now.state === "copying";
      if (ran && !runs) ended();
      ran = runs;
      if (onHome()) K.redraw();
    }
  });
  copy = follower;
}

let reread = async () => {};
/** Who was on hold is removed: the server is asked again how the copy stands, and Home counts its people again. */
export function heldGone(K: Page, ended: () => void) {
  followAnew(K, ended);
  ended();
  void reread();
}

/**
 * Home is opened, not only drawn again: what is set up may have changed on another screen.
 * @param ended a copy ended, or may have: what Home counts of the CRM is not true any more. Answers what to do when Home is left.
 */
export function openHome(K: Page, ended: () => void): () => void {
  const known = copy !== null,
    before = answerOf(SETUP_URL);
  followAnew(K, ended);
  reread = async () => {
    await readAnew(SETUP_URL);
    if (answerOf(SETUP_URL).responseText !== before.responseText) ended();
    if (onHome()) K.redraw();
  };
  /* the first Home was drawn with what was read a moment ago */
  if (known) void reread();
  const connected = (e: Event) => {
    if ("detail" in e && e.detail === "crm") followAnew(K, ended);
    if (onHome()) K.redraw();
  };
  document.addEventListener("app:connected", connected);
  return () => document.removeEventListener("app:connected", connected);
}
/** Each time Home is drawn: a first copy under way is followed. One that ended is told by the server's answer. */
export function followCopy() {
  const state = seen();
  if (!state.admin || state.steps.crm || !state.copy || state.copy === "unread") return;
  if (state.copy.state === "copying" || state.copy.state === "none") copy?.follow();
}

/** The agency does without a part: gone at once, with no question, since connecting the part undoes it. False: it was not saved. */
export async function doWithout(K: Page, part: Skippable): Promise<boolean> {
  if (gone.has(part)) return true;
  gone.add(part);
  K.redraw();
  const saved = await fetch(`${SETUP_URL}/skip`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ part })
  }).then(
    r => r.ok,
    () => false
  );
  if (saved) {
    /* the other screens read the skips from the start answer, which was read before this one */
    if (APPBOOT?.app) APPBOOT.app.skipped = [...new Set([...(APPBOOT.app.skipped ?? []), part])];
    if ((await readAnew(SETUP_URL)).status === 200) gone.delete(part);
    return true;
  }
  gone.delete(part);
  if (onHome()) K.redraw();
  return false;
}

/** Clears the sample. It changes records this page holds too, so what is not saved yet is saved first, and the page is read again. */
export async function clearSample(K: Page) {
  change(K, { busy: true, failed: false });
  try {
    await AppStore?.flush();
    const r = await fetch(`${SETUP_URL}/clear-sample`, { method: "POST" });
    if (r.ok) return location.reload();
    console.info(`[app setup] clear: ${r.status}`);
  } catch (err) {
    console.info(`[app setup] clear: ${err}`);
  }
  change(K, { busy: false, failed: true, sure: false });
}
