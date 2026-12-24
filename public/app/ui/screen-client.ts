/* The page of one client (view o01-client), opened by the address "client=<name or id>"; "tab=" names the open tab. client/client.tsx draws
   it, client/page.ts holds the state. */
import { near } from "./dom.ts";
import { esc, key, nameSaid, newNeed } from "./client/page.ts";
import { shared } from "./shared.ts";

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* the button of the top bar stands outside the screen */
  document.addEventListener("click", e => {
    if (near(e, '[data-cl2-newneed="top"]')) newNeed(nameSaid());
  });
  shared.SCREENS = shared.SCREENS || {};
  shared.SCREENS["o01-client"] = {
    title: "Client",
    icon: "building-2",
    states: [["loaded", "Loaded"]],
    crumbs: K => `<a data-go="o01-clients">Clients</a>${K.ic("chevron-right")}<b>${K.esc(nameSaid())}</b>`,
    acts: K =>
      `<button class="btn pri" data-cl2-newneed="top">${K.ic("plus")}<span class="lbl">New need</span></button>`,
    view: () => import("./client/client.tsx"),
    esc,
    key
  };
}
