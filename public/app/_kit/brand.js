/* The brand's own file: the product's mark, and the brand of the settings applied to the page.
   It runs after ui/words.js (window.APPBRAND, from the boot answer: { name, logo, colour, accent }) and before the kit.

   window.APPMARK
     svg(size, fill) the product's mark, the first shape of brand/moonshine.svg, in a square box: 24 and up, or 16. Black, or the
                   fill given (white on a dark picture). The same drawings as brand/mark-24.svg and brand/mark-16.svg
                   (brand/tests/brand.test.mjs keeps them equal).
     draw(root)    fills every empty [data-brand-mark] under root with the mark ([data-brand-mark="16"]: the small form).
     apply()       the page: its title is the brand's name; the brand's colour is the kit's accent (--brand, --blue and
                   its tones; the accent, when the settings name one, is --brand-accent); the page icon is the brand's
                   logo, else the small mark; the name beside the mark is set in Inter, weight 650.
   The kit draws the name and the logo (an <img> when the settings name a logo, else an empty [data-brand-mark]); this file
   draws only the mark, and draws it again whenever the kit draws a new empty place for it. */
(function (root) {
  "use strict";
  const INK = "#000", MOON = "#F2B33D";
  const MARK = "m110.5 223.8-60.32 38.34v-14.11l50.01-31.41c0.1249-0.1873 0.06244-0.4371-0.1249-0.562l-39.4-21.6-57.13 31.78v60l54.51 31.53 53.57-34.65v-58.88c0-0.3746-0.6868-0.6244-1.124-0.4371zm-66.37 78.74-34.22-19.67v-52.95l50.64-29.6 29.72 16.61-46.14 28.35v57.26z";
  const BOX = "-6.42 192.115 128 128";
  const form = (n, fill) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="${BOX}" aria-hidden="true"><path d="${MARK}" fill="${fill || INK}"/></svg>`;
  const svg = (size, fill) => form(Number(size) < 24 ? 16 : 24, fill);
  const brand = () => root.APPBRAND || { name: "", logo: null, colour: null, accent: null };

  function draw(where) {
    const doc = root.document;
    if (!doc) return;
    const base = where || doc;
    const places = [...(base.matches && base.matches("[data-brand-mark]") ? [base] : []), ...base.querySelectorAll("[data-brand-mark]")];
    for (const el of places) if (!el.firstElementChild) el.innerHTML = svg(el.getAttribute("data-brand-mark") || 24);
  }

  /* a #rrggbb colour mixed toward white (t > 0) or black (t < 0) */
  const HEX = /^#[0-9a-fA-F]{6}$/;
  function mix(hex, t) {
    const to = t > 0 ? 255 : 0, k = Math.abs(t);
    return "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("");
  }

  function apply() {
    const doc = root.document;
    if (!doc) return;
    const b = brand();
    if (b.name) doc.title = String(b.name);
    const css = doc.documentElement.style;
    if (b.colour && HEX.test(b.colour)) {
      css.setProperty("--brand", b.colour);
      css.setProperty("--blue", b.colour);
      css.setProperty("--blue-ink", mix(b.colour, -0.25));
      css.setProperty("--blue-soft", mix(b.colour, 0.9));
      css.setProperty("--blue-line", mix(b.colour, 0.75));
    }
    if (b.accent && HEX.test(b.accent)) css.setProperty("--brand-accent", b.accent);
    const head = doc.head || doc.documentElement;
    let icon = doc.querySelector("link[rel=icon]");
    if (!icon) { icon = doc.createElement("link"); icon.setAttribute("rel", "icon"); head.appendChild(icon); }
    if (b.logo) icon.setAttribute("href", String(b.logo));
    else { icon.setAttribute("type", "image/svg+xml"); icon.setAttribute("href", "data:image/svg+xml," + encodeURIComponent(svg(16))); }
    if (!doc.getElementById("ms-brand-style")) {
      const st = doc.createElement("style");
      st.id = "ms-brand-style";
      st.textContent = "[data-brand-name]{font-family:Inter,system-ui,sans-serif;font-weight:650;letter-spacing:-.025em}"
        + "[data-brand-mark]{display:inline-flex;align-items:center;justify-content:center;flex:none;background:none;border-radius:0}[data-brand-mark] svg{display:block;width:100%;height:100%}";
      head.appendChild(st);
    }
    draw();
  }

  root.APPMARK = { INK, MOON, svg, draw, apply };
  if (!root.document) return;
  apply();
  /* the kit draws its screens after this file runs, and draws them again: the mark goes into each new empty place */
  if (root.MutationObserver) {
    new root.MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) draw(n);
    }).observe(root.document.documentElement, { childList: true, subtree: true });
  }
})(typeof window !== "undefined" ? window : globalThis);
