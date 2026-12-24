/* The Searches screen (view o01-searches): the searches of a need, and one of them open. searches/searches.tsx draws it; the state and the
   rules are in the files beside it. An open search is also drawn in its need (need/searches.tsx). */
import type { App, Need, Person } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";
import { R, again, data, nameOf } from "./searches/base.ts";
import { model } from "./searches/model.ts";
import { backToList } from "./searches/moves.ts";
import { addPeople } from "./searches/need-add.ts";
import { addPerson, closePerson, skip, step } from "./searches/people-moves.ts";
import { escTable, tableKey } from "./searches/people-table.ts";
import type { AddMeta } from "./searches/types.ts";
import { openOne, toList } from "./searches/visit.ts";
import { shared } from "./shared.ts";

/** The people join the need at a step. */
export const O01NEEDADD = (n: Need, people: Person[], meta?: AddMeta) => addPeople(APP, n, people, meta);
/** Search `at` opens on the Searches page, which then starts its run. */
export const O01SRGO = (at: number) => {
  R.goAt = at;
};
/** The people that the runs of a real store brought are read once, by the first screen that needs them. */
export const O01SRTAKE = (K: App) => {
  if (data(K).real) model(K);
};

/** Escape closes what was opened last */
function esc(K: App) {
  if (R.full) R.full = false;
  else if (R.fd) R.fd = null;
  else if (R.sched != null) R.sched = null;
  else if (R.askAdd != null || R.askSel) Object.assign(R, { askAdd: null, askSel: false });
  else if (R.person != null) {
    closePerson(K);
    return true;
  } else if (R.critPan) R.critPan = false;
  else if (R.clOpen) R.clOpen = false;
  else if (R.sel == null) return false;
  else if (escTable()) return true;
  else {
    /* open in its need: the need closes it */
    if (document.body.dataset.cur === "o01-need") {
      K.setState("loaded");
      return true;
    }
    toList();
  }
  again(K);
  return true;
}
function key(k: string, e: KeyboardEvent, K: App) {
  if (R.person != null && R.sched == null && !R.fd) {
    const does = { j: () => step(K, 1), k: () => step(K, -1), s: () => addPerson(K, R.person ?? 0), x: () => skip(K) };
    if (k === "j" || k === "k" || k === "s" || k === "x") {
      e.preventDefault();
      does[k]();
      return true;
    }
  }
  return R.sel != null && tableKey(k, e);
}

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* the crumb "Searches" and a line of the side menu that opens Searches (the open need's "Next run") show the list */
  document.addEventListener("click", e => {
    if (!near(e, "[data-sr-back], .side [data-go='o01-searches'], nav [data-go='o01-searches']")) return;
    /* from another page the list stands when Searches is drawn */
    if (document.body.dataset.cur === "o01-searches") backToList(APP);
    else toList();
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-searches"] = {
    title: "Searches",
    icon: "search",
    nav: "o01-searches",
    states: [
      ["loaded", "Every search of the need"],
      ["schedule", "The schedule of a search"],
      ["one", "One search and its people"],
      ["chat", "The chat changed the search"],
      ["person", "A person beside the list"],
      ["running", "A run in progress"],
      ["empty", "No result, what to loosen"],
      ["confirm", "The criteria of a new search"]
    ],
    crumbs(K) {
      const n = data(K).open,
        S = openOne(K),
        next = K.ic("chevron-right"),
        name = S ? K.esc(nameOf(S)) : "";
      return `<a data-go="o01-needs">Needs</a>${next}${n ? `<a data-go="o01-need">${K.esc(n.need || "Need")}</a>${next}` : ""}${S ? `<a data-sr-back>Searches</a>${next}<b title="${name}">${name}</b>` : "<b>Searches</b>"}`;
    },
    /* the button of an open search is Run now, so this one steps back */
    acts: K =>
      `<button class="btn ${R.sel == null ? "pri" : ""}" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`,
    view: () => import("./searches/searches.tsx"),
    esc,
    key
  };
}
