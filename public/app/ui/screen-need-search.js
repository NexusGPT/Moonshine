/* A search started on a need's Searches tab stays in the need:
   the sentence is read in the card where it was typed (step 1), "Run the search" turns the tab into that search with a link back (step 2), the four start
   windows open over the need, "Full screen" is one button with "Back to the need" on the full page.
   One code (contract N9): the need hosts two screens drawn and mounted by their own code inside host elements of the tab.
     - New search (screen.js, SCREENS["o01-search"].html and .mount) for step 1 and the start windows, with a kit of its own (KS) whose state, redraw,
       go and close stay in the need; screen.js entry points: O01SEARCHFOR.host(key, text) and O01SEARCHFOR.hostClear(), and closeWay asks K.nsxClose.
     - The page of one search (screen-searches.js, SCREENS["o01-searches"].html(K, "one") and .mount) for step 2, with its kit KR; screen-searches.js
       entry point: O01SRHOST (on while hosted: the address stays the need's; open(): the next drawing picks the search the address names).
   The address: the need page keeps view=o01-need and tab=searches; an open search adds s=<its place in the list of searches> (a reload reopens it).
   Step 1 is not in the address. O01NSX, used by screen-need.js (searchesHTML, mountSearches, esc). */
/** @import { App, Need, Needs, Search } from "../../../src/screen-types.ts" */
/** @typedef {{ s1: string | null, st1: string, way: string | null, auto: boolean, shown: number | null, focus: string | null, top: number | null }} HostState */
/** @typedef {{ K: App, X: Needs, n: Need, key: string, list: () => Search[], panel: () => HTMLElement | null, repaint: (anim?: boolean) => void, fold: (v: boolean) => void }} NeedHandles */
/** @typedef {{ at: number, s: Search }} OpenSearch */
import { O01SEARCHFOR } from "./screen.js";
import { O01SRHOST } from "./screen-searches.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { near, one, oneOf } from "./dom.js";

/**
 * @type {{
 *   openOf: (X: Needs, list: Search[]) => OpenSearch | null, s1On: (key: string) => boolean,
 *   openHTML: (K: App, o: OpenSearch, count: number) => string, s1HTML: (K: App, head: (inner: string) => string) => string,
 *   wayHTML: (K: App) => string, fold: () => boolean, mount: (ctx: NeedHandles) => void, run: (text: string) => boolean,
 *   open: (at: number) => void, esc: (K: App) => boolean, enter: () => void, keepTop: () => void, putTop: () => void, _H: HostState
 * }}
 */
