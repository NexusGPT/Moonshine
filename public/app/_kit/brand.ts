/* The brand's own file: the product's mark, and the brand of the settings applied to the page.
   It runs after ui/words.ts (APPBRAND, from the boot answer: { name, logo, colour, accent, chart }) and before the kit.

   APPMARK
     svg(size, fill) the product's mark, the first shape of brand/moonshine.svg, in a square box: 24 and up, or 16. Black, or the
                   fill given (white on a dark picture). The same drawings as brand/mark-24.svg and brand/mark-16.svg
                   (brand/tests/brand.test.ts keeps them equal).
     lockup(fill)  the whole logo of brand/lockup.svg: the mark and the word in its own lettering, in a box cut to the drawing.
     named()       the brand where the page names the product: the logo of the settings, else the mark, and the typed name beside
                   it; the product's own name with no logo of the settings is the whole logo, with no typed name.
     draw(root)    fills every empty [data-brand-mark] under root with the mark ([data-brand-mark="16"]: the small form) and
                   every empty [data-brand-lockup] with the whole logo.
     apply()       the page: its title is the brand's name; the brand's colour is the kit's accent (--brand, --blue and
                   its tones; the accent, when the settings name one, is --brand-accent; the charts' colour is --chart, #0078d7 when
                   the settings name none); the page icon is the brand's
                   logo, else the small mark; the name beside the mark is set in Inter, weight 650.
   The kit draws the name and the logo (an <img> when the settings name a logo, else an empty [data-brand-mark]); this file
   draws only the mark, and draws it again whenever the kit draws a new empty place for it. */
import { APPBRAND } from "../ui/words.ts";

