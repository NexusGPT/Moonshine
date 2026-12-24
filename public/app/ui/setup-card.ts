/* "Get set up" on Home, for the administrator: the CRM first, then the people search, messaging, AI and a first need, each with
   where it stands and the one thing to do next; and the way to add the sample agency, or to clear it. The order guides and locks
   nothing. Each act happens over Home: the connect window opens there (connect-part.ts) and the first copy is followed there
   (crm-copy-state.ts). What is set up is the server's answer (GET /api/v3/setup), read before the page is drawn (main.ts), so Home
   never moves under a click. Gone once every part is done or done without, and the sample is cleared. */
import type { SetupAnswer, SetupPart, Skippable } from "../../../src/contracts/setup.ts";
import { connectPart } from "./connect-part.ts";
import { actOn, logoOf, PARTS, partName, type RowKit } from "./connector-row.ts";
import { COPY_ACTS, copyFollower, copyView, copyWords, type CopySeen } from "./crm-copy-state.ts";
import { near, one } from "./dom.ts";
import { answerOf, readAnew, SETUP_URL } from "./read-ahead.ts";
import { safeWords } from "./safe-words.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";

export type Kit = RowKit & { redraw: () => void; toast: (text: string) => void };
/** The server's answer, with the copy as this page sees it. */
type Setup = Omit<Extract<SetupAnswer, { admin: true }>, "copy"> & { copy: CopySeen };
type Seen = { admin: false } | Setup;

/** What is done to the sample, by its address, and what is said when that failed. */
const FAILED = {
  "clear-sample": "The sample data could not be cleared. Nothing was deleted; try again in a moment.",
  sample: "The sample could not be added."
};
type SampleAct = keyof typeof FAILED;

let sure = false,
  doing: SampleAct | null = null,
  failed: SampleAct | null = null,
  /* the copy as it is followed here; null until Home was shown */
  copy: ReturnType<typeof copyFollower> | null = null;
/** Parts just done without, which the answer that was read does not know yet. */
const gone = new Set<Skippable>();

function setup(): Seen {
  const a = answerOf(SETUP_URL);
  const state: SetupAnswer = a.status === 200 ? JSON.parse(a.responseText) : { admin: false };
  return state.admin
    ? { ...state, skipped: [...state.skipped, ...gone], copy: copy?.now() ?? state.copy }
    : { admin: false };
}
const running = (c: CopySeen) => !!c && c !== "unread" && c.state === "copying";

/** One row, before it is known whether its button is the black one. */
type Row = {
  kind: string;
  name: string;
  tile: { icon: string; tone: string };
  logos: SetupPart["logos"];
  account: string | null;
  /** HTML: where it stands, in words */
  how: string;
  skip?: string;
  /** null: nothing to do here now */
  act: { says: string; name: string; does: string } | null;
};
const check = (K: RowKit) => ({ icon: K.ic("check"), tone: "good" });
const told = (K: RowKit, said: string) => `<span class="ck-sr">${K.esc(said)}</span>`;

/** The parts in the order they help: the CRM's people come first, and everything after works better with them. */
const ORDER = [
  { kind: "crm", step: "crm", skip: "We don't use a CRM" },
  { kind: "people-search", step: "search" },
  { kind: "messaging", step: "messaging" },
  { kind: "ai-steps", step: "ai", skip: "Work without AI" }
] as const;
const without = (kind: string, skipped: Skippable[]) => skipped.some(s => s === kind);

const isDone = ({ steps, copy }: Setup, step: keyof Setup["steps"]) =>
  steps[step] || (step === "crm" && !!copy && copy !== "unread" && copy.state === "whole");

function partRow(K: RowKit, state: Setup, { kind, step, ...o }: (typeof ORDER)[number]): Row {
  const { account, logo, logos } = state.parts[kind],
    network = APPSERVICE.networkHead;
  const row = { kind, name: partName(kind, network), account, logos: logo ? [logo] : [] };
  if (isDone(state, step))
    return { ...row, tile: check(K), how: told(K, step === "crm" ? "Copied" : "Connected"), act: null };
  /* a CRM whose key works and that was never copied whole: how its first copy stands */
  if (kind === "crm" && state.copy) {
    const v = copyView(K, state.copy, { account: null, product: APPBRAND.name });
    const act = v.act && {
      says: COPY_ACTS[v.act],
      name: v.act === "reconnect" ? actOn(COPY_ACTS[v.act], kind) : `${COPY_ACTS[v.act]}: ${row.name}`,
      does: v.act === "reconnect" ? `data-setup-connect="${kind}"` : `data-setup-copy="${v.act}"`
    };
    return { ...row, tile: { icon: v.icon, tone: v.tone === "plain" ? "t-soft" : v.tone }, how: copyWords(K, v), act };
  }
  return {
    ...row,
    logos,
    account: null,
    tile: { icon: K.ic(PARTS[kind][0]), tone: "t-soft" },
    how: "",
    skip: "skip" in o ? o.skip : undefined,
    act: { says: "Connect", name: actOn("Connect", kind, network), does: `data-setup-connect="${kind}"` }
  };
}
/** Never waits for another part, and never done where it shows: with a need of their own, Home is not empty and the row is gone. */
const needRow = (K: RowKit): Row => ({
  kind: "need",
  name: "First need",
  logos: [],
  account: null,
  tile: { icon: K.ic("briefcase"), tone: "t-soft" },
  how: "",
  act: { says: "Create", name: "Create first need", does: `data-go="o01-newneed"` }
});

