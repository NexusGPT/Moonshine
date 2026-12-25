/* What the page does around every screen: a link that names the state its screen opens in, Escape for a screen's own layer, the
   full wording of a text cut short, and the older popups lifted over the whole window. The frame itself (the side bar, the
   search box, the phone's bars) is in shell/. */
import type { Screen } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { near, one, qsa } from "./dom.ts";
import { shared } from "./shared.ts";
import { readCollapsed } from "./shell/frame.ts";

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  const K = APP,
    SC: { [id: string]: Screen } = shared.SCREENS || {};
  readCollapsed();
  /* A link can name the state its screen opens in (data-arg="state=manual"). The kit opens a new screen on its first state,
     so this file sets the named state right after the kit has moved. It changes no kit file. */
  document.addEventListener("click", e => {
    const el = near(e, "[data-go][data-arg]");
    if (!el) return;
    const want = new URLSearchParams(el.dataset.arg).get("state"),
      s = SC[String(el.dataset.go)];
    if (!want || !s || !(s.states || []).some(x => x[0] === want)) return;
    setTimeout(() => {
      if (document.body.dataset.cur === el.dataset.go && K.state() !== want) K.setState(want);
    }, 0);
  });
  /* The kit keeps Escape for its own layers. A screen of this version closes its own layer through esc(K), before the kit sees the key. */
  document.addEventListener(
    "keydown",
    e => {
      if (
        e.key !== "Escape" ||
        (e.target instanceof Element && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) ||
        one(document, "dialog[open],[aria-haspopup=menu][aria-expanded=true],[data-ck-veil]")
      )
        return;
      const id = (((one(document, "#view .scr") || {}).className || "").match(/v-(\S+)/) || [])[1],
        s = SC[id];
      if (s && s.esc && s.esc(K) === true) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
  /* A text cut with an ellipsis shows its full wording on hover. The title is set when the pointer reaches the text, so no screen has to carry it.
     Skipped when the text already has a tip of its own. */
  document.addEventListener(
    "mouseover",
    e => {
      let el = e.target instanceof Element ? e.target : null;
      for (let i = 0; el && i < 4; i++, el = el.parentElement) {
        if ((el instanceof HTMLElement && el.title) || el.hasAttribute("data-tip")) return;
        const cs = getComputedStyle(el);
        if (cs.textOverflow !== "ellipsis" && !(cs.overflowX === "hidden" && cs.whiteSpace === "nowrap")) continue;
        if (el.scrollWidth > el.clientWidth + 1 && el instanceof HTMLElement) {
          el.title = (el.textContent ?? "").trim().replace(/\s+/g, " ");
          el.dataset.autotip = "1";
        }
        return;
      }
    },
    true
  );

  /* Popups: a popup darkens and blurs the whole window behind it, the side menu and the top bar included.
   The popup layer of every screen (.o01ov) is lifted into the browser's top layer the moment it is drawn; its ::backdrop is the dark, blurred layer
   (screen.css). The app's message (#toast) follows it there while a popup is open. */
  (function () {
    if (!("showPopover" in HTMLElement.prototype)) return; /* older browsers keep the layer inside the page */
    const show = (el: HTMLElement) => {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
        return true;
      } catch (e) {
        return false;
      }
    };
    const hide = (el: HTMLElement) => {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch (e) {
        /* already closed */
      }
    };
    const lift = () =>
      qsa(document, ".o01ov:not([popover])").forEach(el => {
        el.setAttribute("popover", "manual");
        if (!show(el)) el.removeAttribute("popover");
      });
    const toast = () => {
      const t = document.getElementById("toast");
      if (!t) return;
      const on = t.classList.contains("on") && !!one(document, ".o01ov:popover-open");
      if (on) {
        t.setAttribute("popover", "manual");
        hide(t);
        show(t);
      } else if (t.hasAttribute("popover")) {
        hide(t);
        t.removeAttribute("popover");
      }
    };
    new MutationObserver(() => {
      lift();
      toast();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    lift();
    /* 6 Dec (judge of the client page, fault 11): the main box hides what sticks out sideways (a panel waiting off screen); a focus jump or a script
     must never leave it scrolled there. Scroll events do not bubble, so this listens in the capture phase. */
    document.addEventListener(
      "scroll",
      e => {
        const m = e.target;
        if (m instanceof HTMLElement && m.classList.contains("main") && m.scrollLeft) m.scrollLeft = 0;
      },
      true
    );
  })();
}
