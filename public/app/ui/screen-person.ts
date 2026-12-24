/* The page of a person, above the needs (view o01-person). person/person.tsx draws it; the state and the rules are in the files beside it.
   Address: view=o01-person&state=<loaded|open|conversations|none|missing>&p=<place of the person in the list>.
   A signed-in person sees what the app and the copy of the CRM hold. The sample invents, and says so ("sample"), the CRM record, the
   messages, the team's earlier notes, the days of the activity and the score in a need whose criteria are not in the app. */
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";
import { openAdd } from "./people/actions.ts";
import { esc, personOf } from "./person/state.ts";
import { decode } from "./person/text.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* the button of the top bar stands outside the screen */
  document.addEventListener("click", e => {
    const p = near(e, "[data-pn-add]") && personOf(APP);
    if (p) openAdd(APP, [p]);
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-person"] = {
    title: "Person",
    icon: "user",
    nav: "o01-people",
    states: [
      ["loaded", "Two needs, cards folded"],
      ["open", "One need's score unfolded"],
      ["conversations", "Conversations"],
      ["none", "A person in no need"],
      ["missing", "A person not found"]
    ],
    crumbs(K) {
      const p = personOf(K);
      return `<a data-go="o01-people">People</a>${K.ic("chevron-right")}<b>${p ? K.esc(decode(p.short || K.first(p))) : "Not found"}</b>`;
    },
    acts: K =>
      personOf(K)
        ? `<button class="btn pri" data-pn-add>${K.ic("plus")}<span class="lbl">Add to a need</span></button>`
        : "",
    view: () => import("./person/person.tsx"),
    esc
  };
}
