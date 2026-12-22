/** What this file did when the page loaded: main.js calls it once, in the page's order. */
/** @import { App, NewNeedCriterion, NewNeedFollowUp, NewNeedState, NewNeedSuggestion } from "../../../src/screen-types.ts" */
export function start() {
  (() => {
    const options = [
      ["must", "Must-have"],
      ["important", "Important"],
      ["nice", "Nice-to-have"],
      ["callMust", "Must-have · ask on call"],
      ["call", "Ask on call"]
    ];
    const key = (/** @type {string} */ text) => text.trim().toLowerCase();
    const tier = (/** @type {NewNeedCriterion | NewNeedSuggestion} */ c) => (c.must ? "must" : c.priority || "scored");

    // When there is no live reader, offer short excerpts verbatim. Nothing
    // enters the assessment until the recruiter chooses how to use it.
    function excerpts(/** @type {string} */ text) {
      return [
        ...new Set(
          text
            .split(/(?:[.!?;]+\s+|\n+|,\s+)/)
            .map(line => line.replace(/^[•*\s-]+|[.!?\s]+$/g, ""))
            .filter(
              line =>
                line.length >= 3 &&
                line.length <= 120 &&
                !/\b(no .+ required|not required|not necessary|no need for)\b/i.test(line) &&
                /\b(must|required|preferred|experience|years?|notice|available|availability|fluent|french|english|dutch|remote|hybrid|on.site|essential|mandatory|minimum|plus|ideally)\b/i.test(
                  line
                )
            )
        )
      ].slice(0, 6);
    }

    function rows(/** @type {NewNeedState} */ s) {
      /** @type {(NewNeedCriterion | NewNeedSuggestion)[]} */
      const list = [...s.ac, ...s.calls];
      const names = new Set(list.map(c => key(c.name)));
      if ((s.aiSample && s.ai === "ok") || s.ai === "fail") {
        for (const name of excerpts(s.jd)) {
          if (!names.has(key(name))) {
            list.push({ name, suggestion: true });
            names.add(key(name));
          }
        }
      }
      return list;
    }

    /**
     * @param {NewNeedState} s
     * @param {NewNeedCriterion | NewNeedSuggestion | undefined} row
     * @param {string} choice
     * @param {() => void} normalize
     */
    function decide(s, row, choice, normalize) {
      if (!row?.name.trim() || ![...options.map(([v]) => v), "remove"].includes(choice)) return;
      const c = row.suggestion ? { name: row.name.trim(), def: row.name.trim(), isNew: true, id: "" } : row;
      if (!c.id) {
        let i = 1;
        while ([...s.ac, ...s.calls].some(item => item.id === `q${i}`)) i++;
        c.id = `q${i}`;
      }
      const wasScored = s.ac.includes(c) && !c.must;
      s.calls = s.calls.filter(item => item !== c);
      if (choice === "call" || choice === "callMust" || choice === "remove") {
        s.ac = s.ac.filter(item => item !== c);
        if (choice !== "remove") {
          c.callMust = choice === "callMust";
          s.calls.push(c);
        }
      } else {
        delete c.callMust;
        if (!s.ac.includes(c)) s.ac.push(c);
        c.must = choice === "must";
        c.type = c.must ? "Must-have" : "Scored";
        c.ic = c.must ? "shield-check" : "gauge";
        c.priority = choice;
        // A confirmed draft is a recruiter's choice on subsequent readings.
        c.isNew = true;
      }
      const scored = choice === "important" || choice === "nice";
      if (scored) {
        const peers = s.ac.filter(x => !x.must && x !== c);
        const total = peers.reduce((sum, x) => sum + (s.w[x.id] || 0), 0);
        const units = peers.reduce((sum, x) => sum + (tier(x) === "important" ? 2 : 1), 0);
        s.w[c.id] = (total && units ? total / units : 1) * (choice === "important" ? 2 : 1);
      } else delete s.w[c.id];
      if (wasScored || scored) normalize();
      s.undo = null;
      // Weight edits invalidate pair fitting, but individual reviews belong to the need.
      const old = s.pick;
      s.pick = old?.reviews?.length ? { list: [], reviews: old.reviews, applied: old.applied || 0 } : null;
      s.dtouch = true;
      s.wby = "hand";
    }

    function question(/** @type {NewNeedCriterion | NewNeedSuggestion} */ c, /** @type {NewNeedState} */ s) {
      if (s.calls.some(x => x === c)) return "For the first call · kept out of scoring";
      if (c.priority) return c.must ? "Only a clear mismatch rules someone out" : `Scored · ${s.w[c.id]}%`;
      if (/\b(notice|available|availability|start date)\b/i.test(c.name))
        return "Can you confirm this on the first call?";
      if (/\byears?\b/i.test(c.name)) return "Would you consider someone outside this range?";
      if (/\b(french|dutch|english|languages?)\b/i.test(c.name)) return "Does the profile need to show this language?";
      if (/\b(hybrid|remote|on.site)\b/i.test(c.name)) return "Is the working arrangement flexible?";
      if (c.origin === "assumed") return "Suggested by the reader · does the hiring team require this?";
      return c.suggestion ? "From the description · how important is this?" : "";
    }

    function questions(/** @type {NewNeedFollowUp[]} */ previous, /** @type {unknown} */ incoming) {
      const valid = Array.isArray(incoming) ? incoming.filter(q => typeof q === "string" && q.trim()) : [];
      return [...new Set(valid)].slice(0, 5).map(text => ({
        text,
        answer: previous.find(item => item.text === text)?.answer || ""
      }));
    }

    function card(/** @type {App} */ K, /** @type {NewNeedState} */ s) {
      if (s.ai === "busy" || (!s.jd.trim() && !s.ac.length && !s.calls.length)) return "";
      const list = rows(s);
      const select = (
        /** @type {number | string} */ i,
        /** @type {string} */ label,
        /** @type {string} */ value
      ) => `<select class="btn sm" data-clarify="${i}" aria-label="How to assess ${K.esc(label)}">
      ${!value || value === "scored" ? `<option value="" disabled selected>${value ? "Scored" : "Choose…"}</option>` : ""}
      ${options.map(([v, text]) => `<option value="${v}" ${value === v ? "selected" : ""}>${text}</option>`).join("")}
      ${value === "call" || value === "callMust" ? '<option value="remove">Remove</option>' : ""}
    </select>`;
      return `<section class="card o01nn-c o01nn-clarify">
      <div class="mh"><h2>What matters for this hire?</h2><span class="cntb">${list.length}</span></div>
      ${
        s.followUps?.length
          ? `<div class="o01nn-al"><b>Confirm with the hiring team</b>
        ${s.followUps
          .map(
            (q, i) => `<label class="o01nn-ask">${K.esc(q.text)}
          <span class="o01in"><input data-brief-answer="${i}" maxlength="500" placeholder="Optional answer for the brief" value="${K.esc(q.answer)}"></span></label>`
          )
          .join("")}
        <small class="muted">Answers stay in the brief. Use the controls below to change scoring.</small></div>`
          : ""
      }
      <div class="o01nn-al">
      ${list
        .map(
          (c, i) => `<label class="o01nn-src">
        <span class="tile sm t-soft">${K.ic(s.calls.some(x => x === c) ? "phone" : c.suggestion ? "file-text" : c.must ? "shield-check" : "gauge")}</span>
        <span class="t"><b>${K.esc(c.name)}</b><small>${K.esc(question(c, s))}</small></span>
        ${select(i, c.name, s.calls.some(x => x === c) ? (c.callMust ? "callMust" : "call") : c.suggestion ? "" : tier(c))}</label>`
        )
        .join("")}
      <div class="o01nn-src"><label class="o01in">${K.ic("plus")}<input data-clarify-name aria-label="Add a requirement or question" maxlength="120" placeholder="Add a requirement or question" value="${K.esc(s.extra || "")}"></label>${select("new", "new requirement", "")}</div>
      </div>
      <div class="o01nn-hint">${K.ic("info")}<span>Important starts at twice the weight of nice-to-have. Call questions stay in the brief, outside scoring. Review search filters separately below.</span></div>
    </section>`;
    }

    function mount(
      /** @type {HTMLElement} */ root,
      /** @type {NewNeedState} */ s,
      /** @type {App} */ K,
      /** @type {() => void} */ normalize,
      /** @type {(K: App) => void} */ redraw,
      /** @type {() => void} */ persist
    ) {
      const input = root.querySelector("[data-clarify-name]");
      if (!(input instanceof HTMLInputElement)) return;
      for (const field of root.querySelectorAll("[data-brief-answer]"))
        if (field instanceof HTMLInputElement)
          field.addEventListener("input", () => {
            s.followUps[Number(field.dataset.briefAnswer)].answer = field.value;
            persist();
          });
      input.addEventListener("input", () => {
        s.extra = input.value;
        persist();
      });
      for (const el of root.querySelectorAll("[data-clarify]"))
        if (el instanceof HTMLSelectElement)
          el.addEventListener("change", () => {
            const pos = el.dataset.clarify;
            const list = rows(s);
            let row = list[Number(pos)];
            if (pos === "new") {
              const name = input.value.trim();
              if (!name || list.some(c => key(c.name) === key(name))) {
                el.selectedIndex = 0;
                input.focus();
                return K.toast(
                  name ? "Choose a priority on the existing line" : "Enter a requirement or question first"
                );
              }
              row = { name, suggestion: true };
              s.extra = "";
            }
            decide(s, row, el.value, normalize);
            persist();
            redraw(K);
            const next = rows(s).findIndex(c => c.name === row.name);
            const target = document.querySelector(`#view [data-clarify="${next < 0 ? "new" : next}"]`);
            if (target instanceof HTMLSelectElement) target.focus({ preventScroll: true });
          });
    }
    Object.assign(window, { NeedClarification: { card, mount, rows, decide, questions } });
  })();
}
