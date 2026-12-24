/* The People screen (view o01-people): everyone the CRM and the searches hold. people/people.tsx draws it; the state and the rules are in the
   files beside it. In the sample, who is in which other need, the sources and the CRM records are invented values (people/members.ts). */
import type { App } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";
import { joinAdded, openNew, personOf } from "./people/actions.ts";
import { data, idx, ms, shown } from "./people/members.ts";
import { panelText } from "./people/panel-text.ts";
import { esc, key, openPerson, sampleState } from "./people/state.ts";
import type { CopyRecord } from "./people/types.ts";
import { shared } from "./shared.ts";

/** What other screens ask of People: the open needs of a person, and one person of the CRM opened here or drawn on their own page. */
export const O01PEOPLE = {
  ms,
  openPerson,
  panelFor: panelText,
  /** the place in the app of a person of the CRM, who joins it when it does not hold them yet; -1 when the copy gave nobody */
  placeFor(K: App, id: string, record: CopyRecord | null) {
    const p = personOf(K, id, record?.person);
    return p ? idx(K, p) : -1;
  }
};

const phone = () => matchMedia("(max-width:760px)");

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  sampleState();
  joinAdded();
  /* the buttons of the top bar stand outside the screen */
  document.addEventListener("click", e => {
    const b = near(e, "[data-pp-new]");
    if (b && shown()) openNew(b.dataset.ppNew ?? "hand");
  });
  phone().addEventListener("change", () => shown() && APP.redraw());
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-people"] = {
    title: "People",
    icon: "users",
    nav: "o01-people",
    states: [
      ["loaded", "Every person"],
      ["filter", "One need and one client"],
      ["search", "A search with its filters"],
      ["group", "Grouped by need"],
      ["person", "A person beside the list"],
      ["ticked", "Three people ticked"],
      ["add-need", "Add the ticked to a need"],
      ["duplicates", "Merge two records"],
      ["removed", "Removed people"],
      ["empty", "No one matches"]
    ],
    crumbs: () => "<b>People</b>",
    acts(K) {
      const button = (attrs: string, icon: string, label: string, main = false) =>
          `<button class="btn ${main ? "pri" : ""}" ${attrs}>${K.ic(icon)}<span class="lbl">${label}</span></button>`,
        cv = data(K).real ? "" : button('data-pp-new="cv"', "upload", "Import CVs"),
        hand = (main: boolean) => button('data-pp-new="hand"', "user-plus", "Add a person", main),
        search = (main: boolean) => button('data-go="o01-search"', "plus", "New search", main);
      /* on a phone the first button is the main one, and the shell puts the others in its menu */
      return phone().matches ? hand(true) + cv + search(false) : cv + hand(false) + search(true);
    },
    view: () => import("./people/people.tsx"),
    esc,
    key
  };
}
