/* What People and Clients say where their rows would be, decided once for both. An empty list has four different reasons: no CRM
   is connected, its copy was never made or did not end well, it was copied and holds nobody, or the agency does without a CRM.
   Each has its own look and one thing to do. A copy that has something to say while the list has rows says it in one line above
   them: the rows stay. Both lists start and follow the copy with listCopy. */
import type { CopyState, SetupAnswer } from "../../../src/contracts/setup.ts";
import type { RowKit } from "./connector-row.ts";
import { connectPart } from "./connect-part.ts";
import { COPY_ACTS, type CopySeen, copyFollower, type CopyView, copyView, copyWords } from "./crm-copy-state.ts";
import { near } from "./dom.ts";
import { nothingConnected, type PartState, partState } from "./not-connected.ts";
import { answerOf, SETUP_URL } from "./read-ahead.ts";
import { safeWords } from "./safe-words.ts";
import { APPBOOT } from "./store.ts";
import { APPBRAND } from "./words.ts";

type List = "people" | "clients";
export type EmptyGiven = {
  crm: PartState;
  skipped: boolean;
  copy: CopySeen;
  /** a search or a filter is set */
  filtered: boolean;
  rows: number;
};
export type EmptySaid = { where: "body" | "above" | "none"; html: string };

/* the icon of an empty list, its words, and the button of the next thing to do */
const NOBODY: { [list in List]: [icon: string, words: string, act: string, says: string] } = {
  people: ["users", "No one here yet", `data-go="o01-search"`, "New search"],
  clients: ["building-2", "No client yet", `data-cls-newneed=""`, "New need"]
};
const block = (tile: { icon: string; tone: string }, words: string, act: string) =>
  `<div class="nc-block" data-list-said tabindex="-1"><span class="nc-tile ${tile.tone}">${tile.icon}</span><b>${words}</b>${act}</div>`;

/** Everything was read, and there is nobody. */
function nobody(K: RowKit, list: List) {
  const [icon, words, act, says] = NOBODY[list];
  return block(
    { icon: K.ic(icon), tone: "" },
    words,
    `<button type="button" class="btn pri" ${act}>${K.ic(list === "people" ? "search" : "plus")}${says}</button>`
  );
}
/** The one act of a copy; none for a member when it is the administrator's. */
function actOf(v: CopyView, admin: boolean, size: string) {
  if (!v.act || (v.act === "reconnect" && !admin)) return "";
  const does = v.act === "reconnect" ? `data-nc-connect="crm" aria-label="Reconnect CRM"` : `data-list-copy="${v.act}"`;
  return `<button type="button" class="btn ${size}" ${does}>${COPY_ACTS[v.act]}</button>`;
}
const viewOf = (K: RowKit, copy: CopySeen) =>
  copyView(K, copy, { account: null, product: APPBRAND?.name ?? "The app" });

/** What the list says of itself, and where: in the place of its rows, in a line above them, or nothing. */
export function emptyList(K: RowKit, list: List, given: EmptyGiven): EmptySaid {
  const { crm, copy, rows } = given;
  const nothing: EmptySaid = { where: "none", html: "" };
  if (!crm || (given.filtered && !rows)) return nothing;
  if (crm.state !== "ready") {
    if (rows) return nothing;
    return {
      where: "body",
      html: given.skipped ? nobody(K, list) : nothingConnected(K, "crm", "block", { state: crm })
    };
  }
  if (!copy) return nothing;
  const state = copy === "unread" ? copy : copy.state;
  if (rows && (state === "whole" || state === "none")) return nothing;
  if (state === "whole") return { where: "body", html: nobody(K, list) };
  const v = viewOf(K, copy);
  if (!rows)
    return {
      where: "body",
      html: block(v, state === "none" ? K.esc(v.said) : copyWords(K, v), actOf(v, crm.admin, "pri"))
    };
  return {
    where: "above",
    html: `<div class="list-above" data-list-said tabindex="-1"><span class="o01cx-cpt ${v.tone}">${v.icon}</span>${copyWords(K, v)}${actOf(v, crm.admin, "sm pri")}</div>`
  };
}

/** What the pages' own sample mode has of a copy: no server judges it there. */
type SampleStatus = {
  available?: boolean;
  run?: object | null;
  syncedAt?: string;
  lastFailed?: { endedAt: string } | null;
} | null;
function sampleCopy(s: SampleStatus | undefined): CopyState | null {
  if (!s) return null;
  const at = s.syncedAt ?? null;
  if (s.available === false) return { state: "none", people: 0, at };
  if (s.run) return { state: "copying", people: 0, at };
  if (s.lastFailed) return { state: "stopped", people: 0, at: s.lastFailed.endedAt };
  return { state: at ? "whole" : "none", people: 0, at };
}
/** A run keeps that its key was refused after the key works again. The setup answer, which an administrator has, knows better. */
function sinceSetup(copy: CopySeen): CopySeen {
  if (!copy || copy === "unread" || copy.state !== "refused") return copy;
  const a = answerOf(SETUP_URL);
  const setup: SetupAnswer | null = a.status === 200 ? JSON.parse(a.responseText) : null;
  return setup?.admin && setup.copy?.at === copy.at ? setup.copy : copy;
}
const runs = (c: CopySeen) => !!c && c !== "unread" && c.state === "copying";

