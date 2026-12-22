// Individual calibration records never enter the pair engine. A reason identifies
// what mattered, not whether the person passed that particular requirement.
/** @import { CalibCriterion, CalibMust, CalibWeights } from "./calib-engine.js" */
/** @import { CalibProfilePerson, CalibProfileView, CalibProfileOptions } from "./calib-profile.js" */
/** @import { DockPerson, DockView } from "./calib-dock.js" */
/** @typedef {{ id: string, label: string, verdict: string, reasons: string[], note: string }} CalibReviewRecord  one person's decision */
/** @typedef {{ criteria: CalibCriterion[], musts: CalibMust[], people: DockPerson[], reviews?: CalibReviewRecord[], applied?: number,
 *   onReview(records: CalibReviewRecord[], weights: CalibWeights | null): void, onLater?: () => void, onView?: (v: DockView) => void,
 *   compare(): void,
 *   renderProfile(el: HTMLElement, p: CalibProfilePerson, o: CalibProfileOptions): CalibProfileView | undefined }} CalibReviewConfig */

/* DOM type checks that do not need the page's globals (a test runs this file in another window) */
/** @param {unknown} x @returns {x is Element} */
const isEl = x => typeof x === "object" && x !== null && "closest" in x;
/** @param {unknown} x @returns {x is HTMLElement} */
const isHtml = x => typeof x === "object" && x !== null && "dataset" in x;
/** @param {unknown} x @returns {x is HTMLButtonElement} */
const isBtn = x => isHtml(x) && x.tagName === "BUTTON";

/** @type {{ [verdict: string]: string }} */
const labels = { yes: "Yes", no: "No", unsure: "Unsure" };
const key = (/** @type {DockPerson} */ p) => String(p.reviewId ?? p.id);

/**
 * @param {CalibCriterion[]} criteria
 * @param {Pick<CalibReviewRecord, "verdict" | "reasons">[]} reviews
 * @returns {{ name: string, count: number, weights: CalibWeights } | null}
 */
export function propose(criteria, reviews) {
  // Suggest one small change only for a repeated, unambiguous priority.
  const tally = criteria.map(c => reviews.filter(r => r.verdict !== "unsure" && r.reasons.includes(c.name)).length);
  const most = Math.max(0, ...tally);
  if (most < 2 || tally.filter(n => n === most).length !== 1) return null;
  const i = tally.indexOf(most);
  const total = criteria.reduce((sum, c) => sum + c.w0, 0);
  const rest = total - criteria[i].w0;
  if (total !== 100 || rest < 5 || !criteria[i].w0) return null;
  let sum = 0,
    assigned = 0;
  const weights = Object.fromEntries(
    criteria.map((c, j) => {
      if (j === i) return [c.id, c.w0 + 5];
      sum += c.w0;
      const next = Math.round((sum * (rest - 5)) / rest);
      const value = next - assigned;
      assigned = next;
      return [c.id, value];
    })
  );
  return { name: criteria[i].name, count: most, weights };
}

/**
 * @param {CalibReviewConfig} cfg
 * @param {(t: unknown) => string} esc
 */
