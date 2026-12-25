/* What of the app's frame is open, and how the person left the side bar. frame.tsx draws it; the keys of _kit/app.ts and the
   screens change it here, so neither has to know React. */
import { APP } from "../../_kit/app.ts";
import { must } from "../dom.ts";
import { data } from "../search/state.ts";
import { AppStore } from "../store.ts";

type Frame = {
  search: boolean;
  help: boolean;
  /** on a phone: the side bar ("more") or the other actions of the top bar ("acts"), as a sheet from the bottom */
  sheet: "" | "more" | "acts";
  collapsed: boolean;
  /** draws the frame again; main.ts sets it once React is on the page */
  draw(): void;
};
export const FRAME: Frame = {
  search: false,
  help: false,
  sheet: "",
  collapsed: false,
  draw() {}
};

export function show(part: Partial<Pick<Frame, "search" | "help" | "sheet">>) {
  Object.assign(FRAME, part);
  FRAME.draw();
}

const KEPT = "app.sidebar.collapsed";
const mark = () => must(document, "#app", HTMLElement).classList.toggle("collapsed", FRAME.collapsed);

/** Folds the side bar to its icons, and keeps it so for the person (sample mode: for the tab's session). */
export function collapse(on = !FRAME.collapsed) {
  FRAME.collapsed = on;
  mark();
  FRAME.draw();
  const X = data(APP);
  try {
    if (X.real) {
      X.ui.sbCollapsed = on;
      X.save("ui");
      AppStore?.flush?.(); /* written at once, not after the store's pause: a reload right after keeps it */
    } else sessionStorage.setItem(KEPT, on ? "1" : "0");
  } catch {
    /* storage may be blocked: the bar then forgets at reload */
  }
}

/** the side bar as the person left it */
export function readCollapsed() {
  const X = data(APP);
  try {
    FRAME.collapsed = X.real ? !!X.ui.sbCollapsed : sessionStorage.getItem(KEPT) === "1";
  } catch {
    FRAME.collapsed = false;
  }
  mark();
}
