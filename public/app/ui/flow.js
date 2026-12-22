/* The funnel drawing of the Moonshine version: one flowing ribbon across the steps.
   The path maths come from the signed Dashboard A "Flow" (3-app-product/dash-a/screen.js, flowSVG).
   Use: O01FLOW.svg([{ col, v: [n0..n5] }, ...], { h, min, pad, solid, glow, cls, align: "left" })   one layer per need, or one layer alone.
        O01FLOW.col(K, label, icon, value, valueOfTheStepBefore, attributes, picked)   the column drawn over the ribbon.
        O01FLOW.paint(colour)   the kit's blue (#0078d7) as var(--chart), the charts' colour of the settings (product.chart, _kit/brand.js); any other colour as given. */
/** @import { App } from "../../../src/screen-types.ts" */
/** @typedef {{ col: string | undefined, v: number[] }} FlowLayer (a need drawn before it has its colour has none: the stop colour then reads "undefined") */
/** @typedef {{ h?: number, min?: number, pad?: number | null, solid?: boolean, glow?: boolean, cls?: string, align?: string }} FlowOptions */
/** @typedef {{ svg(layers: FlowLayer[], o?: FlowOptions): string, col(K: App, label: string, icon: string, v: number, prev: number, attrs?: string, on?: boolean): string, paint(c: string | undefined): string | undefined }} Flow */
/** @type {Flow} */
export let O01FLOW;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  O01FLOW = (function () {
    let uid = 0;
    const paint = (/** @type {string | undefined} */ c) => (String(c).toLowerCase() === "#0078d7" ? "var(--chart)" : c);
    /**
     * @param {FlowLayer[]} layers
     * @param {FlowOptions} o
     */
    function svg(layers, o = {}) {
      const W = 1000,
        H = o.h || 200,
        n = layers[0].v.length,
        cw = W / n,
        pad = o.pad == null ? 0.16 : o.pad,
        min = o.min || 10;
      const tot = Array.from({ length: n }, (_, i) => layers.reduce((a, L) => a + (L.v[i] || 0), 0)),
        max = Math.max(1, ...tot);
      const hh = tot.map(v => (v ? min + (H - min - 6) * Math.sqrt(v / max) : 2));
      /** @type {{ t: number[], b: number[] }[]} */
      const lay = layers.map(() => ({ t: [], b: [] }));
      for (let i = 0; i < n; i++) {
        let y = (H - hh[i]) / 2;
        layers.forEach((L, j) => {
          const s = tot[i] ? (hh[i] * (L.v[i] || 0)) / tot[i] : 0;
          lay[j].t.push(y);
          y += s;
          lay[j].b.push(y);
        });
        if (!tot[i])
          lay.forEach(l => {
            l.t[i] = H / 2 - 1;
            l.b[i] = H / 2 + 1;
          });
      }
      const left = o.align === "left",
        xl = (/** @type {number} */ i) => i * cw + (left ? 0 : cw * pad),
        xr = (/** @type {number} */ i) => (i + 1) * cw - cw * pad * (left ? 2 : 1),
        f = (/** @type {number} */ v) => +v.toFixed(1);
      const edge = (/** @type {number[]} */ ys, /** @type {boolean} */ fwd) => {
        let d = "";
        const idx = fwd ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
        idx.forEach((i, m) => {
          const a = fwd ? xl(i) : xr(i),
            b = fwd ? xr(i) : xl(i);
          if (m === 0) d += (fwd ? "M" : "L") + f(a) + " " + f(ys[i]);
          else {
            const p = idx[m - 1],
              pa = fwd ? xr(p) : xl(p),
              mid = f((a + pa) / 2);
            d += `C${mid} ${f(ys[p])} ${mid} ${f(ys[i])} ${f(a)} ${f(ys[i])}`;
          }
          d += `L${f(b)} ${f(ys[i])}`;
        });
        return d;
      };
      const id = "o01f" + ++uid;
      const defs = layers
        .map(
          (L, j) =>
            `<linearGradient id="${id}g${j}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" style="stop-color:${paint(L.col)}" stop-opacity="${o.solid ? 0.95 : 0.94}"/><stop offset="1" style="stop-color:${paint(L.col)}" stop-opacity="${o.solid ? 0.55 : 0.4}"/></linearGradient>`
        )
        .join("");
      const paths = layers
        .map(
          (L, j) =>
            `<path d="${edge(lay[j].t, true)}${edge(lay[j].b, false)}Z" fill="url(#${id}g${j})"${layers.length > 1 ? ` stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"` : ""}/>`
        )
        .join("");
      const glow = o.glow
        ? `<path d="${edge(lay[0].t, true)}${edge(lay[layers.length - 1].b, false)}Z" fill="url(#${id}hal)" transform="translate(0 7)" opacity=".55"/>`
        : "";
      return `<svg class="o01fsvg ${o.cls || ""}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>${defs}<linearGradient id="${id}hal" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--chart)" stop-opacity="0"/><stop offset="1" style="stop-color:var(--chart)" stop-opacity=".12"/></linearGradient></defs>${glow}${paths}</svg>`;
    }
    /**
     * @param {App} K
     * @param {string} label
     * @param {string} icon
     * @param {number} v
     * @param {number} prev
     * @param {string} attrs
     * @param {boolean} on
     */
    const col = (K, label, icon, v, prev, attrs = "", on = false) =>
      `<a class="o01fc ${on ? "on" : ""}" ${attrs}><span class="l">${K.ic(icon)}${label}</span><span class="v"><b class="num">${v}</b>${prev && v ? `<em class="pc ${v / prev >= 0.5 ? "hi" : ""}" data-tip="Share of the step before">${K.ic("arrow-right")}${Math.round((v / prev) * 100)}%</em>` : ""}</span></a>`;
    return { svg, col, paint };
  })();
}
