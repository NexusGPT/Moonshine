/* The badge of an AI answer. An answer with sample: true (the canned runner's answer for an input that is not one
   of the step's cases, docs/ai-steps.md) is never shown as the model's own: the screen puts the sample-answer line
   beside it. SAMPLE_LINE is the one copy of that text in the app (docs/CONTRACT.md "Sample-answer line").

   window.AiBadge
     SAMPLE_LINE           the text of the line
     badge(answer)         the HTML of the badge for an answer { sample }: the sample-answer line, or "" for a model's answer
     place(el, answer)     puts the badge right after the element that shows the answer (once) */
(function (root) {
  "use strict";
  const SAMPLE_LINE = "Sample answer: no AI model is set for this step. Set one in moonshine.settings.yaml to get a real answer.";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const badge = (answer) => (answer && answer.sample === true ? `<p class="ai-sample" data-ai-sample>${esc(SAMPLE_LINE)}</p>` : "");
  function place(el, answer) {
    if (!el || !el.insertAdjacentHTML) return;
    const next = el.nextElementSibling;
    if (next && next.hasAttribute && next.hasAttribute("data-ai-sample")) next.remove();
    const html = badge(answer);
    if (html) el.insertAdjacentHTML("afterend", html);
  }
  root.AiBadge = { SAMPLE_LINE, badge, place };
})(typeof window !== "undefined" ? window : globalThis);