function rowHtml(K: RowKit, r: Row, main: boolean) {
  const e = K.esc,
    logos = r.logos.filter(l => l.paths?.length).map(l => logoOf(e, l));
  const act =
    r.act &&
    `<button class="btn sm${main ? " pri" : ""}" ${r.act.does} aria-label="${e(r.act.name)}">${r.act.says}</button>`;
  const skip = r.skip && `<button class="setup-link" data-setup-skip="${r.kind}">${r.skip}</button>`;
  return `<li class="${skip || (act && r.how) ? "two" : ""}" data-setup-row="${r.kind}" tabindex="-1"><span class="tile ${r.tile.tone}">${r.tile.icon}</span> <b>${e(r.name)}</b> ${
    logos.length ? `<span class="setup-logos">${logos.join("")}</span> ` : ""
  }${r.account ? `<span class="setup-who" title="${e(r.account)}">${e(r.account)}</span> ` : ""}${
    r.how ? `<span class="setup-how ${r.tile.tone}">${r.how}</span> ` : ""
  }${act ? `<span class="setup-do">${skip ?? ""} ${act}</span>` : ""}</li>`;
}

/** One quiet link, under the card: it adds invented records, so it is never the next step. */
const lookAround = () =>
  `<p class="setup-sample"><button class="setup-link" data-setup-sample ${doing ? "disabled" : ""}>${doing === "sample" ? `<i class="o01cx-spin"></i><span class="ck-sr">Adding</span>` : ""}<span>Look around with a sample agency</span></button>${failed === "sample" ? `<span class="setup-failed" role="alert">${FAILED.sample}</span>` : ""}</p>`;
function clearing() {
  const off = doing ? "disabled" : "";
  const asks = sure
    ? `<div class="setup-clear" role="group" aria-label="Clear the sample data"><p>This deletes the sample need, its ten people and their messages, sequence and tasks. What you made stays. It can’t be undone.</p><button class="btn sm" data-setup-keep ${off}>Keep it</button><button class="btn sm pri" data-setup-clear ${off}>Delete the sample</button></div>`
    : `<div class="setup-clear"><p>The Data engineer need and its people are a sample to look around with.</p><button class="btn sm" data-setup-sure>Clear sample data</button></div>`;
  return failed === "clear-sample" ? `${asks}<p class="setup-failed" role="alert">${FAILED["clear-sample"]}</p>` : asks;
}

/**
 * The card, "" when there is nothing left to set up or the person is not the administrator.
 * @param o empty: Home has no need yet, so the card is the page: what is done stays, with its check
 */
export function setupCard(K: RowKit, { empty = false }: { empty?: boolean } = {}, state: Seen = setup()) {
  if (!state.admin) return "";
  const { steps, skipped, sample } = state;
  const rows = ORDER.filter(p => !without(p.kind, skipped) && (empty || !isDone(state, p.step))).map(p =>
    partRow(K, state, p)
  );
  if (empty || !steps.need) rows.push(needRow(K));
  if (!rows.length && !sample) return "";
  const next = sure ? null : rows.find(r => r.act);
  const list = rows.length ? `<ol>${rows.map(r => rowHtml(K, r, r === next)).join("")}</ol>` : "";
  return `<section class="card setup-card"><h3>${rows.length ? "Get set up" : "Ready for your own work"}</h3>${list}${sample ? clearing() : ""}</section>${empty && state.mayAddSample ? lookAround() : ""}`;
}

/* ---------- what a press does ---------- */
const onHome = () => !!document.querySelector(".scr.v-o01-home");
/** The focus on a row's button, or on the row while it has none; on the next step when the row is gone. */
function focusRow(kind: string, button = ".btn") {
  const row = one(document, `[data-setup-row="${kind}"]`);
  const to = row ? (one(row, button) ?? one(row, ".btn") ?? row) : one(document, ".setup-card .btn.pri");
  to?.focus({ preventScroll: true });
}
/** Draws Home again. It is drawn as a whole, so the focus is put back on the row it was on. */
export function redrawHome(K: Pick<Kit, "redraw">) {
  if (!onHome()) return;
  const at = document.activeElement,
    row = at?.closest("[data-setup-row]")?.getAttribute("data-setup-row");
  K.redraw();
  if (row) focusRow(row, at?.hasAttribute("data-setup-skip") ? "[data-setup-skip]" : ".btn");
}