export let O01NSX;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    /** @type {HostState} */
    const H = { s1: null, st1: "loaded", way: null, auto: false, shown: null, focus: null, top: null };
    const SC = (/** @type {string} */ id) => (shared.SCREENS || {})[id];
    const SF = () => O01SEARCHFOR || null;
    const SRH = () => O01SRHOST || null;
    const EASE = "cubic-bezier(.2,.8,.2,1)";
    const still = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const NSTATES = new Set([
      "loaded",
      "file",
      "similar",
      "jd",
      "boolean",
      "manual",
      "m-range",
      "m-options",
      "m-keywords",
      "m-spot",
      "m-ind",
      "m-loc",
      "m-lang",
      "m-live"
    ]);
    /** @type {NeedHandles | null} */
    let CTX =
      null; /* the need page's handles, given at each mount of the tab: { K, X, n, key, root, repaint(), fold(v), count() } */

    /* ---- the address: s names the open search ---- */
    const sOf = () => {
      const v = new URLSearchParams(location.search).get("s");
      return v != null && /^\d+$/.test(v) ? +v : null;
    };
    const setS = (/** @type {number | null} */ at) => {
      try {
        const u = new URL(location.href);
        if (at == null) u.searchParams.delete("s");
        else {
          u.searchParams.set("tab", "searches");
          u.searchParams.set("s", String(at));
        }
        history.replaceState(history.state, "", u);
      } catch (e) {
        /* no address change */
      }
    };
    /* the open search of this need: the one the address names, when it is one of this need's searches */
    const openOf = (/** @type {Needs} */ X, /** @type {Search[]} */ list) => {
      const at = sOf();
      if (at == null) return null;
      const s = X.searches[at];
      return s && list.includes(s) && !s.archived ? { at, s } : null;
    };

    /* ---- the kits handed to the hosted screens: the app's kit, with state, redraw and moves that stay in the need ---- */
    const KS = (/** @type {App} */ K) =>
      Object.assign(Object.create(K), {
        state: () => H.st1,
        setState: (/** @type {string} */ s) => {
          if (!NSTATES.has(s)) return; /* "one" after go(o01-searches): the search is already open in the tab */
          if (s === "loaded" && H.way) {
            H.way = null;
            H.auto = false;
            H.st1 = "loaded";
            H.s1 = CTX && CTX.key;
            H.focus = "read";
            return CTX && CTX.repaint();
          } /* a start window's Run search: step 1 in the box */
          H.st1 = s;
          if (s !== "loaded") H.way = s;
          paintS(K);
        },
        redraw: () => paintS(K),
        arg: () => null,
        go: (/** @type {string} */ v, /** @type {string | null} */ tab, /** @type {string} */ arg) => {
          const at = v === "o01-searches" ? (String(arg || "").match(/(?:^|&)s=(\d+)/) || [])[1] : null;
          if (at != null && CTX) return openSearch(+at);
          return K.go(v, tab, arg);
        },
        nsxClose: () => {
          H.way = null;
          H.auto = false;
          H.st1 = "loaded";
          const w = document.querySelector("#view [data-nsx-hostw]");
          if (w) w.innerHTML = "";
          const ta = one(document, '#view [data-tp="searches"] [data-s-sq]');
          if (ta) ta.focus({ preventScroll: true });
        }
      });
    const KR = (/** @type {App} */ K) =>
      Object.assign(Object.create(K), {
        state: () => "one",
        setState: (/** @type {string} */ s) => {
          if (s === "loaded") return closeSearch();
          paintR(K);
        },
        redraw: () => paintR(K),
        arg: (/** @type {string} */ n) => (n === "state" ? "one" : null),
        go: (/** @type {string} */ v, /** @type {string | null} */ tab, /** @type {string} */ arg) => {
          const at = v === "o01-searches" ? (String(arg || "").match(/(?:^|&)s=(\d+)/) || [])[1] : null;
          if (at != null && CTX) return openSearch(+at);
          return K.go(v, tab, arg);
        }
      });

    /* ---- the hosted drawings ---- */
    function newSearchInner(/** @type {App} */ K, /** @type {string} */ st) {
      const f = SF();
      if (f && f.host && CTX) f.host(CTX.key);
      const sc = SC("o01-search");
      if (!sc) return "";
      return `<div class="scr v-o01-search o01nsx-in" data-st="${K.esc(st)}">${sc.html(KS(K), st)}</div>`;
    }
    function searchInner(/** @type {App} */ K) {
      const sc = SC("o01-searches"),
        h = SRH();
      if (!sc) return "";
      if (h) h.on = true;
      try {
        return `<div class="scr v-o01-searches o01nsx-in" data-st="one">${sc.html(KR(K), "one")}</div>`;
      } finally {
        if (h) h.on = false;
      }
    }
    function mountNew(/** @type {App} */ K, /** @type {HTMLElement | null} */ el) {
      const sc = SC("o01-search"),
        r = el && one(el, ".o01nsx-in");
      if (!sc || !r) return;
      sc.mount?.(r, KS(K), H.st1);
    }
    function mountSearch(/** @type {App} */ K, /** @type {HTMLElement | null} */ el) {
      const sc = SC("o01-searches"),
        h = SRH(),
        r = el && one(el, ".o01nsx-in");
      if (!sc || !r) return;
      if (h) h.on = true;
      try {
        sc.mount?.(r, KR(K));
      } finally {
        if (h) h.on = false;
      }
    }
    /* a redraw asked by New search inside the tab: only its host is drawn again (the box grows from its old height to its new one) */
    function paintS(/** @type {App} */ K) {
      const el = one(document, "#view [data-nsx-host1],#view [data-nsx-hostw]");
      if (!el) return;
      const c0 = el.closest("[data-nsx-s1]"),
        card = c0 instanceof HTMLElement ? c0 : null,
        h0 = card ? card.offsetHeight : 0;
      const html = newSearchInner(K, H.st1);
      el.innerHTML = html;
      el.classList.toggle("auto", !!H.auto);
      K.icons();
      mountNew(K, el);
      grow(card, h0);
      focusStep();
    }
    function paintR(/** @type {App} */ K) {
      const el = one(document, "#view [data-nsx-host2]");
      if (!el) return;
      const html = searchInner(K);
      el.innerHTML = html;
      K.icons();
      mountSearch(K, el);
      focusStep();
    }
    const grow = (/** @type {HTMLElement | null} */ card, /** @type {number} */ h0) => {
      if (!card || !h0 || still() || !card.animate) return;
      const h1 = card.offsetHeight;
      if (Math.abs(h1 - h0) < 4) return;
      card.animate(
        [
          { height: h0 + "px", overflow: "hidden" },
          { height: h1 + "px", overflow: "hidden" }
        ],
        { duration: 220, easing: EASE }
      );
    };
    /* the focus goes to the read sentence at step 1 and to the search's title at step 2, once, when the step is reached */
    function focusStep() {
      const f = H.focus;
      if (!f) return;
      const el =
        f === "read"
          ? one(document, "#view [data-nsx-s1] [data-s-sent]")
          : one(document, "#view [data-nsx-open] .o01sr-hd2 h1");
      if (!el) return;
      H.focus = null;
      el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }

    /* the card of step 1: the need's card, its head with Full screen, and New search's own box in its read state */
    const s1HTML = (/** @type {App} */ K, /** @type {(inner: string) => string} */ head) =>
      `<section class="card o01nt-sx o01nsx-s1" data-nsx-s1>${head(`<button type="button" class="btn xs o01nsx-fs" data-nsx-full data-tip="Open this reading on the New search screen">${K.ic("maximize-2")}Full screen</button>`)}<div class="o01nsx-host o01nsx-h1" data-nsx-host1>${newSearchInner(K, "loaded")}</div></section>`;
    /* a start window over the need: New search drawn in that way's state; only its window shows (lifted to the top layer by shell.js, one backdrop) */
    const wayHTML = (/** @type {App} */ K) =>
      `<div class="o01nsx-host o01nsx-hw ${H.auto ? "auto" : ""}" data-nsx-hostw>${H.way ? newSearchInner(K, H.st1) : ""}</div>`;
    /* step 2: the link back and Full screen, then the page of the search as it is today */
    function openHTML(/** @type {App} */ K, /** @type {OpenSearch} */ o, /** @type {number} */ count) {
      const h = SRH();
      if (H.shown !== o.at) {
        H.shown = o.at;
        if (h && h.open) h.open();
      }
      return `<div class="o01nsx-open" data-nsx-open><div class="o01nsx-bar"><button type="button" class="o01nsx-lnk" data-nsx-list>${K.ic("chevron-left")}<span>All searches of this need</span><span class="cnt num">${count}</span></button><span class="sp"></span><button type="button" class="btn xs o01nsx-fs" data-nsx-full data-tip="Open this search on its own page">${K.ic("maximize-2")}Full screen</button></div>
      <div class="o01nsx-host o01nsx-h2" data-nsx-host2>${searchInner(K)}</div></div>`;
    }

    /* ---- the moves ---- */
    function startRead(/** @type {string} */ text) {
      const C = CTX,
        f = SF();
      if (!C || !f || !f.host) return false;
      const t = String(text || "").trim();
      f.host(C.key, t, true);
      H.way = null;
      H.s1 = C.key;
      H.focus = "read";
      if (t) {
        H.st1 = "loaded";
        H.auto = false;
        C.repaint();
        return press(".o01nsx-h1 .o01bx [data-s-run]");
      }
      H.st1 = "manual";
      H.way = "manual";
      H.auto = true;
      C.repaint();
      return press(".o01nsx-hw .o01sheet [data-s-run]");
    } /* the need's own criteria: Select manually's Run search, its window never shown */
    const press = (/** @type {string} */ sel) => {
      const b = one(document, "#view " + sel);
      if (b instanceof HTMLButtonElement && !b.disabled) {
        b.click();
        return true;
      }
      return false;
    };
    function openWay(/** @type {string} */ w) {
      const C = CTX;
      if (!C) return;
      const f = SF();
      if (f && f.host) f.host(C.key);
      H.way = w;
      H.st1 = w;
      H.auto = false;
      paintS(C.K);
    }
    function leaveRead() {
      const f = SF();
      if (f && f.hostClear) f.hostClear();
      H.s1 = null;
      H.st1 = "loaded";
      if (CTX) {
        CTX.repaint();
        const ta = oneOf(document, '#view [data-tp="searches"] [data-s-sq]', HTMLTextAreaElement);
        if (ta) {
          ta.focus({ preventScroll: true });
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }
    }
    function openSearch(/** @type {number} */ at) {
      const C = CTX;
      if (!C) return;
      const f = SF();
      if (H.s1 && f && f.hostClear) f.hostClear();
      H.s1 = null;
      H.way = null;
      H.auto = false;
      H.st1 = "loaded";
      H.shown = null;
      H.focus = "title";
      setS(at);
      C.fold(true);
      C.repaint(true);
    }
    function closeSearch() {
      const C = CTX;
      H.shown = null;
      setS(null);
      if (!C) return;
      C.fold(false);
      C.repaint(true);
      const b = one(document, '#view [data-tp="searches"] [data-s-runsearch]');
      if (b) b.focus({ preventScroll: true });
    }
    function full() {
      const C = CTX;
      if (!C) return;
      const o = openOf(C.X, C.list());
      if (o) return C.K.go("o01-searches", null, `state=one&s=${o.at}&from=need`);
      if (H.s1) return C.K.go("o01-search", null, "from=need");
    }
    /* "Back to the need" on the full page (screen.js, screen-searches.js draw it when the address says from=need): the need's Searches tab, the state left */
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-nsx-back]");
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const K = APP;
        if (!K) return;
        const s = document.body.dataset.cur === "o01-searches" ? sOf() : null;
        K.go("o01-need", null, "tab=searches" + (s != null ? "&s=" + s : ""));
      },
      true
    );

    O01NSX = {
      /* the need page asks, at each drawing of its Searches tab */
      openOf,
      s1On: key => H.s1 != null && H.s1 === key,
      openHTML,
      s1HTML,
      wayHTML,
      fold: () => sOf() != null,
      /* the need page's mount of the tab: the handles, then the hosted screens' own mounts */
      mount(ctx) {
        CTX = ctx;
        const K = ctx.K,
          p = ctx.panel();
        if (!p) return;
        const w = one(p, "[data-nsx-hostw]");
        if (w && H.way) {
          mountNew(K, w);
        }
        const h1 = one(p, "[data-nsx-host1]");
        if (h1) mountNew(K, h1);
        const h2 = one(p, "[data-nsx-host2]");
        if (h2) mountSearch(K, h2);
        if (H.s1 && H.s1 !== ctx.key) H.s1 = null; /* another need: its own typing state */
        if (p.__nsx) return focusStep();
        p.__nsx = true; /* the tab's element stays across its own redraws: one listener */
        p.addEventListener(
          "click",
          e => {
            const t = near(e, "[data-nsx-list],[data-nsx-full],[data-nsx-s1] [data-s-edit],[data-nsx-way]");
            if (!t || !p.contains(t)) return;
            if (t.matches("[data-s-edit]")) {
              e.preventDefault();
              e.stopPropagation();
              return leaveRead();
            } /* Change: back to the typing state with the sentence */
            e.preventDefault();
            e.stopPropagation();
            if (t.matches("[data-nsx-list]")) return closeSearch();
            if (t.matches("[data-nsx-full]")) return full();
            if (t.matches("[data-nsx-way]")) return openWay(t.dataset.nsxWay ?? "");
          },
          true
        );
        focusStep();
      },
      run: text => startRead(text),
      open: at => openSearch(at),
      /* Escape on the need page: the hosted screen's own Escape first, then a start window closes, then step 1 returns to the typing state */
      esc(/** @type {App} */ K) {
        if (!CTX) return false;
        if (sOf() != null && document.querySelector("#view [data-nsx-host2]")) {
          const sc = SC("o01-searches");
          return !!(sc && sc.esc && sc.esc(KR(K)) === true);
        }
        if (H.way && !H.auto) {
          const sc = SC("o01-search");
          if (sc && sc.esc && sc.esc(KS(K)) === true) return true;
          KS(K).nsxClose();
          return true;
        }
        if (H.s1 && document.querySelector("#view [data-nsx-s1]")) {
          leaveRead();
          return true;
        }
        return false;
      },
      /* the need page drawn after another screen: no start window stays open (step 1 stays, for Back to the need from full screen) */
      enter() {
        H.way = null;
        H.auto = false;
        H.st1 = "loaded";
        H.top = null;
      },
      /* the outer scroll kept across a full drawing of the page while a search is open in the tab */
      keepTop() {
        const sc = document.querySelector("#view .scr");
        H.top = sc && sOf() != null ? sc.scrollTop : null;
      },
      putTop() {
        const sc = document.querySelector("#view .scr");
        if (sc && H.top != null && sOf() != null) sc.scrollTop = H.top;
        H.top = null;
      },
      _H: H
    };
  })();
}
