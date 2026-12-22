/*
   A hint is the data-tip of the element under the pointer or under keyboard focus (data-tip-r: the icons of a folded side bar, drawn to their right).
   The layer is one element on document.body, fixed, in the top layer above every popup, so no box can cut or cover it.
   Cost: one set of listeners on document, no scan of the page, no layout read while nothing is hovered. */
/** @typedef {HTMLElement | SVGElement} TipEl */
/** @type {{ hide(keep?: boolean): void, layer(): HTMLDivElement }} */
export let APPTIP;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    if (APPTIP) return;
    const SEL = "[data-tip], :is(.rail, .collapsed .side) [data-tip-r]:not(.ndock *)",
      WAIT = 350,
      CHAIN = 300,
      GAP = 6,
      EDGE = 8;
    const POP = "showPopover" in HTMLElement.prototype;
    let layer = document.createElement("div"),
      /** @type {TipEl | null} */ cur = null,
      side = false,
      how = "",
      timer = 0,
      hidAt = -1e9,
      /** @type {TipEl | null} */ quiet = null,
      /** @type {MutationObserver | null} */ mo = null,
      /** @type {TipEl | null} */ desc = null,
      /** @type {TipEl | null} */ named = null;
    const tipOf = (/** @type {Element} */ el) =>
      (side ? el.getAttribute("data-tip-r") : el.getAttribute("data-tip")) || "";
    const make = () => {
      if (layer && layer.isConnected) return layer;
      layer = document.createElement("div");
      layer.id = "atl-tip";
      layer.className = "atl-tip";
      layer.setAttribute("role", "tooltip");
      if (POP) layer.setAttribute("popover", "manual");
      document.body.appendChild(layer);
      return layer;
    };
    /* under the element, centred, 6 px away; above it when there is no room under; always 8 px inside the window */
    const place = (/** @type {Element} */ el) => {
      const r = el.getBoundingClientRect(),
        w = layer.offsetWidth,
        h = layer.offsetHeight,
        W = innerWidth,
        H = innerHeight;
      let x,
        y,
        up = false;
      if (side) {
        x = r.right + GAP + 2;
        y = r.top + r.height / 2 - h / 2;
        if (x + w > W - EDGE) x = r.left - GAP - 2 - w;
      } else {
        x = r.left + r.width / 2 - w / 2;
        y = r.bottom + GAP;
        if (y + h > H - EDGE) {
          y = r.top - GAP - h;
          up = true;
        }
      }
      x = Math.max(EDGE, Math.min(x, W - EDGE - w));
      y = Math.max(EDGE, Math.min(y, H - EDGE - h));
      layer.style.left = Math.round(x) + "px";
      layer.style.top = Math.round(y) + "px";
      layer.dataset.side = side ? "r" : up ? "up" : "down";
    };
    const watch = () => {
      if (!mo)
        mo = new MutationObserver(() => {
          if (!cur) return;
          if (!cur.isConnected || !cur.getClientRects().length) return hide();
          const t = tipOf(cur);
          if (!t) return hide();
          if (t !== layer.textContent) {
            layer.textContent = t;
            place(cur);
          }
          if (named === cur && cur.getAttribute("aria-label") !== t) cur.setAttribute("aria-label", t);
        });
      mo.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-tip", "data-tip-r"]
      });
    };
    /* a reader that cannot see: while its hint is current, an element with no name of its own is named by its tip (marked data-tip-al, so a name
     the screen set is never touched; it follows the tip and goes with it), else it is described by the layer */
    const unname = () => {
      if (named) {
        if (named.hasAttribute("data-tip-al")) {
          named.removeAttribute("aria-label");
          named.removeAttribute("data-tip-al");
        }
        named = null;
      }
    };
    const name = (/** @type {TipEl} */ el) => {
      if (el.hasAttribute("aria-labelledby") || (el.hasAttribute("aria-label") && !el.hasAttribute("data-tip-al")))
        return;
      if (!el.textContent.trim() && !el.getAttribute("title") && !el.querySelector("img[alt]:not([alt=''])")) {
        el.setAttribute("aria-label", tipOf(el));
        el.setAttribute("data-tip-al", "");
        named = el;
        return;
      }
      if (!el.hasAttribute("aria-describedby")) {
        el.setAttribute("aria-describedby", "atl-tip");
        desc = el;
      }
    };
    function show(/** @type {TipEl} */ el, /** @type {string} */ by) {
      clearTimeout(timer);
      timer = 0;
      const t = tipOf(el);
      if (!t) return;
      make();
      const was = !!cur;
      if (cur && cur !== el && desc === cur) {
        cur.removeAttribute("aria-describedby");
        desc = null;
      }
      if (named && named !== el) unname();
      cur = el;
      how = by;
      layer.textContent = t;
      if (!was) {
        layer.classList.add("on");
        if (POP && !layer.matches(":popover-open"))
          try {
            layer.showPopover();
          } catch (e) {
            /* drawn in the page */
          }
        watch();
      }
      place(el);
      if (by === "key") name(el);
    }
    /* hide; "keep" holds a POINTER hint off on its element until the pointer leaves it (after a press, Escape or a scroll); a keyboard hint is never held */
    /** @param {boolean} [keep] */
    function hide(keep) {
      clearTimeout(timer);
      timer = 0;
      if (keep === true && (how === "ptr" || !cur)) quiet = cur || over.next || null;
      over.next = null;
      if (!cur) return;
      if (desc) {
        desc.removeAttribute("aria-describedby");
        desc = null;
      }
      unname();
      cur = null;
      how = "";
      hidAt = performance.now();
      if (mo) mo.disconnect();
      layer.classList.remove("on");
      if (POP && layer.matches(":popover-open"))
        try {
          layer.hidePopover();
        } catch (e) {
          /* already closed */
        }
    }
    const find = (/** @type {EventTarget | null} */ t) => {
      const el = t instanceof Element ? t.closest(SEL) : null;
      if (!(el instanceof HTMLElement || el instanceof SVGElement)) return null; /* a chart's bar is an SVG <g> */
      side = !el.hasAttribute("data-tip");
      return el;
    };
    /** @type {((e: PointerEvent) => void) & { next?: TipEl | null }} */
    const over = e => {
      if (e.pointerType === "touch") return;
      const el = find(e.target);
      if (el === quiet) return;
      quiet = null;
      if (!el) {
        if (cur && how === "ptr") hide();
        else if (timer) {
          clearTimeout(timer);
          timer = 0;
        }
        return;
      }
      if (el === cur || (timer && el === over.next)) return;
      clearTimeout(timer);
      timer = 0;
      over.next = el;
      if (cur || performance.now() - hidAt < CHAIN) return show(el, "ptr");
      timer = window.setTimeout(() => {
        if (over.next === el && el.isConnected) show(el, "ptr");
      }, WAIT);
    };
    const out = (/** @type {PointerEvent} */ e) => {
      if (e.pointerType === "touch") return;
      const to = e.relatedTarget,
        el = cur || (timer ? over.next : null);
      if (el && !(to instanceof Node && el.contains(to))) {
        if (cur && how === "ptr") hide();
        else if (timer && !cur) {
          clearTimeout(timer);
          timer = 0;
        }
      }
      if (quiet && !(to instanceof Node && quiet.contains(to))) quiet = null;
    };
    document.addEventListener("pointerover", over, true);
    document.addEventListener(
      "pointermove",
      e => {
        if (e.pointerType !== "touch" && find(e.target) !== (cur || over.next)) over(e);
      },
      { capture: true, passive: true }
    );
    document.addEventListener("pointerout", out, true);
    document.addEventListener("pointerdown", () => hide(true), true);
    document.addEventListener(
      "focusin",
      e => {
        const el = find(e.target);
        if (el && e.target instanceof Element && e.target.matches(":focus-visible")) show(el, "key");
        else if (cur && how === "key") hide();
      },
      true
    );
    document.addEventListener(
      "focusout",
      () => {
        if (cur && how === "key") hide();
      },
      true
    );
    document.addEventListener(
      "keydown",
      e => {
        if (e.key === "Escape" && cur) hide(true);
      },
      true
    );
    document.addEventListener(
      "scroll",
      () => {
        if (cur || timer) hide(true);
      },
      { capture: true, passive: true }
    );
    addEventListener("resize", () => hide());
    addEventListener("blur", () => hide());
    document.addEventListener("visibilitychange", () => hide());
    APPTIP = { hide, layer: () => layer };
  })();
}
