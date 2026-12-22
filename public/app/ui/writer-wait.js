/* The larger model answers in 19 to 25 seconds (4 texts, 7 Dec).
   Two scenes, the shapes, sizes, colours and timings of the drawing: `card` (704 x 236, the New need search card) and `line` (774 x 64, the search
   box). The text is read by a moving band; words leave its lines as BLANK pills; the pills gather in the groups of the search. No word, count or
   percent shows before the real answer (W5): the pills' text nodes stay empty until `handover` gives the real words.
   API (O01WW):
     card(key) / line(key)        the HTML of a waiting state; the scene's clock starts at the first call for `key` and survives redraws
     handover(key, words, redraw, sel)  words { place, lang, kw }: the pills take the real first words (2, 2, 4), each group its check; at 380 ms
                                  `redraw()` runs and the card `sel` takes the place of the scene with one cross-fade (180 ms); resolves after
     stop(key)                    a failure: the scene stops at once (the caller redraws its failure message)
     at(seconds | null)           the clock a test sets: every scene draws that moment (null: the real clock again)
   Shapes move by attributes only; no frame runs when the page is hidden, a scene is finished or "reduce motion" is on (W7: the calm last state). */
import { APPBRAND } from "./words.js";

/** @typedef {{ place?: unknown[], lang?: unknown[], kw?: unknown[] }} Words */
/** @typedef {{ draw(t: number, ans: number | null): void, words(ws: string[][]): void }} Scene */
/** @typedef {{ kind: string, t0: number, ans: number | null, views: { el: HTMLElement, s: Scene }[], capT: ReturnType<typeof setTimeout> | 0, over?: boolean, ws?: string[][], swap?: boolean }} Wait */
/** @typedef {{ t0: number, from: number[], to: number[], sw: number, pw: number, hl: SVGElement, pill: SVGElement, tx: SVGTextElement, gi: number, k: number, real: { x: number, pw: number } | null }} Pill */
/** @type {{ card(key: string): string, line(key: string): string, handover(key: string, wd: Words | null | undefined, redraw: () => void, sel?: string | null): Promise<void>, stop(key: string): void, at(sec: number | null): void, HO: { fly: number, word: number, step: number, chk0: number, chk: number, chkStep: number, band: number, swap: number, fade: number } }} */
export let O01WW;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const NS = "http://www.w3.org/2000/svg";
    /**
     * @template {keyof SVGElementTagNameMap} K
     * @param {K} n
     * @param {{ [name: string]: string | number }} a
     * @param {Element} p
     */
    const el = (n, a, p) => {
      const e = document.createElementNS(NS, n);
      for (const k in a) e.setAttribute(k, String(a[k]));
      if (p) p.appendChild(e);
      return e;
    };
    /* the blue tones are the brand colour of the settings (_kit/brand.js sets them on the page), read when a scene draws */
    const tok = (/** @type {string} */ n, /** @type {string} */ d) =>
      getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
    const C = {
      ink: "#141414",
      sub: "#5b616b",
      line: "#e6e8ec",
      line2: "#eef0f3",
      bar: "#e9ebef",
      get blue() {
        return tok("--blue", "#0078d7");
      },
      get soft() {
        return tok("--blue-soft", "#eaf4fd");
      },
      get bl() {
        return tok("--blue-line", "#cfe5f8");
      }
    };
    const ease = (/** @type {number} */ t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) =>
        Math.max(a, Math.min(b, v)),
      lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ m) => a + (b - a) * m;
    const bez = (
      /** @type {number[]} */ p0,
      /** @type {number[]} */ p1,
      /** @type {number[]} */ p2,
      /** @type {number[]} */ p3,
      /** @type {number} */ t
    ) => {
      const u = 1 - t;
      return [
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
      ];
    };
    /** @type {{ [name: string]: string }} */
    const ICON = {
      pin: "M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0 M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
      globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M2 12h20 M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20",
      tag: "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z M7.5 7.5h.01"
    };
    const SPARK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>`;
    /* the hand-over, in seconds after the answer: every pill flies home (.3), its word shows (.2, one after the other by .025), the checks (.15 from
     .1, by .05), the band fades (.3); at .38 the card takes the place of the scene, one cross-fade of .18: done within 600 ms (W3) */
    const HO = {
      fly: 0.3,
      word: 0.2,
      step: 0.025,
      chk0: 0.1,
      chk: 0.15,
      chkStep: 0.05,
      band: 0.3,
      swap: 380,
      fade: 180
    };
    const STILL_T = 18; /* the calm last state (the drawing's own still moment): every pill in place, blank */
    let uid = 0;

    /* ---------- the scene of the card (704 x 236) ---------- */
    function scene(/** @type {Element} */ svg) {
      const id = "ww" + ++uid;
      svg.textContent = "";
      const defs = el("defs", {}, svg),
        g = el("linearGradient", { id: id + "s", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el("stop", { offset: "0", "stop-color": C.blue, "stop-opacity": 0 }, g);
      el("stop", { offset: ".5", "stop-color": C.blue, "stop-opacity": 0.13 }, g);
      el("stop", { offset: "1", "stop-color": C.blue, "stop-opacity": 0 }, g);
      const clip = el("clipPath", { id: id + "c" }, defs);
      el("rect", { x: 8, y: 8, width: 168, height: 220, rx: 14 }, clip);
      /* the job text */
      el("rect", { x: 8, y: 8, width: 168, height: 220, rx: 14, fill: "#fff", stroke: C.line }, svg);
      [112, 128, 96, 134, 120, 84, 130, 108, 124, 70].forEach((w, i) =>
        el("rect", { x: 28, y: 32 + i * 19, width: w, height: 7, rx: 3.5, fill: C.bar }, svg)
      );
      const scan = el(
        "rect",
        { x: 8, y: 0, width: 168, height: 34, fill: `url(#${id}s)`, "clip-path": `url(#${id}c)` },
        svg
      );
      /* the groups of the search */
      const G = [
        ["pin", "Place"],
        ["globe", "Languages"],
        ["tag", "Keywords"]
      ].map(([ic, lab], i) => {
        const y = 8 + i * 78;
        el("rect", { x: 300, y, width: 396, height: 64, rx: 14, fill: "#fff", stroke: C.line }, svg);
        el("rect", { x: 314, y: y + 16, width: 32, height: 32, rx: 9, fill: "#f5f6f8" }, svg);
        el(
          "path",
          {
            d: ICON[ic],
            fill: "none",
            stroke: C.sub,
            "stroke-width": 1.75,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            transform: `translate(322,${y + 24}) scale(.667)`
          },
          svg
        );
        const t = el("text", { x: 358, y: y + 26, class: "ww-lab" }, svg);
        t.textContent = lab;
        return { y };
      });
      /* eight blank pills: [row of the text, start x on the row, width on the row, group, width of the blank pill] (the drawing's WORDS, no word) */
      const WORDS = [
        [1, 30, 46, 0, 74],
        [3, 70, 40, 2, 82],
        [0, 52, 38, 1, 58],
        [5, 10, 44, 2, 62],
        [2, 40, 42, 0, 72],
        [6, 64, 36, 2, 54],
        [8, 22, 40, 1, 64],
        [4, 76, 34, 2, 46]
      ];
      const slotX = [358, 358, 358],
        slotN = [0, 0, 0];
      /** @type {Pill[]} */
      const P = WORDS.map(([r, sx, sw, gi, pw], i) => {
        const x1 = slotX[gi],
          y1 = G[gi].y + 34;
        slotX[gi] += pw + 8;
        const hl = el(
          "rect",
          { x: 28 + sx, y: 32 + r * 19, width: sw, height: 7, rx: 3.5, fill: C.blue, opacity: 0 },
          svg
        );
        const pill = el(
          "rect",
          { x: 0, y: 0, width: 10, height: 22, rx: 11, fill: C.soft, stroke: C.bl, opacity: 0 },
          svg
        );
        const tx = el("text", { x: x1 + pw / 2, y: y1 + 15, "text-anchor": "middle", class: "ww-pt", opacity: 0 }, svg);
        return {
          t0: 1.2 + i * 1.55,
          from: [28 + sx, 32 + r * 19 - 7.5],
          to: [x1, y1],
          sw,
          pw,
          hl,
          pill,
          tx,
          gi,
          k: slotN[gi]++,
          real: null
        };
      });
      const checks = G.map(g =>
        el(
          "path",
          {
            d: "M5 12l4 4 10-10",
            fill: "none",
            stroke: C.blue,
            "stroke-width": 2.2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            transform: `translate(668,${g.y + 22}) scale(.75)`,
            opacity: 0
          },
          svg
        )
      );
      /* the real words: each pill of a group takes the group's k-th word, laid out from x 358 with gaps of 8, never past the check (x 660) */
      const words = (/** @type {string[][]} */ ws) => {
        const x = [358, 358, 358];
        P.forEach(p => {
          const w = (ws[p.gi] || [])[p.k];
          p.real = null;
          p.tx.textContent = "";
          if (!w) return;
          let s = String(w);
          p.tx.textContent = s;
          let tw = 0;
          try {
            tw = p.tx.getComputedTextLength();
          } catch (e) {
            tw = 0;
          }
          if (!tw) tw = s.length * 6.6;
          while (s.length > 3 && x[p.gi] + tw + 22 > 660) {
            s = s.slice(0, -2) + "…";
            p.tx.textContent = s;
            try {
              tw = p.tx.getComputedTextLength() || s.length * 6.6;
            } catch (e) {
              tw = s.length * 6.6;
            }
          }
          const pw = Math.max(40, Math.round(tw + 22));
          if (x[p.gi] + pw > 660) {
            p.tx.textContent = "";
            return;
          }
          p.real = { x: x[p.gi], pw };
          p.tx.setAttribute("x", String(x[p.gi] + pw / 2));
          x[p.gi] += pw + 8;
        });
      };
      const draw = (/** @type {number} */ t, /** @type {number | null} */ ans) => {
        const h = ans == null ? -1 : t - ans; /* h: seconds since the answer */
        scan.setAttribute("y", String(((t % 2.6) / 2.6) * 230 - 20));
        scan.setAttribute("opacity", String(h >= 0 ? clamp(1 - h / HO.band, 0, 1) : 1));
        P.forEach((p, i) => {
          const a = t - p.t0,
            go = h >= 0 ? ease(clamp(h / HO.fly, 0, 1)) : 0,
            m = h >= 0 ? ease(clamp(h / (HO.fly * 0.8), 0, 1)) : 0;
          p.hl.setAttribute(
            "opacity",
            String(a < 0 ? 0 : a < 0.35 ? a / 0.35 : a < 1.4 ? 1 - ((a - 0.35) / 1.05) * 0.75 : 0.25)
          );
          if (a < 0.3 && h < 0) {
            p.pill.setAttribute("opacity", String(0));
            return;
          }
          const f = Math.max(ease(clamp((a - 0.3) / 1.0, 0, 1)), go),
            R = p.real,
            to = R ? [lerp(p.to[0], R.x, m), p.to[1]] : p.to,
            pw = R ? lerp(p.pw, R.pw, m) : p.pw;
          const c1 = [p.from[0] + 90, p.from[1] - 30],
            c2 = [to[0] - 120, to[1] + 10],
            [x, y] = bez(p.from, c1, c2, to, f),
            w = p.sw + (pw - p.sw) * f,
            hh = 7 + 15 * f;
          const pop = h < 0 && a > 1.3 && a < 1.6 ? 1 + Math.sin(((a - 1.3) / 0.3) * Math.PI) * 0.06 : 1,
            breathe = h < 0 && a > 1.7 ? 0.78 + 0.22 * Math.sin(t * 1.9 - i * 0.7) : 1;
          p.pill.setAttribute("x", String(x - (w * pop - w) / 2));
          p.pill.setAttribute("y", String(y + (22 - hh) / 2 - (hh * pop - hh) / 2));
          p.pill.setAttribute("width", String(w * pop));
          p.pill.setAttribute("height", String(hh * pop));
          p.pill.setAttribute("rx", String((hh * pop) / 2));
          const gone =
            h >= 0 && !R
              ? clamp(1 - h / HO.word, 0, 1)
              : 1; /* a pill with no real word leaves (a group with no value keeps no pill) */
          p.pill.setAttribute(
            "opacity",
            String(Math.max(clamp((a - 0.3) / 0.25, 0, 1), h >= 0 ? clamp(h / 0.15, 0, 1) : 0) * breathe * gone)
          );
          const ta = R && h >= 0 ? clamp((h - i * HO.step) / HO.word, 0, 1) : 0;
          p.tx.setAttribute("opacity", String(ta));
          p.pill.setAttribute("fill", String(C.soft));
          p.pill.style.fill = ta > 0 ? "color-mix(in srgb, var(--blue-soft) 50%, #fff)" : "";
        });
        checks.forEach((c, i) =>
          c.setAttribute("opacity", String(h < 0 ? 0 : clamp((h - HO.chk0 - i * HO.chkStep) / HO.chk, 0, 1)))
        );
      };
      return { draw, words };
    }
    /* ---------- the one-line scene of the search box (774 x 64) ---------- */
    function line(/** @type {Element} */ svg) {
      const id = "ww" + ++uid;
      svg.textContent = "";
      const defs = el("defs", {}, svg),
        g = el("linearGradient", { id: id + "s", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
      el("stop", { offset: "0", "stop-color": C.blue, "stop-opacity": 0 }, g);
      el("stop", { offset: ".5", "stop-color": C.blue, "stop-opacity": 0.16 }, g);
      el("stop", { offset: "1", "stop-color": C.blue, "stop-opacity": 0 }, g);
      const words = [
        [0, 0, 62],
        [70, 0, 44],
        [122, 0, 78],
        [208, 0, 36],
        [0, 1, 50],
        [58, 1, 88],
        [154, 1, 40],
        [202, 1, 56]
      ];
      words.forEach(([x, r, w]) =>
        el("rect", { x: 6 + x, y: 18 + r * 20, width: w, height: 8, rx: 4, fill: C.bar }, svg)
      );
      const scan = el("rect", { x: 0, y: 10, width: 60, height: 44, fill: `url(#${id}s)` }, svg);
      el(
        "path",
        {
          d: "M286 32 H330",
          stroke: C.line,
          "stroke-width": 1.5,
          "stroke-dasharray": "2 5",
          "stroke-linecap": "round",
          fill: "none"
        },
        svg
      );
      let x = 344;
      const P = [78, 60, 96, 70, 84].map((w, i) => {
        const src = words[[1, 3, 5, 2, 7][i]],
          r = el("rect", { x: 0, y: 0, width: 10, height: 26, rx: 13, fill: C.soft, stroke: C.bl, opacity: 0 }, svg),
          hl = el(
            "rect",
            { x: 6 + src[0], y: 18 + src[1] * 20, width: src[2], height: 8, rx: 4, fill: C.blue, opacity: 0 },
            svg
          );
        const o = {
          t0: 0.9 + i * 2.3,
          from: [6 + src[0], 18 + src[1] * 20 - 9],
          to: [x, 19],
          sw: src[2],
          pw: w,
          r,
          hl
        };
        x += w + 8;
        return o;
      });
      const draw = (/** @type {number} */ t, /** @type {number | null} */ ans) => {
        scan.setAttribute("x", String(((t % 2.2) / 2.2) * 320 - 40));
        P.forEach((p, i) => {
          const a = t - p.t0;
          p.hl.setAttribute("opacity", String(a < 0 ? 0 : a < 0.3 ? a / 0.3 : a < 1.3 ? 1 - (a - 0.3) * 0.75 : 0.25));
          if (a < 0.25) {
            p.r.setAttribute("opacity", String(0));
            return;
          }
          const f = ease(clamp((a - 0.25) / 0.9, 0, 1)),
            [px, py] = bez(p.from, [p.from[0] + 60, p.from[1] - 18], [p.to[0] - 60, p.to[1] + 6], p.to, f),
            w = p.sw + (p.pw - p.sw) * f,
            h = 8 + 18 * f;
          p.r.setAttribute("x", String(px));
          p.r.setAttribute("y", String(py + (26 - h) / 2));
          p.r.setAttribute("width", String(w));
          p.r.setAttribute("height", String(h));
          p.r.setAttribute("rx", String(h / 2));
          p.r.setAttribute(
            "opacity",
            String(
              clamp((a - 0.25) / 0.2, 0, 1) *
                (a > 1.5 && (ans == null || t < ans) ? 0.78 + 0.22 * Math.sin(t * 1.9 - i * 0.8) : 1)
            )
          );
        });
      };
      return { draw, words: () => {} };
    }

    /* ---------- the waits on the page ---------- */
    /** @type {Map<string, Wait>} */
    const live = new Map(); /* key -> { kind, t0 (ms), ans (s) | null, views: [{ el, s }], capT } */
    /** @type {number | null} */
    let test = null,
      raf = 0;
    const still = () =>
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const capOf = (/** @type {Wait} */ e, /** @type {number} */ t) =>
      e.ans != null ? "" : t > 30 ? "a little longer than usual" : "about 20 seconds";
    /* the moment drawn: the test's clock; with "reduce motion" the calm last state (and, once answered, the hand-over's end); else the real clock */
    function paint(/** @type {Wait} */ e) {
      const sec = test != null ? test : (performance.now() - e.t0) / 1000,
        calm = test == null && still();
      const t = calm ? STILL_T + (e.ans != null ? 1 : 0) : sec,
        ans = e.ans == null ? null : calm ? STILL_T : e.ans;
      e.views.forEach(v => {
        v.s.draw(t, ans);
        const s = v.el.querySelector("[data-ww-s]"),
          c = capOf(e, sec);
        if (s && s.textContent !== c) s.textContent = c;
        if (e.ans != null && e.kind === "card") {
          const b = v.el.querySelector("[data-ww-c]");
          if (b && b.textContent !== "Search written") {
            b.textContent = "Search written";
            v.el.classList.add("ww-done");
          }
        }
      });
    }
    function tick() {
      raf = 0;
      let more = false;
      live.forEach(e => {
        e.views = e.views.filter(v => v.el.isConnected);
        if (!e.views.length) return;
        paint(e);
        if (!e.over) more = true;
      });
      if (more && !document.hidden && !still() && test == null) raf = requestAnimationFrame(tick);
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) kick();
    });
    /* a host drawn by a screen is built at once (before the next paint), and a wait whose hosts all left the page is forgotten */
    function mount() {
      document.querySelectorAll("[data-ww]:not([data-ww-on])").forEach(h => {
        if (!(h instanceof HTMLElement)) return;
        const e = live.get(h.dataset.wwKey || "");
        if (!e) return;
        h.setAttribute("data-ww-on", "");
        const sv = h.querySelector("svg.ww-svg");
        if (!sv) return;
        const s = (e.kind === "card" ? scene : line)(sv);
        if (e.ws) s.words(e.ws);
        e.views.push({ el: h, s }); /* a redraw during the hand-over keeps the words */
        if (!e.capT) {
          const left = 30.05 - (performance.now() - e.t0) / 1000;
          if (left > 0) e.capT = setTimeout(() => paint(e), left * 1000);
        }
        paint(e);
      });
      live.forEach((e, k) => {
        if (e.views.length && !e.views.some(v => v.el.isConnected) && !e.swap) {
          clearTimeout(e.capT);
          live.delete(k);
        }
      });
      kick();
    }
    new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
    function host(
      /** @type {string} */ kind,
      /** @type {string} */ key,
      /** @type {string} */ cap,
      /** @type {string} */ label
    ) {
      if (!live.has(key)) live.set(key, { kind, t0: performance.now(), ans: null, views: [], capT: 0 });
      const vb = kind === "card" ? "0 0 704 236" : "0 0 774 64";
      return (
        `<div class="ww ww-${kind}" data-ww="${kind}" data-ww-key="${key}" role="status" aria-label="${String(label).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"><svg class="ww-svg" viewBox="${vb}" aria-hidden="true"></svg>` +
        `<div class="ww-cap">${SPARK}<b data-ww-c>${cap}</b><span class="ww-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="ww-sp"></span><small data-ww-s>about 20 seconds</small></div></div>`
      );
    }
    /**
     * @param {string} key
     * @param {Words | null | undefined} wd
     * @param {() => void} redraw
     * @param {string | null} [sel]
     * @returns {Promise<void>}
     */
    function handover(key, wd, redraw, sel) {
      const e = live.get(key),
        vs = e ? e.views.filter(v => v.el.isConnected) : [];
      if (!e || !vs.length) {
        if (e) live.delete(key);
        redraw();
        return Promise.resolve();
      }
      const ws = [wd && wd.place, wd && wd.lang, wd && wd.kw].map((xs, i) =>
        (Array.isArray(xs) ? xs : [])
          .map(x => String(x == null ? "" : x).trim())
          .filter(Boolean)
          .slice(0, [2, 2, 4][i])
      );
      e.views = vs;
      e.ws = ws;
      vs.forEach(v => v.s.words(ws));
      e.ans = test != null ? test : (performance.now() - e.t0) / 1000;
      e.swap = true;
      paint(e);
      kick();
      return new Promise(res =>
        setTimeout(
          () => {
            const v = e.views.find(x => x.el.isConnected),
              card = v && sel ? v.el.closest(sel) : null,
              h0 = card ? card.getBoundingClientRect().height : 0,
              r = v ? v.el.getBoundingClientRect() : null;
            e.over = true;
            clearTimeout(e.capT);
            live.delete(key);
            redraw();
            const found = sel ? document.querySelector(sel) : null;
            const nc = found instanceof HTMLElement ? found : null;
            if (!v || !r || !nc || still()) return res();
            const ghost = v.el;
            ghost.removeAttribute("data-ww-on");
            ghost.removeAttribute("data-ww");
            ghost.setAttribute("aria-hidden", "true");
            ghost.removeAttribute("role");
            ghost.classList.add("ww-ghost");
            Object.assign(ghost.style, {
              left: r.left + "px",
              top: r.top + "px",
              width: r.width + "px",
              height: r.height + "px"
            });
            document.body.appendChild(ghost);
            const o = { duration: HO.fade, easing: "cubic-bezier(.2,.7,.2,1)" };
            /* the new card starts at the scene's height (no jump), then grows or shrinks to its own once its rows are drawn (two frames) */
            /* (min and max height, no shrink: the card is a flex item of the step; measured with its own overflow) */
            const lock = (/** @type {number | null} */ h) => {
              nc.style.minHeight = nc.style.maxHeight = h == null ? "" : h + "px";
              nc.style.overflow = h == null ? "" : "hidden";
              nc.style.flexShrink = h == null ? "" : "0";
            };
            lock(h0);
            ghost.animate([{ opacity: 1 }, { opacity: 0 }], { ...o, fill: "forwards" });
            [...nc.children]
              .filter(c => !c.classList.contains("mh"))
              .forEach(c => c.animate && c.animate([{ opacity: 0 }, { opacity: 1 }], o));
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                lock(null);
                const h1 = nc.getBoundingClientRect().height;
                lock(h0);
                const an = nc.animate
                  ? nc.animate(
                      [
                        { minHeight: h0 + "px", maxHeight: h0 + "px" },
                        { minHeight: h1 + "px", maxHeight: h1 + "px" }
                      ],
                      { duration: Math.max(60, HO.fade - 30), easing: "ease-in-out" }
                    )
                  : null;
                const end = () => lock(null);
                if (an) an.onfinish = end;
                else end();
              })
            );
            setTimeout(() => {
              ghost.remove();
              res();
            }, HO.fade + 20);
          },
          still() ? 0 : HO.swap
        )
      );
    }
    function stop(/** @type {string} */ key) {
      const e = live.get(key);
      if (!e) return;
      e.over = true;
      clearTimeout(e.capT);
      live.delete(key);
    }
    function at(/** @type {number | null} */ sec) {
      test = sec == null ? null : +sec;
      live.forEach(e => {
        e.views = e.views.filter(v => v.el.isConnected);
        if (e.views.length) paint(e);
      });
      if (test == null) kick();
    }
    O01WW = {
      card: (/** @type {string} */ key) =>
        host(
          "card",
          key,
          "Writing your search",
          `${APPBRAND.name} reads the text and gathers its words into the groups of the search`
        ),
      line: (/** @type {string} */ key) =>
        host("line", key, "Reading your sentence", `${APPBRAND.name} reads your sentence`),
      handover,
      stop,
      at,
      HO
    };
  })();
}