export function createReview(cfg, esc) {
  const { criteria, musts, people } = cfg;
  const options = [...musts, ...criteria];
  const byId = new Map(people.map(p => [key(p), p]));
  const records = (cfg.reviews || []).slice();
  const queue = [...byId.values()].filter(p => !records.some(r => r.id === key(p)));
  const weights = Object.fromEntries(criteria.map(c => [c.id, c.w0]));
  const unread = criteria.filter(c => people.every(p => !(p.scores[c.id] > 0))).map(c => c.id);
  /** @type {HTMLElement} */
  let root;
  let /** @type {CalibProfileView | undefined} */ profile,
    blind = true,
    summary = !queue.length;
  let applied = cfg.applied || 0;
  let verdict = "",
    /** @type {Set<string>} */ selected = new Set(),
    note = "";
  const pending = () => !!(verdict || selected.size || note.trim());
  const save = (approved = false) => cfg.onReview(records.slice(), approved ? weights : null);
  function draw() {
    profile?.destroy();
    const p = queue[0];
    const visible = records.filter(r => byId.has(r.id));
    const fresh = records.slice(applied).filter(r => byId.has(r.id));
    const suggestion = propose(
      criteria.map(c => ({ ...c, w0: weights[c.id] })),
      fresh
    );
    const canCompare = criteria.length > 1 && byId.size > 1 && applied === (cfg.applied || 0);
    const button = (/** @type {string} */ action, /** @type {string} */ text, extra = "") =>
      `<button type="button" class="cd-tb" data-review="${action}" ${extra}>${text}</button>`;
    const bar = `<div class="cd-bar">
      <strong class="crv-count" aria-live="polite" data-review-count>${visible.length} of ${byId.size} reviewed</strong>
      <span class="sp"></span>
      ${!summary ? button("names", blind ? "Show names" : "Hide names") : ""}
      ${canCompare ? button("compare", "Compare two") : ""}
      ${fresh.length ? button("undo", "Undo") : ""}
      ${cfg.onLater && !records.length ? button("later", "Calibrate later", "data-cal-later") : ""}
    </div>`;
    const summaryHtml = () => `<section class="crv-panel">
      <h2>Review decisions</h2>
      <p>${Object.entries(labels)
        .map(([k, v]) => `${v} ${visible.filter(r => r.verdict === k).length}`)
        .join(" · ")}</p>
      ${
        suggestion
          ? `<h3>Suggested weights</h3><p>You cited ${esc(suggestion.name)} in ${suggestion.count} decisions. Give it five more percentage points?</p>
      ${criteria.map(c => `<div class="crv-line"><span>${esc(c.name)}</span><strong>${weights[c.id]}% → ${suggestion.weights[c.id]}%</strong></div>`).join("")}
      <button type="button" class="btn pri" data-review="apply">Use these weights</button>`
          : `<p>${applied && !fresh.length ? "Weights applied." : "Weights unchanged. Repeated reasons can suggest a change to a scored criterion."}</p>`
      }
      ${p ? button("resume", "Continue reviewing") : ""}
      ${visible
        .map(
          r => `<div class="crv-record"><strong>${esc(r.label)} · ${labels[r.verdict]}</strong>
        <div>${esc([...r.reasons, r.note].filter(Boolean).join(" · "))}</div></div>`
        )
        .join("")}
      </section>`;
    const reviewHtml = () => `<div class="crv-grid">
        <div data-cd-col="single" data-cal-card="single"></div>
        <section class="crv-panel">
          <h2>Would you shortlist this person?</h2>
          <p>For calibration only. This won’t change their stage or contact them.</p>
          <div class="crv-options">${Object.entries(labels)
            .map(([k, v]) => button(k, v, `aria-pressed="${verdict === k}"`))
            .join("")}</div>
          <h3>What mattered?</h3>
          <div class="crv-options">${options.map((c, i) => button("reason", esc(c.name), `data-reason="${i}" aria-pressed="${selected.has(c.name)}"`)).join("")}</div>
          <div role="alert" data-review-warning hidden>Save or clear your decision before moving on.</div>
          <textarea aria-label="Other reason" maxlength="500" placeholder="Other reason (optional)">${esc(note)}</textarea>
          <div class="crv-options">
          ${visible.length ? button("summary", "Review decisions") : ""}
          ${button("clear", "Clear")}
          <button type="button" class="btn pri" data-review="save" ${verdict ? "" : "disabled"}>${queue.length > 1 ? "Save and next" : "Save and review"}</button>
          </div>
        </section>
      </div>`;
    root.innerHTML = `<div class="cd crv" data-cd>${bar}<div class="cd-stage">${summary ? summaryHtml() : reviewHtml()}</div></div>`;
    if (!summary) {
      const col = root.querySelector("[data-cd-col]");
      if (isHtml(col))
        profile = cfg.renderProfile(col, p, {
          blind,
          label: `Candidate ${visible.length + 1}`,
          criteria,
          musts,
          weights,
          unread,
          single: true
        });
      const area = root.querySelector("textarea");
      if (area)
        area.oninput = () => {
          note = area.value;
        };
    }
    cfg.onView?.({ step: summary ? "end" : "review", used: applied || summary });
    const crv = root.querySelector(".crv");
    if (!isHtml(crv)) return;
    crv.onclick = e => {
      const b = isEl(e.target) ? e.target.closest("button[data-review]") : null;
      if (!isBtn(b) || b.disabled) return;
      const action = b.dataset.review;
      if (action === undefined) return;
      if (pending() && ["undo", "compare", "later", "summary"].includes(action)) {
        const warn = root.querySelector("[data-review-warning]");
        if (isHtml(warn)) warn.hidden = false;
        return;
      }
      if (Object.hasOwn(labels, action)) {
        verdict = action;
        for (const el of b.parentElement ? b.parentElement.children : [])
          el.setAttribute("aria-pressed", String(el === b));
        const saveBtn = root.querySelector('[data-review="save"]');
        if (isBtn(saveBtn)) saveBtn.disabled = false;
        return;
      }
      if (action === "reason") {
        const name = options[Number(b.dataset.reason)].name;
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        b.setAttribute("aria-pressed", String(selected.has(name)));
        return;
      }
      if (action === "later") return cfg.onLater?.();
      if (action === "compare") return cfg.compare();
      if (action === "names") blind = !blind;
      if (action === "clear") {
        verdict = note = "";
        selected.clear();
      }
      if (action === "summary") summary = true;
      if (action === "resume") summary = false;
      if (action === "save" && verdict) {
        records.push({
          id: key(p),
          label: `Candidate ${visible.length + 1}`,
          verdict,
          reasons: [...selected],
          note: note.trim()
        });
        queue.shift();
        verdict = note = "";
        selected.clear();
        summary = !queue.length;
        save();
      }
      if (action === "undo") {
        const last = fresh.at(-1),
          back = last && byId.get(last.id);
        if (!last || !back) return;
        records.splice(records.indexOf(last), 1);
        queue.unshift(back);
        verdict = last.verdict;
        selected = new Set(last.reasons);
        note = last.note;
        summary = false;
        save();
      }
      if (action === "apply" && suggestion) {
        Object.assign(weights, suggestion.weights);
        applied = records.length;
        save(true);
      }
      draw();
      const target = root.querySelector("[data-pk-name], .crv-panel h2");
      if (action === "save" || action === "undo" || action === "resume") root.scrollIntoView({ block: "start" });
      if (isHtml(target)) {
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    };
  }
  return {
    pending,
    mount(/** @type {HTMLElement} */ el) {
      root = el;
      draw();
    },
    destroy() {
      profile?.destroy();
    }
  };
}
