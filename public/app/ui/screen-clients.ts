/* The Clients screen (view o01-clients): every client of the CRM copy, and one beside the list. clients/clients.tsx draws it; the lines, the
   figures and the table are in clients/list.ts. */
import { near } from "./dom.ts";
import { esc, key, newNeed, shown } from "./clients/list.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* the button of the top bar stands outside the screen */
  document.addEventListener("click", e => {
    if (near(e, '[data-cls-newneed=""]') && shown()) newNeed();
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-clients"] = {
    title: "Clients",
    icon: "building-2",
    nav: "o01-clients",
    states: [
      ["loaded", "All clients"],
      ["panel", "A client beside the list"],
      ["find", "A find with a filter"],
      ["empty", "Before the first import"]
    ],
    crumbs: () => "<b>Clients</b>",
    acts: K => `<button class="btn pri" data-cls-newneed="">${K.ic("plus")}<span class="lbl">New need</span></button>`,
    view: () => import("./clients/clients.tsx"),
    esc,
    key
  };
}