/** Follows the copy from here on. What was followed before says nothing of a key or a CRM that was just connected. */
function followAnew(K: Kit, copied: () => void) {
  copy?.leave();
  let ran = false;
  const follower: ReturnType<typeof copyFollower> = copyFollower({
    here: onHome,
    redraw() {
      const runs = running(follower.now());
      if (ran && !runs) copied();
      ran = runs;
      redrawHome(K);
    }
  });
  copy = follower;
  return follower;
}

const connect = (K: Kit, kind: string, opener: HTMLElement, copied: () => void) =>
  connectPart(kind, {
    redraw: () => redrawHome(K),
    say: (message, fallback) => safeWords(message, fallback, true),
    opener,
    async answered(a) {
      if (a.result !== "connected" || kind !== "crm") return;
      const follower = followAnew(K, copied);
      if (a.copy) await follower.start();
    }
  });

/* as long as the row takes to fold (setup-card.css) */
const FOLD = 180;
/** The agency does without a part. The row folds away while it is saved, with no question: connecting the part undoes it. */
async function doWithout(K: Kit, part: Skippable, row: HTMLElement) {
  if (gone.has(part)) return;
  gone.add(part);
  const next = row.nextElementSibling?.getAttribute("data-setup-row") ?? "";
  const saving = fetch(`${SETUP_URL}/skip`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ part })
  }).then(
    r => r.ok,
    () => false
  );
  row.classList.add("goes");
  await new Promise(done => setTimeout(done, FOLD));
  if (onHome()) {
    K.redraw();
    focusRow(next);
  }
  if (await saving) {
    /* the other screens read the skips from the start answer, which was read before this one */
    if (APPBOOT?.app) APPBOOT.app.skipped = [...new Set([...(APPBOOT.app.skipped ?? []), part])];
    if ((await readAnew(SETUP_URL)).status === 200) gone.delete(part);
    return;
  }
  gone.delete(part);
  K.toast("Not saved. Try again.");
  if (!onHome()) return;
  K.redraw();
  focusRow(part, "[data-setup-skip]");
}

/** Adds or clears the sample. It changes records this page holds too, so what is not saved yet is saved first, and the page is
    read again after. */
async function changeSample(K: Kit, act: SampleAct) {
  doing = act;
  failed = null;
  K.redraw();
  try {
    await AppStore?.flush();
    const r = await fetch(`${SETUP_URL}/${act}`, { method: "POST" });
    if (r.ok) return location.reload();
    console.info(`[app setup] ${act}: ${r.status}`);
  } catch (err) {
    console.info(`[app setup] ${act}: ${err}`);
  } finally {
    doing = null;
  }
  failed = act;
  if (!onHome()) return;
  K.redraw();
  one(document, act === "sample" ? "[data-setup-sample]" : "[data-setup-clear]")?.focus();
}

/** Home is opened, not only drawn again: what is set up may have changed on another screen. */
async function openAnew(K: Kit, copied: () => void) {
  /* it was drawn with what was seen when Home was left */
  const known = copy !== null,
    stale = sure || !!failed || !!copy?.now();
  followAnew(K, copied);
  sure = false;
  failed = null;
  const before = answerOf(SETUP_URL);
  if (!known || (before.status === 200 && !setup().admin)) return;
  await readAnew(SETUP_URL);
  const changed = answerOf(SETUP_URL).responseText !== before.responseText;
  if (changed) copied(); /* a copy may have ended meanwhile */
  if (stale || changed) redrawHome(K);
}

/**
 * The buttons of the card under root, and the copy it follows, each time Home is drawn.
 * @param copied a copy ended, or may have: what Home counts of the CRM is not true any more
 */
export function mountSetupCard(root: HTMLElement, K: Kit, copied: () => void) {
  if (!copy || root.parentElement?.classList.contains("fresh")) void openAnew(K, copied);
  const state = setup();
  /* a copy that ended is told by the answer, which knows whether the key works again since */
  if (
    state.admin &&
    !state.steps.crm &&
    (running(state.copy) || (state.copy !== "unread" && state.copy?.state === "none"))
  )
    copy?.follow();
  root.addEventListener("click", e => {
    const press = (what: string) => near(e, `[data-setup-${what}]`);
    if (doing) return;
    const connects = press("connect"),
      skips = press("skip"),
      copies = press("copy"),
      row = skips?.closest("li");
    if (connects || skips || copies) failed = null; /* said once: it goes with the next thing done */
    if (connects) return void connect(K, connects.dataset.setupConnect ?? "", connects, copied);
    if (skips && row) return void doWithout(K, skips.dataset.setupSkip === "crm" ? "crm" : "ai-steps", row);
    if (copies) return void (copies.dataset.setupCopy === "read" ? copy?.again() : copy?.start());
    if (press("sample")) return void changeSample(K, "sample");
    if (press("clear")) return void changeSample(K, "clear-sample");
    const asks = press("sure");
    if (!asks && !press("keep")) return;
    sure = !!asks;
    K.redraw();
    one(document, sure ? "[data-setup-keep]" : "[data-setup-sure]")?.focus();
  });
}
