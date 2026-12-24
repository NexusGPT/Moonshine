/* "Get set up" on Home, for the administrator: the CRM first, then the people search, messaging, AI and a first need, each with
   where it stands and the one thing to do next; and the way to clear the sample agency. The order guides and locks nothing. What
   is set up is the server's answer (GET /api/v3/setup), read before the page is drawn (main.ts), so Home never moves under a
   click. Gone once every part is done or done without, and the sample is cleared. */
import type { SetupAnswer, SetupPart, Skippable } from "../../../src/contracts/setup.ts";
import { actOn, logoOf, PARTS, partName, type RowKit } from "./connector-row.ts";
import { COPY_ACTS, copyView, copyWords } from "./crm-copy-state.ts";
import { answerOf } from "./read-ahead.ts";
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";

export type Kit = RowKit & { redraw: () => void };
type Setup = Extract<SetupAnswer, { admin: true }>;

export const SETUP_URL = "/api/v3/setup";
const FAILED = "The sample data could not be cleared. Nothing was deleted; try again in a moment.";

let sure = false,
  busy = false,
  failed = "";

function setup(): SetupAnswer {
  const a = answerOf(SETUP_URL);
  return a.status === 200 ? JSON.parse(a.responseText) : { admin: false };
}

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
const check = (K: Kit) => ({ icon: K.ic("check"), tone: "good" });
const told = (K: Kit, said: string) => `<span class="ck-sr">${K.esc(said)}</span>`;

/** The parts in the order they help: the CRM's people come first, and everything after works better with them. */
const ORDER = [
  { kind: "crm", step: "crm", skip: "We don't use a CRM" },
  { kind: "people-search", step: "search" },
  { kind: "messaging", step: "messaging" },
  { kind: "ai-steps", step: "ai", skip: "Work without AI" }
] as const;
const without = (kind: string, skipped: Skippable[]) => skipped.some(s => s === kind);

const isDone = ({ steps, copy }: Setup, step: keyof Setup["steps"]) =>
  steps[step] || (step === "crm" && copy?.state === "whole");

function partRow(K: Kit, state: Setup, { kind, step, ...o }: (typeof ORDER)[number]): Row {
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
      does: `data-go="o01-connections"`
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
    act: { says: "Connect", name: actOn("Connect", kind, network), does: `data-go="o01-connections"` }
  };
}
/** Never waits for another part, and never done where it shows: with a need of their own, Home is not empty and the row is gone. */
const needRow = (K: Kit): Row => ({
  kind: "need",
  name: "First need",
  logos: [],
  account: null,
  tile: { icon: K.ic("briefcase"), tone: "t-soft" },
  how: "",
  act: { says: "Create", name: "Create first need", does: `data-go="o01-newneed"` }
});

function rowHtml(K: Kit, r: Row, main: boolean) {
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

/**
 * The card, "" when there is nothing left to set up or the person is not the administrator.
 * @param o empty: Home has no need yet, so the card is the page: what is done stays, with its check
 */
export function setupCard(K: Kit, { empty = false }: { empty?: boolean } = {}, state: SetupAnswer = setup()) {
  if (!state.admin) return "";
  const { steps, skipped, sample } = state;
  const rows = ORDER.filter(p => !without(p.kind, skipped) && (empty || !isDone(state, p.step))).map(p =>
    partRow(K, state, p)
  );
  if (empty || !steps.need) rows.push(needRow(K));
  const next = sure ? null : rows.find(r => r.act);
  if (!rows.length && !sample) return "";
  const list = rows.length ? `<ol>${rows.map(r => rowHtml(K, r, r === next)).join("")}</ol>` : "";
  const clear = !sample
    ? ""
    : sure
      ? `<div class="setup-clear" role="group" aria-label="Clear the sample data"><p>This deletes the sample need, its ten people and their messages, sequence and tasks. What you made stays. It can’t be undone.</p><button class="btn sm" data-setup-keep ${busy ? "disabled" : ""}>Keep it</button><button class="btn sm pri" data-setup-clear ${busy ? "disabled" : ""}>Delete the sample</button></div>`
      : `<div class="setup-clear"><p>The Data engineer need and its people are a sample to look around with.</p><button class="btn sm" data-setup-sure>Clear sample data</button></div>`;
  return `<section class="card setup-card"><h3>${rows.length ? "Get set up" : "Ready for your own work"}</h3>${list}${clear}${failed ? `<p class="setup-failed" role="alert">${K.esc(failed)}</p>` : ""}</section>`;
}

/** The buttons of the card under root. */
export function mountSetupCard(root: HTMLElement, K: Kit) {
  root.addEventListener("click", async e => {
    if (!(e.target instanceof Element) || busy) return;
    if (e.target.closest("[data-setup-sure]")) sure = true;
    else if (e.target.closest("[data-setup-keep]")) sure = false;
    else if (e.target.closest("[data-setup-clear]")) {
      busy = true;
      failed = "";
      K.redraw();
      try {
        await AppStore?.flush();
        const r = await fetch(`${SETUP_URL}/clear-sample`, { method: "POST" });
        if (r.ok) return location.reload();
        console.info(`[app setup] clear: ${r.status}`);
      } catch (err) {
        console.info(`[app setup] clear: ${err}`);
      }
      busy = false;
      failed = FAILED;
    } else return;
    K.redraw();
  });
}
