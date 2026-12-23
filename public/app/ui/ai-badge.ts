/* The badge of an AI answer. An answer with sample: true (the canned runner's answer for an input that is not one
   of the step's cases, docs/ai-steps.md) is never shown as the model's own: the screen puts the sample-answer line
   beside it. SAMPLE_LINE is the one copy of that text in the app (docs/CONTRACT.md "Sample-answer line").

   AiBadge
     SAMPLE_LINE           the text of the line
     badge(answer)         the HTML of the badge for an answer { sample }: the sample-answer line, or "" for a model's answer
     place(el, answer)     puts the badge right after the element that shows the answer (once) */
export type Answer = { sample?: boolean } | null | undefined;
export let AiBadge: {
  SAMPLE_LINE: string;
  badge(answer: Answer): string;
  place(el: Element | null | undefined, answer: Answer): void;
};
const ENT: { [c: string]: string } = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const SAMPLE_LINE = "Sample answer: no AI is connected.";
    const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, c => ENT[c]);
    const badge = (answer: Answer) =>
      answer && answer.sample === true ? `<p class="ai-sample" data-ai-sample>${esc(SAMPLE_LINE)}</p>` : "";
    function place(el: Element | null | undefined, answer: Answer) {
      if (!el || !el.insertAdjacentHTML) return;
      const next = el.nextElementSibling;
      if (next && next.hasAttribute && next.hasAttribute("data-ai-sample")) next.remove();
      const html = badge(answer);
      if (html) el.insertAdjacentHTML("afterend", html);
    }
    AiBadge = { SAMPLE_LINE, badge, place };
  })();
}
