/* One picker for every input marked data-o01pk: the Location field of a search's criteria
   (screen-searches-crit.js) and of New need's search step (screen-newneed.js). Typing shows at most 8 of the people search's own place names
   (O01PLACES, li-places.js): those with a word that starts with what was typed, compared without case and accents; the country first
   when it matches, then the most carried places first. Arrow keys move, Enter or a click puts the exact name in the field and lets the field's
   own Enter add it as a chip (the input is then marked data-o01pk-exact: the name is one value); Escape closes. Free text stays: Enter with no
   suggestion chosen adds what was typed, as before. The list is drawn under the field in a fixed layer on the body (nothing of the page moves).
   O01PK: { suggest(text) -> [{ name, kind, n }], kindOf(name), valuesOf(input), nameOf(value), townOf(value) }. valuesOf: the values a field's Enter
   adds: a picked place whole ("Ghent, Belgium" is one place), else what was typed, cut at each comma or semicolon; every screen's Enter
   reads it. nameOf: the picker's own name for a value, or null: a place the picker offers is a place of the people search, and every
   screen sends it as it is written, whatever the page's own place list holds (screen-searches.js listVal). */
import { O01PLACES } from "./li-places.js";

/** @typedef {{ name: string, kind: string, n: number }} Suggestion */
/** @typedef {{ name: string, n: number, f: string }} Place */
/**
 * @type {{
 *   suggest: (text: string) => Suggestion[], kindOf: (name: string) => string,
 *   valuesOf: (t: HTMLInputElement | null | undefined) => string[], nameOf: (v: unknown) => string | null,
 *   townOf: (v: unknown) => string | null, MAX: number
 * }}
 */
