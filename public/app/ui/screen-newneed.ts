/* New need (view o01-newneed): six steps from the button "New need" to a first search that runs. newneed/newneed.tsx draws them; what they
   hold is in newneed/state.ts. */
import type { App } from "../../../src/screen-types.ts";
import { close, W } from "./criteria/window.ts";
import { add, undo } from "./newneed/list.ts";
import { LOADED, S, set } from "./newneed/state.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  LOADED.here = new URL(location.href).searchParams.get("view") === "o01-newneed";
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-newneed"] = {
    title: "New need",
    icon: "briefcase",
    nav: "o01-needs",
    states: [
      ["start", "1 Client and team"],
      ["jd", "2 Job description"],
      ["criteria", "3 Criteria"],
      ["calibrate", "4 Calibration"],
      ["schedule", "5 Schedule"],
      ["done", "The first search runs"]
    ],
    crumbs: (K: App) => `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<b>New need</b>`,
    acts: (K: App) =>
      S.created
        ? `<button class="btn" data-go="o01-needs">${K.ic("briefcase")}<span class="lbl">All needs</span></button>`
        : `<button class="btn" data-go="o01-needs">${K.ic("x")}<span class="lbl">Cancel</span></button>`,
    view: () => import("./newneed/newneed.tsx"),
    key(k: string, _e: KeyboardEvent, K: App) {
      if (K.state() !== "criteria") return;
      if (k === "n") add();
      else if (k === "z" && S.undo) undo();
      else return;
      return true;
    },
    /* the page hears Escape before a dialog does */
    esc() {
      if (W.on) close();
      else if (S.tw?.diff) set({ tw: null });
      else return false;
      return true;
    }
  };
}