export type Mark = {
  INK: string;
  MOON: string;
  svg(size: number | string, fill?: string): string;
  lockup(fill?: string): string;
  named(): string;
  draw(where?: Element | Document): void;
  apply(): void;
};
export let APPMARK: Mark;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function (root) {
    "use strict";
    const INK = "#000",
      MOON = "#F2B33D",
      CHART = "#0078d7";
    const MARK =
      "m110.5 223.8-60.32 38.34v-14.11l50.01-31.41c0.1249-0.1873 0.06244-0.4371-0.1249-0.562l-39.4-21.6-57.13 31.78v60l54.51 31.53 53.57-34.65v-58.88c0-0.3746-0.6868-0.6244-1.124-0.4371zm-66.37 78.74-34.22-19.67v-52.95l50.64-29.6 29.72 16.61-46.14 28.35v57.26z";
    const BOX = "-6.42 192.115 128 128";
    const form = (n: number, fill?: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="${BOX}" aria-hidden="true"><path d="${MARK}" fill="${fill || INK}"/></svg>`;
    const svg = (size: number | string, fill?: string) => form(Number(size) < 24 ? 16 : 24, fill);
    const LOCKUP =
      '<path d="m110.5 223.8-60.32 38.34v-14.11l50.01-31.41c0.1249-0.1873 0.06244-0.4371-0.1249-0.562l-39.4-21.6-57.13 31.78v60l54.51 31.53 53.57-34.65v-58.88c0-0.3746-0.6868-0.6244-1.124-0.4371zm-66.37 78.74-34.22-19.67v-52.95l50.64-29.6 29.72 16.61-46.14 28.35v57.26z" fill="#000"/><path d="m182.7 226.9-17.67 24.98-18.29-24.98h-11.8v52.82h12.61v-29.28l14.55 20.04h5.37l14.3-20.04v29.28h12.86v-52.82h-11.93z" fill="#000"/><circle cx="414.2" cy="230" r="7.269" fill="#000"/><path d="m218.5 239.8c-11.61 0-20.29 8.367-20.29 20.23 0 11.93 8.929 20.42 20.42 20.42 11.49 0 20.6-8.367 20.6-20.42 0-11.93-9.179-20.23-20.73-20.23zm0.1249 29.03c-4.745 0-8.117-3.684-8.117-8.617 0-4.995 3.497-8.679 8.117-8.679s8.18 3.559 8.18 8.492c0 4.995-3.559 8.804-8.18 8.804z" fill="#000"/><path d="m262.1 239.8c-11.61 0-20.17 8.367-20.17 20.23 0 11.93 8.929 20.42 20.36 20.42 11.55 0 20.48-8.367 20.48-20.42 0-11.93-9.116-20.23-20.67-20.23zm0.1249 29.03c-4.745 0-8.18-3.559-8.18-8.617s3.497-8.679 8.18-8.679c4.62 0 8.117 3.434 8.117 8.492 0 4.995-3.497 8.804-8.117 8.804z" fill="#000"/><path d="m309.3 239.8c-4.496 0-8.304 1.623-10.68 3.934v-3.06h-12.36v39.02h12.55v-22.1c0-3.809 2.997-6.181 6.306-6.181 3.559 0 6.119 2.248 6.119 6.306v21.98h12.8v-23.41c0-10.43-6.057-16.48-14.74-16.48z" fill="#000"/><path d="m388.6 239.8c-4.496 0-8.617 1.811-11.11 4.183v-17.73h-12.49v53.45h12.43v-22.23c0-3.934 2.997-6.119 6.244-6.119 3.621 0 6.556 2.06 6.556 6.431v21.92h12.3v-23.48c0-10.55-5.869-16.42-13.92-16.42z" fill="#000"/><rect x="407.9" y="240.7" width="12.75" height="39.01" fill="#000"/><path d="m449.2 239.8c-4.496 0-8.304 1.748-10.43 3.996v-3.122h-12.49v39.02h12.92v-22.1c0-3.934 2.872-6.244 6.057-6.244 3.434 0 6.057 2.185 6.057 6.369v21.98h12.8v-23.41c0-10.68-6.057-16.48-14.92-16.48z" fill="#000"/><path d="m508.4 260c0-12.43-8.617-20.48-19.98-20.48-11.61 0-20.85 8.304-20.85 20.54 0 12.36 9.678 20.42 21.35 20.42 9.054 0 16.55-4.683 18.29-12.05l-11.36-1.748c-1.186 2.248-3.934 3.746-7.056 3.746-4.496 0-7.867-3.06-8.429-6.868h27.85c0.1249-1.124 0.1873-2.373 0.1873-3.559zm-27.85-4.62c0.8117-3.559 4.059-5.807 7.93-5.807 3.996 0 7.118 2.31 7.555 5.807h-15.48z" fill="#000"/><path d="m348 255.3c-4.995-0.999-6.681-1.873-6.681-3.809 0-1.748 1.374-2.747 3.621-2.747 2.498 0 4.496 1.436 4.933 3.809l10.8-2.06c-0.9366-6.619-7.68-10.49-16.17-10.49-9.803 0-16.17 4.62-16.17 12.05 0 7.368 5.182 10.68 13.99 12.36 5.557 0.999 7.18 1.936 7.18 3.809 0 1.998-1.873 3.247-4.62 3.247-3.309 0-5.62-1.748-6.119-4.558l-11.49 2.185c0.999 7.305 8.242 11.36 17.3 11.36 10.24 0 16.86-4.87 16.86-12.68 0-7.555-4.995-10.8-13.42-12.49z" fill="#000"/>';
    const lockup = (fill?: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 190 512 132" aria-hidden="true">${fill ? LOCKUP.split('fill="#000"').join(`fill="${fill}"`) : LOCKUP}</svg>`;
    const brand = () => APPBRAND || { name: "", logo: null, colour: null, accent: null, chart: null };

    const ESCAPES: { [c: string]: string } = { "&": "&amp;", "<": "&lt;", '"': "&quot;" };
    function named() {
      const { logo, name } = brand(),
        said = String(name).replace(/[&<"]/g, c => ESCAPES[c]);
      if (!logo && name === "Moonshine")
        return `<span class="lockup" data-brand-lockup role="img" aria-label="${said}"></span>`;
      return `${logo ? `<img class="logo" src="${String(logo).replace(/[&<"]/g, c => ESCAPES[c])}" alt="${said}">` : '<span class="logo mark" data-brand-mark aria-hidden="true"></span>'}<span class="prod" data-brand-name>${said}</span>`;
    }

    function draw(where?: Element | Document) {
      const doc = root.document;
      if (!doc) return;
      const base = where || doc;
      const places = [
        ...(base instanceof Element && base.matches("[data-brand-mark]") ? [base] : []),
        ...base.querySelectorAll("[data-brand-mark]")
      ];
      for (const el of places) if (!el.firstElementChild) el.innerHTML = svg(el.getAttribute("data-brand-mark") || 24);
      const whole = [
        ...(base instanceof Element && base.matches("[data-brand-lockup]") ? [base] : []),
        ...base.querySelectorAll("[data-brand-lockup]")
      ];
      for (const el of whole)
        if (!el.firstElementChild) el.innerHTML = lockup(el.getAttribute("data-brand-lockup") || "");
    }

    /* a #rrggbb colour mixed toward white (t > 0) or black (t < 0) */
    const HEX = /^#[0-9a-fA-F]{6}$/;
    function mix(hex: string, t: number) {
      const to = t > 0 ? 255 : 0,
        k = Math.abs(t);
      return (
        "#" +
        [1, 3, 5]
          .map(i =>
            Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k)
              .toString(16)
              .padStart(2, "0")
          )
          .join("")
      );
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
      css.setProperty("--chart", b.chart && HEX.test(b.chart) ? b.chart : CHART);
      const head = doc.head || doc.documentElement;
      let icon = doc.querySelector("link[rel=icon]");
      if (!icon) {
        icon = doc.createElement("link");
        icon.setAttribute("rel", "icon");
        head.appendChild(icon);
      }
      if (b.logo) icon.setAttribute("href", String(b.logo));
      else {
        icon.setAttribute("type", "image/svg+xml");
        icon.setAttribute("href", "data:image/svg+xml," + encodeURIComponent(svg(16)));
      }
      if (!doc.getElementById("ms-brand-style")) {
        const st = doc.createElement("style");
        st.id = "ms-brand-style";
        st.textContent =
          "[data-brand-name]{font-family:Inter,system-ui,sans-serif;font-weight:650;letter-spacing:-.025em}" +
          "[data-brand-mark]{display:inline-flex;align-items:center;justify-content:center;flex:none;background:none;border-radius:0}[data-brand-mark] svg{display:block;width:100%;height:100%}" +
          "[data-brand-lockup]{display:inline-flex;align-items:center;flex:none;height:30px}[data-brand-lockup] svg{display:block;height:100%;width:auto}";
        head.appendChild(st);
      }
      draw();
    }

    APPMARK = { INK, MOON, svg, lockup, named, draw, apply };
    if (!root.document) return;
    apply();
    /* the kit draws its screens after this file runs, and draws them again: the mark goes into each new empty place */
    if (root.MutationObserver) {
      new root.MutationObserver(list => {
        for (const m of list) for (const n of m.addedNodes) if (n instanceof Element) draw(n);
      }).observe(root.document.documentElement, { childList: true, subtree: true });
    }
  })(typeof window !== "undefined" ? window : globalThis);
}
