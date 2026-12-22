/* The line of a sample AI answer. With no AI connected an AI step answers from its own test cases (the canned runner); its
   answer carries sample: true (server/ai/step.mjs runStep, the routes under server/app/routes/v3/ai*.mjs). Wherever a page
   shows such an answer, this line stands beside it, with a way to Connections; never beside a model's answer (sample false).
   The words are the app's one copy of the sample-answer line, AiBadge.SAMPLE_LINE (public/app/ui/ai-badge.js).

   AiSampleLine
     html(answer)        the HTML of the line for an answer { sample } (or true), "" for a model's answer
     place(el, answer)   puts the line right after the element that shows the answer, once; removes it for a model's answer
   The look: the kit's quiet text, one line, no coloured edge (the style below, added once).
   This file holds no test data: no person, no company, nothing invented or real; "sample" in its name is the sample answer. */
import { AiBadge } from "./ai-badge.js";

/** @typedef {{ sample?: boolean } | boolean | null | undefined} Answer */
/** @type {{ html(answer: Answer): string, place(el: Element | null | undefined, answer: Answer): void }} */
export let AiSampleLine;
/** @type {{ [c: string]: string }} */
const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function (root) {
    "use strict";
    const doc = root.document;
    const esc = (/** @type {string} */ s) => String(s ?? "").replace(/[&<>"]/g, c => ENT[c]);
    const isSample = (/** @type {Answer} */ a) => a === true || !!(a && typeof a === "object" && a.sample === true);
    const words = () => (AiBadge && AiBadge.SAMPLE_LINE) || "";
    if (doc && !doc.getElementById("ai-sample-line-style")) {
      const st = doc.createElement("style");
      st.id = "ai-sample-line-style";
      st.textContent =
        ".ai-sample-line{display:flex;align-items:baseline;gap:8px;margin:6px 0 0;font-size:12px;line-height:1.45;color:var(--sub,#5b616b);font-weight:400}" +
        ".ai-sample-line a{color:var(--text,#17191c);font-weight:600;text-decoration:none;border-bottom:1px solid var(--line,#e6e8ec);white-space:nowrap;cursor:pointer}" +
        ".ai-sample-line a:hover{border-color:currentColor}.ai-sample-line a:focus-visible{outline:2px solid var(--ink,#141414);outline-offset:2px;border-radius:3px}";
      (doc.head || doc.documentElement).appendChild(st);
    }
    function html(/** @type {Answer} */ answer) {
      if (!isSample(answer) || !words()) return "";
      return `<p class="ai-sample-line" data-ai-sample role="note"><span>${esc(words())}</span><a href="?view=o01-connections" data-go="o01-connections">Open Connections</a></p>`;
    }
    /**
     * @param {Element | null | undefined} el
     * @param {Answer} answer
     */
    function place(el, answer) {
      if (!el || !el.insertAdjacentHTML) return;
      const next = el.nextElementSibling;
      if (next && next.hasAttribute && next.hasAttribute("data-ai-sample")) next.remove();
      const h = html(answer);
      if (h) el.insertAdjacentHTML("afterend", h);
    }
    AiSampleLine = { html, place };
  })(typeof window !== "undefined" ? window : globalThis);
}
