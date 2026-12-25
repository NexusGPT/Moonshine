/* The Criteria page of a need (view o01-criteria): its must-haves and scored criteria, the calibration of the weights, and how one
   person's score adds up. criteria/criteria.tsx draws it; its state is in criteria/state.ts. */
import type { App } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { C, enter, shown } from "./criteria/state.ts";
import { W, close } from "./criteria/window.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* a reading of the AI came in: the example shows it */
  window.addEventListener("app:readings", () => {
    if (shown()) APP.redraw();
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-criteria"] = {
    states: [["loaded", "Loaded"]],
    title: "Criteria",
    icon: "list-checks",
    nav: "o01-criteria",
    crumbs: (K: App) => {
      const n = enter(K).open;
      return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<a data-go="o01-need">${K.esc(n?.need ?? "No need yet")}</a>${K.ic("chevron-right")}<b>Criteria</b>`;
    },
    acts: (K: App) =>
      `${enter(K).open ? `<button class="btn" data-go="o01-need">${K.ic("users")}<span class="lbl">People</span></button>` : ""}<button class="btn${C.calib || !enter(K).critOK() ? "" : " pri"}" data-go="o01-search" data-cr-newsearch>${K.ic("plus")}<span class="lbl">New search</span></button>`,
    view: () => import("./criteria/criteria.tsx"),
    esc() {
      if (!W.on) return false;
      close();
      return true;
    }
  };
}