export let O01PK;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const MAX = 8;
    const fold = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
    const esc = (/** @type {unknown} */ s) =>
      String(s).replace(
        /[&<>"']/g,
        c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
      );
    const rx = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const data = () => O01PLACES || { country: { code: "BE", name: "Belgium" }, places: [] };
    const kindOf = (/** @type {string} */ name) =>
      /Metropolitan Area$/i.test(name)
        ? "Metropolitan area"
        : /,/.test(name)
          ? "Town"
          : / Region$/i.test(name)
            ? "Region"
            : name === data().country.name
              ? "Country"
              : "Town";
    /** @type {Place[] | null} */
    let IDX = null;
    const index = () =>
      IDX ||
      (IDX = data()
        .places.filter(p => Array.isArray(p) && typeof p[0] === "string")
        .map(p => ({ name: p[0], n: +p[1] || 0, f: fold(p[0]) }))
        .sort((a, b) => b.n - a.n));
    function suggest(/** @type {string} */ text) {
      const q = fold(text);
      if (!q) return [];
      /** @type {Suggestion[]} */
      const out = [];
      const re = new RegExp("(^|[^a-z0-9])" + rx(q)),
        c = data().country;
      if (c && re.test(fold(c.name))) out.push({ name: c.name, kind: "Country", n: Infinity });
      for (const p of index()) {
        if (out.length >= MAX) break;
        if (re.test(p.f)) out.push({ name: p.name, kind: kindOf(p.name), n: p.n });
      }
      return out.slice(0, MAX);
    }
    /* ---- the list under a field ---- */
    /** @type {{ el: HTMLDivElement | null, inp: HTMLInputElement | null, items: Suggestion[], at: number }} */
    const st = { el: null, inp: null, items: [], at: -1 };
    const close = () => {
      if (st.el) st.el.remove();
      st.el = null;
      st.items = [];
      st.at = -1;
      st.inp = null;
    };
    const place = () => {
      if (!st.el || !st.inp || !st.inp.isConnected) return close();
      const r = st.inp.getBoundingClientRect();
      st.el.style.width = "max-content";
      st.el.style.minWidth = Math.max(260, r.width) + "px";
      st.el.style.maxWidth = "none";
      const want = st.el.getBoundingClientRect().width,
        left = Math.max(8, Math.min(r.left, innerWidth - want - 8)),
        room = innerWidth - left - 8;
      st.el.style.left = left + "px";
      st.el.style.maxWidth = room + "px";
      if (want > room) st.el.style.width = room + "px";
      const h = st.el.offsetHeight,
        below = r.bottom + 4,
        top = below + h > innerHeight - 8 ? Math.max(8, r.top - 4 - h) : below;
      st.el.style.top = top + "px";
    };
    const draw = () => {
      if (!st.el) return;
      st.el.innerHTML = st.items
        .map(
          (s, i) =>
            `<div class="o01pk-i${i === st.at ? " on" : ""}" role="option" aria-selected="${i === st.at}" data-o01pk-i="${i}"><span class="o01pk-n">${esc(s.name)}</span><span class="o01pk-k">${esc(s.kind)}</span></div>`
        )
        .join("");
    };
    function open(/** @type {HTMLInputElement} */ inp) {
      const items = suggest(inp.value);
      if (!items.length) return close();
      if (!st.el) {
        st.el = document.createElement("div");
        st.el.className = "o01pk-list";
        st.el.setAttribute("role", "listbox");
        st.el.setAttribute("data-o01pk-list", "");
        st.el.addEventListener("mousedown", e => {
          const it = e.target instanceof Element ? e.target.closest("[data-o01pk-i]") : null;
          e.preventDefault();
          if (it instanceof HTMLElement) pick(Number(it.dataset.o01pkI), true);
        });
        document.body.appendChild(st.el);
      }
      st.inp = inp;
      st.items = items;
      st.at = -1;
      draw();
      place();
    }
    function pick(/** @type {number} */ i, /** @type {boolean} */ click) {
      const inp = st.inp,
        s = st.items[i];
      if (!inp || !s) return;
      inp.value = s.name;
      inp.setAttribute("data-o01pk-exact", "");
      close();
      if (click) inp.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    }
    /** @returns {t is HTMLInputElement} */
    const isPk = (/** @type {EventTarget | null} */ t) =>
      t instanceof HTMLInputElement && t.matches("input[data-o01pk]");
    document.addEventListener(
      "input",
      e => {
        if (!isPk(e.target)) return;
        e.target.removeAttribute("data-o01pk-exact");
        open(e.target);
      },
      true
    );
    document.addEventListener(
      "keydown",
      e => {
        const t = e.target;
        if (!isPk(t) || !st.el || st.inp !== t) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          const n = st.items.length;
          st.at = e.key === "ArrowDown" ? (st.at + 1) % n : (st.at - 1 + n) % n;
          draw();
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
          return;
        }
        if (e.key === "Enter") {
          if (st.at >= 0) pick(st.at, false);
          else close(); /* the field's own Enter then adds the value */
        }
      },
      true
    );
    document.addEventListener(
      "focusout",
      e => {
        if (isPk(e.target))
          setTimeout(() => {
            if (st.inp && document.activeElement !== st.inp) close();
          }, 0);
      },
      true
    );
    addEventListener("resize", () => place());
    addEventListener("scroll", () => place(), true);
    const valuesOf = (/** @type {HTMLInputElement | null | undefined} */ t) =>
      (t && t.hasAttribute && t.hasAttribute("data-o01pk-exact")
        ? [String(t.value)]
        : String(t && t.value != null ? t.value : "").split(/[,;]/)
      )
        .map(x => x.trim())
        .filter(Boolean);
    const nameOf = (/** @type {unknown} */ v) => {
      const f = fold(v),
        c = data().country;
      if (!f) return null;
      if (c && fold(c.name) === f) return c.name;
      const p = index().find(x => x.f === f);
      return p ? p.name : null;
    };
    /* the picker's name for a town written alone or with its country ("Ghent", "Ghent, Belgium"), the most carried one, or null */
    const townOf = (/** @type {unknown} */ v) => {
      const f = fold(v).replace(`, ${fold(data().country.name)}`, "");
      return (f && index().find((/** @type {{ f: string }} */ x) => x.f.startsWith(`${f}, `))?.name) || null;
    };
    O01PK = { suggest, kindOf, valuesOf, nameOf, townOf, MAX };
  })();
}
