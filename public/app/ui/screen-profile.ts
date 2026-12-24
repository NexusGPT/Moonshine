/* The page of one person in one need (view o01-profile). profile/person.tsx draws it; the state and the rules are in the files beside it.
   Address: view=o01-profile&state=<loaded|evidence|messages|crm|notes|next>&p=<place of the person in the list>.
   A signed-in person sees what the app and the copy of the CRM hold. The sample invents, and says so ("sample"), the CRM record, the
   messages, the team's earlier notes and the days of the activity. Every message is a dry run: nothing leaves. */
import { APP } from "../_kit/app.ts";
import { near } from "./dom.ts";
import { data, idx } from "./people/members.ts";
import { decode } from "./person/text.ts";
import { ask, closed } from "./profile/actions.ts";
import { S, around, esc, personOf, show } from "./profile/state.ts";
import { O01NEEDPAGE as P } from "./screen-need.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* the button of the top bar stands outside the screen: the person opens beside the table */
  document.addEventListener("click", e => {
    const p = near(e, "[data-pf-beside]") && personOf(APP);
    if (!p) return;
    Object.assign(P.Q, { tab: "people", beside: idx(APP, p) });
    APP.go("o01-need");
  });
  window.addEventListener("app:readings", () => {
    if (document.body.dataset.cur === "o01-profile") APP.redraw();
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-profile"] = {
    title: "Person",
    icon: "user",
    nav: "o01-need",
    states: [
      ["loaded", "The full profile"],
      ["evidence", "A criterion picked, its passages marked"],
      ["messages", "Messages"],
      ["crm", "A person already in the CRM"],
      ["notes", "Notes"],
      ["next", "The next person"]
    ],
    crumbs(K) {
      const to = K.ic("chevron-right"),
        p = personOf(K);
      return `<a data-go="o01-needs">Needs</a>${to}${p ? `<a data-go="o01-need">${K.esc(data(K).open.need)}</a>${to}<b>${K.esc(decode(p.short))}</b>` : "<b>Person</b>"}`;
    },
    acts: K =>
      personOf(K)
        ? `<button class="btn" data-pf-beside data-tip="Back to the people of the need, this person beside the table">${K.ic("minimize-2")}<span class="lbl">Side panel</span></button><button class="btn" data-go="o01-criteria">${K.ic("list-checks")}<span class="lbl">Criteria</span></button>`
        : "",
    view: () => import("./profile/person.tsx"),
    esc,
    key(k, e, K) {
      const p = personOf(K);
      if (!p || S.sheet) return;
      if (k === "j" || k === "k") {
        const { before, after } = around(K, p);
        show(K, k === "j" ? after : before);
        return true;
      }
      if (k !== "s" && k !== "x") return;
      if (S.ask || closed(K) || P.skipped(p) || (k === "s" && P.stepOf(p) >= 1)) return true;
      e.preventDefault();
      ask(K, k === "s" ? "yes" : "no");
      return true;
    }
  };
}
