/* What People and Clients say where their rows would be, decided once for both. An empty list has four different reasons: no CRM
   is connected, its copy was never made or did not end well, it was copied and holds nobody, or the agency does without a CRM.
   Each has its own look and one thing to do. A copy that has something to say while the list has rows says it in one line above
   them: the rows stay. A copy nobody here started is not news: the rows say nothing of it. Both lists, a client's page and a
   person's start and follow the copy with listCopy, so the hour and the words are the same on each. */
import type { CopyState } from "../../../src/contracts/setup.ts";
import { O01COPY } from "./copy.ts";
import {
  copyFollower,
  type CopyRun,
  copySaid,
  type CopySeen,
  type CopyView,
  copyView,
  mayStop,
  percentOf
} from "./crm-copy-state.ts";
import { openImport } from "./import/open.ts";
import { focusIn, nothingConnected, type PartState, partState, type Said } from "./not-connected.ts";
import { APPBOOT } from "./store.ts";
import { when } from "./when.ts";
import { APPBRAND } from "./words.ts";

type List = "people" | "clients";
export type EmptyGiven = {
  crm: PartState;
  skipped: boolean;
  copy: CopySeen;
  /** this page started the copy that runs */
  mine: boolean;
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

/** An agency that does without a CRM brings its people itself. */
const BRING: Said = {
  ...NOBODY.people,
  act: { says: "Import a file", icon: "file-up", press: () => void openImport() }
};

/** What the list says of itself, and where: in the place of its rows, or in a line above them; null when it says nothing. */
export function emptyList(list: List, given: EmptyGiven, does: Does): { where: "body" | "above"; said: Said } | null {
  const { crm, copy, rows } = given;
  if (!crm || (given.filtered && !rows)) return null;
  if (crm.state !== "ready") {
    const said = given.skipped ? (list === "people" ? BRING : NOBODY.clients) : nothingConnected("crm", { state: crm });
    return rows || !said ? null : { where: "body", said };
  }
  if (!copy) return null;
  const state = copy === "unread" ? copy : copy.state;
  if (rows && (state === "whole" || state === "none" || (state === "copying" && !given.mine))) return null;
  if (state === "whole") return { where: "body", said: NOBODY[list] };
  return { where: rows ? "above" : "body", said: copySaid(viewOf(copy), crm.admin, does) };
}
const viewOf = (copy: CopySeen): CopyView => copyView(copy, APPBRAND?.name ?? "The app");

/** What the pages' own sample mode has of a copy: no server judges it there. */
type SampleStatus = {
  available?: boolean;
  run?: CopyRun | null;
  copiedAt?: string | null;
} | null;
function sampleCopy(s: SampleStatus | undefined): CopyState | null {
  if (!s) return null;
  const at = s.copiedAt ?? null;
  if (s.available === false) return { state: "none", people: 0, at };
  if (s.run) return { state: "copying", people: 0, at };
  return { state: at ? "whole" : "none", people: 0, at };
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
      copy: page.live() ? (known ? copy.now() : null) : sampleCopy(page.status()),
      mine: page.live() ? copy.mine() : true
    };
  }
  async function stop() {
    await O01COPY.sync.stop();
    O01COPY.forget();
    page.redraw(true);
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
    /** The copy this page started, while it runs: its words, how far it is, and how to stop it for who may. */
    running(): { words: string; percent: number | null; stop?: () => void } | null {
      const { crm, copy: c, mine } = given();
      if (!c || !runs(c) || !mine) return null;
      const run = page.live() ? copy.run() : page.status()?.run;
      return {
        words: copySaid(viewOf(c), crm?.admin === true, does).words,
        percent: percentOf(run),
        stop: run && mayStop(run) ? () => void stop() : undefined
      };
    },
    /**
     * How the CRM stands in a few words, and "Copy now" when that is the thing to do.
     * @param rows how many the list has, on the page of the list: what it says above its rows, or in their place, is not said twice
     */
    head(rows?: number): { words: string; at?: string | null; copy?: () => void; busy?: boolean } {
      const g = given(),
        { crm, skipped, copy: c } = g;
      if (crm && crm.state !== "ready")
        return {
          words: skipped
            ? "Works without a CRM"
            : crm.state === "waiting"
              ? "The CRM waits for its key"
              : "No CRM connected"
        };
      if (!c) return { words: known ? "CRM connected" : page.live() ? "Reading the CRM" : "" };
      const now = c === "unread" ? null : c,
        v = viewOf(c),
        act = page.live() && v.act === "copy" ? { copy: does.start, busy: v.busy && g.mine } : {},
        /* the last whole copy is what the list rests on while another one runs */
        at = now?.state === "whole" ? now.at : runs(c) ? now?.whole : null,
        copied = at ? `CRM copied ${when(at)}` : "";
      if (now?.state === "whole") return { words: copied || "CRM copied", at, ...act };
      const saidThere = rows !== undefined && emptyList(list, { ...g, filtered: false, rows }, does);
      if (saidThere) return { words: copied, at, ...(copied ? act : {}) };
      if (copied && !g.mine) return { words: copied, at, ...act };
      return { words: copySaid(v, crm?.admin === true, does).words, ...act };
    }
  };
}
