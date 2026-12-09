/* The brand's own file: the product's mark, and the brand of the settings applied to the page.
   It runs after ui/words.js (window.APPBRAND, from the boot answer: { name, logo, colour, accent }) and before the kit.

   window.APPMARK
     svg(size)     the Jar (docs/DESIGN.md "The name mark"): 24, the full form (a #141414 line, a #F2B33D crescent inside),
                   for 24 px and up; 16, the small form (the jar filled, the moon a full disc, nothing under 2 px).
                   The same drawings as brand/mark-24.svg and brand/mark-16.svg (brand/tests/brand.test.mjs keeps them equal).
     draw(root)    fills every empty [data-brand-mark] under root with the mark ([data-brand-mark="16"]: the small form).
     apply()       the page: its title is the brand's name; the brand's colour is the kit's accent (--brand, --blue and
                   its tones; the accent, when the settings name one, is --brand-accent); the page icon is the brand's
                   logo, else the small mark; the name beside the mark is set in Inter, weight 650.
   The kit draws the name and the logo (an <img> when the settings name a logo, else an empty [data-brand-mark]); this file
   draws only the mark, and draws it again whenever the kit draws a new empty place for it. */
(function (root) {
  "use strict";
  const INK = "#141414", MOON = "#F2B33D";
  const FORMS = {
    24: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><g transform="scale(0.75)"><defs><mask id="ms-moon-24"><rect width="32" height="32" fill="#fff"/><circle cx="18.2" cy="17.6" r="4.3" fill="#000"/></mask></defs><rect x="11" y="3.4" width="10" height="4.4" rx="1.5" stroke="${INK}" stroke-width="2.2"/><path d="M10.6 7.9h10.8c1.8 1.6 3.1 3.5 3.1 6.1v10.4a4.1 4.1 0 0 1-4.1 4.1h-8.8a4.1 4.1 0 0 1-4.1-4.1V14c0-2.6 1.3-4.5 3.1-6.1z" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="15.4" cy="19.6" r="5.2" fill="${MOON}" mask="url(#ms-moon-24)"/></g></svg>`,
    16: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="1.25" width="6" height="2.75" rx="0.75" fill="${INK}"/><path d="M5.3 3.95h5.4c.9.8 1.55 1.75 1.55 3.05v5.2a2.05 2.05 0 0 1-2.05 2.05H5.8a2.05 2.05 0 0 1-2.05-2.05V7c0-1.3.65-2.25 1.55-3.05z" fill="${INK}"/><circle cx="8" cy="9.75" r="2.25" fill="${MOON}"/></svg>`,
  };
  const svg = (size) => FORMS[Number(size) < 24 ? 16 : 24];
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
        + "[data-brand-mark]{display:inline-flex;align-items:center;justify-content:center;flex:none}[data-brand-mark] svg{display:block}";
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
