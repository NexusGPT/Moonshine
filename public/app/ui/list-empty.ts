/* What People and Clients say where their rows would be, decided once for both. An empty list has four different reasons: no CRM
   is connected, its copy was never made or did not end well, it was copied and holds nobody, or the agency does without a CRM.
   Each has its own look and one thing to do. A copy that has something to say while the list has rows says it in one line above
   them: the rows stay. Both lists start and follow the copy with listCopy. */
import type { CopyState, SetupAnswer } from "../../../src/contracts/setup.ts";
import { type CopySeen, copyFollower, copySaid, type CopyView, copyView } from "./crm-copy-state.ts";
import { focusIn, nothingConnected, type PartState, partState, type Said } from "./not-connected.ts";
import { answerOf, SETUP_URL } from "./read-ahead.ts";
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
type Does = { start: () => void; again: () => void };

/** Everything was read, and there is nobody. */
const NOBODY: { [list in List]: Said } = {
  people: {
    icon: "users",
    words: "No one here yet",
    act: { says: "New search", icon: "search", go: "o01-search" }
  },
  clients: { icon: "building-2", words: "No client yet", act: { says: "New need", icon: "plus", go: "o01-newneed" } }
};

/** What the list says of itself, and where: in the place of its rows, or in a line above them; null when it says nothing. */
export function emptyList(list: List, given: EmptyGiven, does: Does): { where: "body" | "above"; said: Said } | null {
  const { crm, copy, rows } = given;
  if (!crm || (given.filtered && !rows)) return null;
  if (crm.state !== "ready") {
    const said = given.skipped ? NOBODY[list] : nothingConnected("crm", { state: crm });
    return rows || !said ? null : { where: "body", said };
  }
  if (!copy) return null;
  const state = copy === "unread" ? copy : copy.state;
  if (rows && (state === "whole" || state === "none")) return null;
  if (state === "whole") return { where: "body", said: NOBODY[list] };
  return { where: rows ? "above" : "body", said: copySaid(viewOf(copy), crm.admin, does) };
}
const viewOf = (copy: CopySeen): CopyView => copyView(copy, APPBRAND?.name ?? "The app");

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
 * The CRM and its copy as one list sees them: open() when the list is opened, follow() each time it is drawn.
 * @param page live: the server answers, not the pages' own sample mode; here: the list is on screen; redraw: draws it
 *   again; ended: a copy ended, so its rows are not the newest any more; status: what the sample mode answers of the copy
 */
export function listCopy(
  list: List,
  page: {
    live: () => boolean;
    here: () => boolean;
    redraw: (copying: boolean) => void;
    ended: () => void;
    status: () => SampleStatus | undefined;
  }
) {
  let known = false,
    ran = false,
    ended: string | null | undefined;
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
      const held = document.activeElement?.closest("[data-nc]");
      page.redraw(ran);
      /* what was pressed is gone with the last figure: the focus stays with the list, not at the top of the page */
      const list =
        held && document.activeElement === document.body && document.querySelector("[data-nc], [data-t-card]");
      if (list) focusIn(list);
    }
  });
  const does: Does = { start: () => void copy.start(), again: () => copy.again() };
  function open() {
    copy.leave();
    known = false;
  }
  let heard = false;
  function given() {
    const crm = partState("crm");
    return {
      crm,
      skipped: crm?.state !== "ready" && (APPBOOT?.app?.skipped ?? []).includes("crm"),
      copy: page.live() ? (known ? sinceSetup(copy.now()) : null) : sampleCopy(page.status())
    };
  }
  return {
    open,
    follow() {
      /* what was known says nothing of a CRM, or a key, that was just connected */
      if (!heard) document.addEventListener("app:connected", open);
      heard = true;
      const crm = partState("crm");
      if (page.live() && (!crm || crm.state === "ready")) copy.follow();
    },
    /** The line above the rows. */
    above() {
      const said = emptyList(list, { ...given(), filtered: false, rows: 1 }, does);
      return said?.where === "above" ? said.said : null;
    },
    /** What stands in the place of the rows; "reading" while the reason is not known, null when a filter is the reason. */
    body(filtered: boolean): Said | "reading" | null {
      const g = given(),
        said = emptyList(list, { ...g, filtered, rows: 0 }, does);
      if (said) return said.said;
      if (filtered) return null;
      return g.crm?.state === "ready" && page.live() && !known ? "reading" : NOBODY[list];
    },
    /** How the CRM stands in a few words, for the head of the page, and "Copy now" once a copy was whole. */
    head(when: (at: string | null) => string): { words: string; copy?: () => void } {
      const { crm, skipped, copy: c } = given();
      if (crm && crm.state !== "ready")
        return {
          words: skipped
            ? "Works without a CRM"
            : crm.state === "waiting"
              ? "The CRM waits for its key"
              : "No CRM connected"
        };
      if (!c) return { words: known ? "CRM connected" : page.live() ? "Reading the CRM" : "" };
      if (c === "unread") return { words: "" };
      if (c.state === "whole") return { words: `CRM copied ${when(c.at)}`, copy: page.live() ? does.start : undefined };
      return { words: c.state === "none" ? "No CRM copy yet" : "" };
    }
  };
}