/**
 * The CRM and its copy as one list sees them. open() when the list is opened, follow() each time it is drawn, press() on a click.
 * @param page live: the server answers, not the pages' own sample mode; here: the list is on screen; redraw: draws it
 *   again; ended: a copy ended, so its rows are not the newest any more; status: what the sample mode answers of the copy
 */
export function listCopy(
  list: List,
  page: {
    live: boolean;
    here: () => boolean;
    redraw: () => void;
    ended: () => void;
    status: () => SampleStatus | undefined;
  }
) {
  let known = false,
    ran = false,
    opening = false,
    holds = false,
    ended: string | null | undefined;
  /** A press on what the list says is followed by several drawings, which each take the pressed button away: the focus stays with
      the list, on the next thing to do, until the person moves on. */
  function keepFocus() {
    const at = document.activeElement;
    if (!holds || document.querySelector("[data-ck-veil]")) return;
    if (at && at !== document.body && !at.closest("[data-list-said], [data-nc]") && !at.matches("[data-t-card]")) {
      holds = false;
      return;
    }
    const said = document.querySelector(".nc-block") ?? document.querySelector(".list-above"),
      to = said?.querySelector(".btn") ?? said ?? document.querySelector("[data-t-card]");
    if (!(to instanceof HTMLElement) || to === at) return;
    if (!to.matches(".btn")) to.tabIndex = -1;
    to.focus({ preventScroll: true });
  }
  function redraw() {
    if (document.activeElement?.closest("[data-list-said], [data-nc]")) holds = true;
    page.redraw();
    keepFocus();
  }
  const copy: ReturnType<typeof copyFollower> = copyFollower({
    here: page.here,
    redraw() {
      const now = copy.now(),
        at = !now || now === "unread" || runs(now) ? undefined : now.at,
        over = !runs(now) && (ran || (at !== undefined && ended !== undefined && at !== ended));
      known = true;
      ran = runs(now);
      if (at !== undefined) ended = at;
      if (over) page.ended();
      redraw();
    }
  });
  function given() {
    const crm = partState("crm");
    return {
      crm,
      skipped: crm?.state !== "ready" && (APPBOOT?.app?.skipped ?? []).includes("crm"),
      copy: page.live ? (known ? sinceSetup(copy.now()) : null) : sampleCopy(page.status())
    };
  }
  function open() {
    copy.leave();
    known = holds = false;
  }
  /** Connects the CRM over the list, or gives it another key. */
  async function connect(opener: HTMLElement) {
    if (opening) return;
    opening = true;
    try {
      await connectPart("crm", {
        opener,
        redraw,
        say: (message, fallback) => safeWords(message, fallback, partState("crm")?.admin === true),
        answered(a) {
          if (a.result !== "connected") return;
          open();
          holds = true;
          if (a.copy) void copy.start();
        }
      });
    } finally {
      opening = false;
    }
  }
  return {
    open,
    /** Each time the list is drawn, or filled. */
    follow() {
      const crm = partState("crm");
      if (page.live && (!crm || crm.state === "ready")) copy.follow();
      keepFocus();
    },
    /** The line above the rows. It is drawn before they are known: the styles hide it beside an empty list. */
    above(K: RowKit) {
      const said = emptyList(K, list, { ...given(), filtered: false, rows: 1 });
      return said.where === "above" ? said.html : "";
    },
    /** What stands in the place of the rows; "" while the reason is not known, null when a filter is the reason. */
    body(K: RowKit, filtered: boolean): string | null {
      const g = given(),
        said = emptyList(K, list, { ...g, filtered, rows: 0 });
      if (said.where === "body") return said.html;
      if (filtered) return null;
      return g.crm?.state === "ready" && page.live && !known ? "" : nobody(K, list);
    },
    /** The CRM's small tile, without its card. Its button copies again: any other act stands with the list. */
    tile(K: RowKit, look: { cls: string; tip: string; when: (at: string | null) => string }) {
      const { crm, skipped, copy: c } = given(),
        v = viewOf(K, c);
      let tile = { icon: v.icon, tone: v.tone },
        words = "Reading";
      if (crm && crm.state !== "ready") {
        tile = { icon: K.ic("database"), tone: "plain" };
        words = skipped ? "Not used" : crm.state === "waiting" ? "Waiting for its key" : "Not connected";
      } else if (c && c !== "unread" && c.state === "whole") words = `Copied ${look.when(c.at)}`;
      else if (c) words = "";
      else if (known) words = "Connected";
      const again =
        page.live && v.act === "copy" && !v.main
          ? `<button type="button" class="btn icon sm o01pp-sub" data-list-copy="copy" data-tip="Copy now" aria-label="Copy now">${K.ic("database")}</button>`
          : "";
      const tone = tile.tone === "plain" ? "t-soft" : `t-${tile.tone}`;
      return `<span class="tile sm ${tone}">${tile.icon}</span><div class="${look.cls}"><b>CRM</b><small data-tip="${K.esc(look.tip)}">${words ? K.esc(words) : c && c !== "unread" && c.state === "none" ? K.esc(v.said) : copyWords(K, v)}</small></div>${again}`;
    },
    /** A press on what the list says, or on its tile; false when it was on something else. */
    press(e: Event) {
      const copies = near(e, "[data-list-copy]"),
        connects = near(e, `[data-nc-connect="crm"]`);
      holds = false;
      if (!copies && !connects) return false;
      e.stopPropagation();
      if (connects) void connect(connects);
      else if (copies?.dataset.listCopy === "read") copy.again();
      else void copy.start();
      return true;
    }
  };
}
