/* The New search screen (view o01-search): a sentence, a file or one of four windows becomes a search. search/search.tsx draws it; the state
   and the rules are in the files beside it. The windows and the reading of a sentence open over a need too (screen-need-search.ts). */
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";
import { DR, data, needKey } from "./search/state.ts";
import { closeWay, isWay } from "./search/visit.ts";
import { shared } from "./shared.ts";
import { APPSERVICE } from "./words.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* New search opened from the page of a need is for that need; opened any other way, for none. The view asked for counts: the button
     of the top bar stands before the page under it has loaded */
  document.addEventListener(
    "click",
    e => {
      if (!near(e, '[data-go="o01-search"]')) return;
      DR.for = APP.S.view === "o01-need" ? needKey() : null;
      DR.at = Date.now();
    },
    true
  );
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-search"] = {
    title: "New search",
    icon: "search",
    nav: "o01-search",
    states: [
      ["loaded", "Sentence"],
      ["file", "A file in the box"],
      ["similar", "Find similar"],
      ["jd", "Job description"],
      ["boolean", "Boolean"],
      ["manual", "Select manually"],
      ["m-range", "Manual: a range"],
      ["m-options", "Manual: a list of options"],
      ["m-keywords", "Manual: keywords"],
      ["m-spot", "Manual: spotlights"],
      ["m-ind", "Manual: industries, typing"],
      ["m-loc", "Manual: locations by group"],
      ["m-lang", "Manual: languages and level"],
      ["m-live", `Manual: searched in ${APPSERVICE.search}`]
    ],
    crumbs(K) {
      const n = data(K).open,
        to = K.ic("chevron-right");
      return `<a data-go="o01-needs">Needs</a>${to}${n ? `<a data-go="o01-need">${K.esc(n.need)}</a>${to}<a data-go="o01-searches">Searches</a>${to}` : ""}<b>New search</b>`;
    },
    view: () => import("./search/search.tsx"),
    esc(K) {
      /* an open window or menu of the page takes the key itself */
      if (document.querySelector("#view dialog[open], #view [popover]:popover-open") || !isWay(K.state())) return;
      closeWay(K);
      return true;
    }
  };
}
