/* Which React screen the page shows. React and Astryx are read when the person first opens such a screen, so this file
   imports neither. */
import type { App, Screen } from "../../../src/screen-types.ts";
import { must } from "./dom.ts";
import { shared } from "./shared.ts";
import type { OpenView } from "../_kit/react/view.ts";

export function liveScreen() {
  let live: { id: string; view: OpenView } | null = null,
    reading = "";
  const close = () => {
    live?.view.close();
    live = null;
    reading = "";
    must(document, "#view", HTMLElement).removeAttribute("aria-busy");
  };
  /** an empty box for the screen `id`, in place of the screen before */
  const box = (id: string) => {
    close();
    const v = must(document, "#view", HTMLElement),
      el = document.createElement("div");
    v.className = "view";
    v.replaceChildren(el);
    el.className = `scr v-${id}`;
    return el;
  };
  /** Draws the screen the page is on. While its code is being read, the screen before stays and the answer is false. */
  const draw = (K: App, load: NonNullable<Screen["view"]>) => {
    const id = K.S.view,
      v = must(document, "#view", HTMLElement);
    if (live?.id === id) {
      document.body.dataset.cur = id;
      v.dataset.cur = id;
      v.dataset.arg = K.S.arg ? K.S.arg.toString() : "";
      must(v, ".scr", HTMLElement).dataset.st = K.S.state;
      live.view.draw(K, K.S.state);
      return true;
    }
    if (reading === id) return false;
    reading = id;
    v.setAttribute("aria-busy", "true");
    const left = () => K.S.view !== id || reading !== id;
    Promise.all([import("../_kit/react/view.ts"), load()]).then(
      ([{ openView }, screen]) => {
        if (left()) return;
        live = { id, view: openView(box(id), screen.default) };
        K.redraw();
      },
      () => {
        if (!left()) box(id).textContent = "This screen did not load. Reload the page to try again.";
      }
    );
    return false;
  };
  /* the code of a React screen is read while the pointer is still on its link, so the click opens it at once */
  document.addEventListener("pointerover", e => {
    const id = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-go]")?.dataset.go : "",
      load = id ? shared.SCREENS?.[id]?.view : null;
    if (load)
      Promise.all([import("../_kit/react/view.ts"), load()]).catch(() => {}); /* the click says it did not load */
  });
  return { draw, close };
}

/* What a text screen keeps on a redraw: a window, side panel or menu that is already open stays still, and only what
   changed inside it fades in. */
export const openSig = (el: Element) =>
  el.tagName +
  "|" +
  String(el.className)
    .replace(/\s*\bo01-(keep|swap)\b/g, "")
    .trim();
const openHtml = (el: Element) => el.outerHTML.replace(/\s*\bo01-(keep|swap)\b/g, "");
export function swapMark(o: Element, n: Element, d: number) {
  if (openHtml(o) === openHtml(n)) return;
  const oc = o.children,
    nc = n.children;
  if (d >= 4 || !nc.length || oc.length !== nc.length) {
    if (d > 0) n.classList.add("o01-swap");
    return;
  }
  for (let i = 0; i < nc.length; i++) swapMark(oc[i], nc[i], d + 1);
}
