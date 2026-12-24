/* "Get set up" on Home, for the administrator: the CRM first, then the people search, messaging, AI and a first need, each with
   where it stands and the one thing to do next; and the way to clear a sample agency that is on this installation. The order
   guides and locks nothing. A part is connected over Home (not-connected.ts) and the first copy is followed there
   (crm-copy-state.ts). What is set up is the server's answer (GET /api/v3/setup), read before the page is drawn (main.ts), so
   Home never moves under a click. Gone once every part is done or done without. home/setup.tsx draws it. */
import type { SetupAnswer, SetupPart, Skippable } from "../../../src/contracts/setup.ts";
import { actOn, PARTS, partName } from "./connector-row.ts";
import { copyFollower, copySaid, type CopySeen, copyView } from "./crm-copy-state.ts";
import type { Act, Said } from "./not-connected.ts";
import { answerOf, readAnew, SETUP_URL } from "./read-ahead.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";

type Page = { redraw(): void };
/** The server's answer, with the copy as this page sees it. */
type Setup = Omit<Extract<SetupAnswer, { admin: true }>, "copy"> & { copy: CopySeen };
export type Seen = { admin: false } | Setup;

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
  const state: SetupAnswer = a.status === 200 ? JSON.parse(a.responseText) : { admin: false };
  return state.admin
    ? { ...state, skipped: [...state.skipped, ...gone], copy: copy?.now() ?? state.copy }
    : { admin: false };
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
  logos: SetupPart["logos"];
  account: string | null;
  /** where it stands, when there is more to say than its button does */
  said: Said | null;
  /** the words that do without the part */
  skip: { part: Skippable; says: string } | null;
  act: Act | null;
};

const isDone = ({ steps, copy: c }: Setup, step: keyof Setup["steps"]) =>
  steps[step] || (step === "crm" && !!c && c !== "unread" && c.state === "whole");

function partRow(state: Setup, { kind, step, skip }: (typeof ORDER)[number]): Row {
  const { account, logo, logos } = state.parts[kind],
    network = APPSERVICE.networkHead,
    row = { kind, icon: PARTS[kind][0], name: partName(kind, network), account, said: null, skip: null, act: null };
  if (isDone(state, step)) return { ...row, done: true, logos: logo ? [logo] : [] };
  /* a CRM whose key works and that was never copied whole: how its first copy stands */
  if (kind === "crm" && state.copy) {
    const { act = null, ...said } = copySaid(copyView(state.copy, APPBRAND.name), true, {
      start: () => void copy?.start(),
      again: () => copy?.again()
    });
    return {
      ...row,
      done: false,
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
  const rows = ORDER.filter(p => !skipped.some(s => s === p.kind) && (empty || !isDone(state, p.step))).map(p =>
    partRow(state, p)
  );
  if (empty || !steps.need) rows.push(NEED);
  return rows.length || sample ? { rows, sample } : null;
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

/**
 * Home is opened, not only drawn again: what is set up may have changed on another screen.
 * @param ended a copy ended, or may have: what Home counts of the CRM is not true any more. Answers what to do when Home is left.
 */
export function openHome(K: Page, ended: () => void): () => void {
  const known = copy !== null,
    before = answerOf(SETUP_URL);
  followAnew(K, ended);
  const reread = async () => {
    await readAnew(SETUP_URL);
    if (answerOf(SETUP_URL).responseText !== before.responseText) ended();
    if (onHome()) K.redraw();
  };
  /* the first Home was drawn with what was read a moment ago; a member's answer never changes */
  if (known && (before.status !== 200 || seen().admin)) void reread();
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
