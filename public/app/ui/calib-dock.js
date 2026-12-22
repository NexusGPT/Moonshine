/* calib-dock: the calibration screen, ONE component for the New need wizard's Calibration step and a need's own "Calibrate".
   The design: board 38 (kit NOTES-A the profile, NOTES-B the thin bar) and banner-lab DOCK2.md (the dock).
   The thin bar (quality, round, "Names hidden", Undo), two compact blind profiles side by side (calib-profile.js), and the dock: one white card of
   640 px over the bottom of the two profiles, three states: choose, say why, what changed. Every number comes from the engine (calib-engine.js,
   a verbatim copy of board 36's engine.js): nextSet(2, { hold: true }), answer, undo, state. No AI, no network, no random but the engine's seed.
     O01CALDOCK.create(cfg) -> ctl   cfg: { people: [profile person, with scores and musts], criteria: [{ id, name, w0 }], musts: [{ id, name }],
                                            saved: [{ a, b, k: "A"|"B"|"same"|"cannot", reasons, other, noReason }], onSave(list, weights), onLater }
     ctl.mount(host)   draws into host (call again after the page redraws: the session and the state are kept)
     ctl.weights(), ctl.list(), ctl.state(), ctl.session (read only), ctl.destroy() */
import { APPBRAND } from "./words.js";
import { O01CALPROF } from "./calib-profile.js";
import { CalibEngine } from "./calib-engine.js";
/** @import { CalibAnswer, CalibCriterion, CalibHit, CalibMust, CalibProposal, CalibResult, CalibSession, CalibSummary, CalibWeights } from "./calib-engine.js" */
/** @import { CalibProfilePair, CalibProfilePerson } from "./calib-profile.js" */
/** @import { CalibReviewRecord, createReview } from "./calib-review.js" */

/** @typedef {CalibProfilePerson & { scores: CalibWeights }} DockPerson  a profile person with its readings */
/** @typedef {{ a: string, b: string, k: string, reasons?: string[], other?: string, noReason?: boolean }} DockEntry  one answered pair */
/** @typedef {{ step: string, used?: boolean | number, end?: boolean }} DockView */
/** @typedef {{ people: DockPerson[], criteria: CalibCriterion[], musts: CalibMust[], saved?: DockEntry[], onLater?: () => void,
 *   onView?: (v: DockView) => void,
 *   onSave?: (list: DockEntry[], weights: CalibWeights, applied?: { weights: CalibWeights, musts: CalibMust[], criteria: CalibCriterion[] }) => void }} DockConfig */
/** @typedef {DockConfig & { reviews?: CalibReviewRecord[], applied?: number,
 *   onReview: (records: CalibReviewRecord[], weights: CalibWeights | null) => void }} DockReviewConfig */
/** @typedef {{ ids: string[], differs: string[], no: number, left: number, plain?: boolean }} DockSet */
/** @typedef {{ st: string, picked: string | null, ticks: string[], noReason: boolean, other: string, editing: boolean, msg: string,
 *   result: CalibResult | null, before: CalibWeights | null, named: string[], skipChanged: boolean, blind: boolean, set: DockSet | null,
 *   end: boolean, endOpen: boolean, acc: { [proposalId: string]: boolean }, used: { accepted: string[], weights: CalibWeights } | null,
 *   show: string }} DockState */
/** @typedef {{ mount(el: HTMLElement): void, key(e: KeyboardEvent): boolean, session: CalibSession | null, weights(): CalibWeights,
 *   people(): DockPerson[], list(): DockEntry[], ready(): number,
 *   state(): { plain: boolean, step: string, ids: string[] | null, blind: boolean, result: CalibResult | null, before: CalibWeights | null, weights: CalibWeights, answers: number },
 *   openEnd(): void, saved(): { accepted: string[], weights: CalibWeights } | null,
 *   calib(): { picks: { a: string, b: string, k: string }[], w0: CalibWeights, at: string },
 *   resize(): void, remount(): void, tb(k: string | undefined): void, destroy(): void }} DockCtl */
/** @typedef {{ mount(el: HTMLElement): void, pending(): boolean | undefined, calib(): ReturnType<DockCtl["calib"]> | undefined, destroy(): void }} DockReview */
/** @typedef {{ review(cfg: DockReviewConfig): DockReview, create(cfg: DockConfig): DockCtl,
 *   mountNeed(el: HTMLElement, o: { people?: DockPerson[], criteria?: { id: string, name: string, w?: number | string }[], musts?: CalibMust[],
 *     saved?: DockEntry[], onSave?: (calib: ReturnType<DockCtl["calib"]>, weights: CalibWeights) => void }): DockCtl,
 *   MIN: number, version: string, active(): DockCtl | null }} DockApi */

export let /** @type {DockApi} */ O01CALDOCK, /** @type {number | undefined} */ O01CALDOCKKEYS;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    /* the product's name of the settings (ui/words.js); the product's own name where no page set one */
    const PN = () => (APPBRAND && APPBRAND.name) || "Moonshine";
    /** @type {{ [ch: string]: string }} */
    const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const esc = (/** @type {unknown} */ t) => String(t == null ? "" : t).replace(/[&<>"]/g, c => ENT[c]);
    const cap = (/** @type {string | undefined} */ t) =>
      String(t || "")
        .charAt(0)
        .toUpperCase() + String(t || "").slice(1);
    const kbd = (/** @type {string | number} */ k) => '<kbd class="cd-k">' + k + "</kbd>";
    const TICK =
      '<svg class="cd-tick" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.3l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const WARN =
      '<svg class="cd-warn" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.6l4.6 8.2H1.4z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 5v2.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="6" cy="8.4" r=".6" fill="currentColor"/></svg>';
    const UP =
      '<svg class="cd-mv" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 8.5v-7M2 4.3L5 1.5l3 2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const DOWN =
      '<svg class="cd-mv" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.5v7M2 5.7L5 8.5l3-2.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const UNDO =
      '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5L2.5 6.5l3 3M3 6.5h6.5a4 4 0 010 8H7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const LEARN =
      '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    const EMPTY_MSG = "Pick a reason, or No particular reason.";
    const MIN = 2;
    /** @type {DockCtl | null} */
    let ACTIVE = null;
    /* a phone (a window of 760 px or less): the two candidates one at a time with a switch "Candidate A | Candidate B" under the bar, a swipe
     sideways changes the candidate; the names switch, "Learned" and "Calibrate later" are copied into the top bar's actions (the shell shows them
     in its "more actions" sheet). Nothing of this is drawn on a wider window. */
    const MQ = window.matchMedia ? window.matchMedia("(max-width:760px)") : null;
    const phone = () => !!(MQ && MQ.matches);
    const EYE =
      '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
    const LATER =
      '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 4.8V8l2.2 1.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

    /** @type {DockApi["create"]} */
    function create(cfg) {
      const E = CalibEngine,
        crit = cfg.criteria || [],
        musts = cfg.musts || [];
      const ready = cfg.people.slice();
      const unread = crit.filter(c => ready.every(p => !(p.scores[c.id] > 0))).map(c => c.id);
      const by = new Map(ready.map(p => [p.id, p]));
      /** @type {DockState} */
      const S = {
        st: "choose",
        picked: null,
        ticks: [],
        noReason: false,
        other: "",
        editing: false,
        msg: "",
        result: null,
        before: null,
        named: [],
        skipChanged: false,
        blind: true,
        set: null,
        end: false,
        endOpen: false,
        acc: {},
        used: null,
        show: "a"
      };
      let /** @type {DockEntry[]} */ list = [],
        /** @type {CalibSession | null} */ session = null,
        /** @type {(HTMLElement & { __cd?: DockCtl | null }) | null} */ host = null,
        /** @type {CalibProfilePair | null} */ pr = null,
        /** @type {ReturnType<typeof setTimeout> | undefined} */ msgT,
        lastRoom = -1;
      /* the engine session, for the code that runs only once it exists */
      const live = () => {
        if (!session) throw new Error("No calibration session");
        return session;
      };
      /* a person of this calibration: every id the dock handles belongs to one */
      const person = (/** @type {string} */ id) => {
        const p = by.get(id);
        if (!p) throw new Error(`Unknown person ${id}`);
        return p;
      };
      /* the first HTML element of the host that matches */
      const q = (/** @type {string} */ sel) => {
        const e = host && host.querySelector(sel);
        return e instanceof HTMLElement ? e : null;
      };
      /* the bar's "Round N · M people left" belongs to the pair on screen. N: the number of that pair (each new pair adds one, whatever the answer);
       M: the people not yet shown when it appeared. Kept per answer in meta (beside list, so nothing saved changes shape), so an undone pair comes
       back with its own N and M. The bar does not read the engine's live "shown" set: it holds the pair on screen once it is drawn and drops it on undo. */
      /** @type {{ no: number, left: number }[]} */
      const meta = [];
      const toA = (/** @type {DockEntry} */ e) =>
        e.k === "cannot"
          ? { ids: [e.a, e.b], cannotTell: true }
          : e.k === "same"
            ? { ids: [e.a, e.b], equal: true, reasons: e.reasons || [], other: e.other || "", noReason: !!e.noReason }
            : {
                ids: [e.a, e.b],
                best: e.k === "A" ? e.a : e.b,
                reasons: e.reasons || [],
                other: e.other || "",
                noReason: !!e.noReason
              };
      if (ready.length >= MIN && E) {
        session = E.create({
          criteria: crit.map(c => ({ id: c.id, name: c.name, w0: c.w0 })),
          musts: musts.map(m => ({ id: m.id, name: m.name })),
          people: ready.map(p => ({ id: p.id, scores: { ...p.scores }, musts: { ...p.musts } })),
          options: { seed: 1 }
        });
        /* replay: an answer the engine refuses (calib-engine.js CalibError, e.g. the same pair twice) is skipped and counted in session.replayRefused;
         the calibration opens with the accepted answers and shows nothing about it */
        /** @type {{ a: string, b: string, code: string }[]} */
        const refused = [];
        (cfg.saved || []).forEach(e => {
          if (by.has(e.a) && by.has(e.b)) {
            try {
              live().answer(toA(e));
              list.push({ ...e });
            } catch (err) {
              refused.push({ a: e.a, b: e.b, code: (err instanceof E.CalibError && err.code) || "error" });
            }
          }
        });
        session.replayRefused = refused;
      }
      const differs = (/** @type {string[]} */ ids) =>
        crit
          .filter(c => {
            const v = ids.map(id => person(id).scores[c.id] || 0);
            return Math.max(...v) - Math.min(...v) >= 2;
          })
          .map(c => c.id);
      function draw() {
        if (!session || S.set) return;
        const no = list.length + 1,
          left0 = leftOf([]);
        const x = session.nextSet(2, { hold: true });
        if (x) {
          S.set = { ids: x.ids, differs: x.differs, no, left: left0 };
          return;
        }
        /* the engine offers no pair (no two people left trade one criterion against another, or they score under its floor): the two people
         not shown yet with the best current assessment are compared, as the screen of before did. The engine's answer and its weights are unchanged. */
        const shown = new Set(session.state().shown),
          w = W();
        const open = ready
          .filter(p => !shown.has(p.id))
          .sort((a, b) => E.score(b, w) - E.score(a, w) || (a.id > b.id ? 1 : a.id < b.id ? -1 : 0));
        let left = open.filter(p => musts.every(m => !p.musts || p.musts[m.id] !== false));
        if (left.length < 2) left = open;
        if (left.length < 2) {
          S.end = true;
          return;
        }
        S.set = {
          ids: [left[0].id, left[1].id],
          differs: differs([left[0].id, left[1].id]),
          plain: true,
          no,
          left: left0
        };
      }
      const leftOf = (/** @type {string[]} */ ids) => {
        const sh = new Set((session && session.state().shown) || []);
        return ready.filter(p => !sh.has(p.id) && !ids.includes(p.id)).length;
      }; /* the people not shown yet, read before the pair on screen is drawn (the first pair of 10 reads 10) */
      const leftN = () => {
        const sh = new Set((session && session.state().shown) || []);
        return ready.filter(p => !sh.has(p.id)).length;
      }; /* lead: the people of the need not shown yet, must-haves or not */
      function barNote() {
        if (!S.set || S.end) return "";
        const miss = S.set.ids.map(id => musts.some(m => person(id).musts?.[m.id] === false)),
          L = labels();
        const t =
          miss[0] && miss[1]
            ? "Neither meets every must-have"
            : miss[0]
              ? `${cap(L.a)} misses a must-have`
              : miss[1]
                ? `${cap(L.b)} misses a must-have`
                : "";
        const sh =
          miss[0] && miss[1]
            ? "Both miss a must-have"
            : miss[0]
              ? `${S.blind ? "A" : cap(L.a)} misses a must-have`
              : miss[1]
                ? `${S.blind ? "B" : cap(L.b)} misses a must-have`
                : "Differ little";
        const two = (/** @type {string} */ full, /** @type {string} */ attr) =>
          `<span class="cd-plain" title="${esc(full)}" data-cd-note><span class="cd-nf" ${attr}>${esc(full)}</span><span class="cd-ns">${esc(sh)}</span></span>`;
        if (t) return two(t, "data-cd-mustnote");
        return S.set.plain ? two("These two differ little on your criteria", "data-cd-plain") : "";
      }
      const W = () => (session ? session.state().weights : Object.fromEntries(crit.map(c => [c.id, c.w0])));
      /** @returns {{ a: string, b: string, [side: string]: string }} */
      const labels = () => {
        if (S.blind || !S.set) return { a: "Candidate A", b: "Candidate B" };
        const f = (/** @type {string} */ id) => String(person(id).name || "").split(/\s+/)[0] || "";
        return { a: f(S.set.ids[0]) || "Candidate A", b: f(S.set.ids[1]) || "Candidate B" };
      };
      const save = () => {
        if (cfg.onSave)
          cfg.onSave(
            list.map(e => ({ ...e })),
            W()
          );
      };

      /* ---- the thin bar ---- */
      function barHtml() {
        const st = live().state(),
          q = st.quality || { value: 0, word: "just started", gainOfLast: 0 },
          rN = S.set && S.set.no ? S.set.no : list.length + 1,
          rM = S.set && S.set.left != null ? S.set.left : leftN();
        const g =
          list.length && q.gainOfLast
            ? `<span class="cd-gain ${q.gainOfLast > 0 ? "up" : "dn"}" data-cd-gain="${q.gainOfLast}">${q.gainOfLast > 0 ? "+" : ""}${q.gainOfLast}</span>`
            : "";
        return `<div class="cd-bar" data-cd-bar data-cal-nav><b class="cd-ttl">Calibration</b>
        <span class="cd-q" title="How good the calibration is: it rises as your answers agree"><span class="cd-ql">Quality</span><span class="cd-track"><i style="width:${q.value}%"></i><u title="Good enough to search"></u></span><b class="num" data-cd-quality="${q.value}">${q.value}%</b><span class="cd-qw" data-cd-qword>${esc(q.word)}</span>${g}</span>
        <span class="cd-round" data-cd-round>Round ${rN} · ${rM} ${rM === 1 ? "person" : "people"} left</span>${barNote()}<span class="cd-sp"></span>
        <button type="button" class="cd-sw" role="switch" aria-checked="${S.blind}" data-cd-blind title="Key N"><i></i>${S.blind ? "Names hidden" : "Names shown"}</button>
        ${S.end ? "" : `<button type="button" class="cd-tb cd-ico cd-learn${S.endOpen ? " on" : ""}" data-cd-learned aria-pressed="${S.endOpen}" aria-label="What ${esc(PN())} learned" title="What ${esc(PN())} learned">${LEARN}<span class="cd-lbl">What ${esc(PN())} learned</span><span class="cd-lbs">Learned</span></button>`}
        <button type="button" class="cd-tb cd-ico" data-cd-undo ${list.length ? "" : "disabled"} title="Undo (key Z)" aria-label="Undo">${UNDO}<span class="cd-lbl">Undo</span></button>
        ${cfg.onLater ? `<button type="button" class="cd-tb cd-later" data-cal-later>Calibrate later</button>` : ""}</div>`;
      }
      /* ---- the dock (DOCK2.md) ---- */
      function chooseHtml(/** @type {{ a: string, b: string }} */ L) {
        return `<div class="cd-row"><button type="button" class="cd-call" data-cd-choose="a" title="Call ${esc(cap(L.a))} first">${kbd("A")}<span class="cd-cl">${esc(cap(L.a))}</span><span class="cd-ksp"></span></button>
        <div class="cd-mid"><div class="cd-ask">Who would you call first?</div><div class="cd-qs"><button type="button" class="cd-qb" data-cd-choose="equal">About equal${kbd("E")}</button><button type="button" class="cd-qb" data-cd-cannot>Cannot tell${kbd("S")}</button></div></div>
        <button type="button" class="cd-call" data-cd-choose="b" title="Call ${esc(cap(L.b))} first"><span class="cd-ksp"></span><span class="cd-cl">${esc(cap(L.b))}</span>${kbd("B")}</button></div>`;
      }
      function reasons() {
        if (S.picked === "equal") return [];
        const d = S.set?.differs || [];
        return crit
          .slice()
          .sort((x, y) => Number(d.indexOf(x.id) < 0) - Number(d.indexOf(y.id) < 0))
          .map(c => ({ id: c.id, label: c.name }));
      }
      function whyHtml(/** @type {{ a: string, b: string, [side: string]: string }} */ L) {
        const rs = reasons(),
          q = S.picked === "a" || S.picked === "b" ? "Why " + esc(cap(L[S.picked])) + "?" : "Why about equal?";
        const tiles = rs
          .map(
            (r, i) =>
              `<button type="button" class="cd-tile${S.ticks.includes(r.id) ? " on" : ""}" data-cd-reason="${esc(r.id)}" aria-pressed="${S.ticks.includes(r.id)}">${i < 9 ? kbd(i + 1) : '<span class="cd-k cd-knone"></span>'}<span class="cd-tl">${esc(cap(r.label))}</span>${TICK}</button>`
          )
          .join("");
        const kept = !S.editing && !!S.other.trim();
        const oth = `<label class="cd-tile cd-oth${S.editing ? " cd-wide" : ""}${!rs.length ? " cd-alone" : ""}${kept ? " on" : ""}"><span class="cd-k cd-plus" aria-hidden="true">+</span><input data-cd-other maxlength="80" placeholder="${S.editing ? "Type the reason" : "Another reason"}" aria-label="Another reason" value="${esc(S.other)}">${S.editing ? kbd("↵") : TICK}</label>`;
        return `<div class="cd-head"><b class="cd-qn">${q}</b><span class="cd-msg" role="alert" data-cd-msg>${S.msg ? WARN + esc(S.msg) : ""}</span><button type="button" class="cd-qb cd-back" data-cd-back>Back${kbd("Esc")}</button></div>
        <div class="cd-grid">${tiles}${oth}</div>
        <div class="cd-foot"><button type="button" class="cd-qb cd-none${S.noReason ? " on" : ""}" data-cd-noreason aria-pressed="${S.noReason}">${S.noReason ? TICK : ""}No particular reason${kbd("0")}</button><button type="button" class="cd-btn cd-pri cd-go" data-cd-confirm>Confirm${kbd("↵")}</button></div>`;
      }
      function changedHtml() {
        const r = S.result;
        if (!r) return "";
        const w = r.weights,
          /** @type {CalibWeights} */ b = S.before || {};
        const cells = crit
          .map(c => {
            const d = (w[c.id] || 0) - (b[c.id] || 0),
              nm = c.name,
              t = S.named.includes(c.id);
            const mv =
              d > 0
                ? `<span class="cd-up" data-cd-move="${d}">${UP}${d}</span>`
                : d < 0
                  ? `<span class="cd-down" data-cd-move="${d}">${DOWN}${-d}</span>`
                  : `<span class="cd-same" data-cd-move="0">same</span>`;
            return `<div class="cd-cell" data-cd-crit="${esc(c.id)}"><div class="cd-cn">${esc(nm)}${t ? TICK : ""}</div><div class="cd-cw"><b data-cd-weight="${w[c.id]}">${w[c.id]}%</b>${mv}</div></div>`;
          })
          .join("");
        const flags = (r.flags || []).slice(0, 2);
        const line = flags.length
          ? flags
              .map(f => `<div class="cd-flagl" data-cd-flag>${WARN}<span><b>Check:</b> ${esc(f.words)}</span></div>`)
              .join("")
          : ""; /* DOCK2.md: the dock prints no number that is not a weight, so the agreement count is not here */
        return `<div class="cd-cells" style="--n:${Math.max(1, crit.length)}">${cells}</div>
        <div class="cd-foot cd-dfoot"><div class="cd-say">${line}</div><button type="button" class="cd-skip" data-cd-skip role="checkbox" aria-checked="${S.skipChanged}"><i>${TICK}</i>Skip this step</button><button type="button" class="cd-btn cd-pri cd-go cd-next" data-cd-next>Next pair${kbd("↵")}</button></div>`;
      }
      function dockHtml() {
        const L = labels();
        return S.st === "choose" ? chooseHtml(L) : S.st === "why" ? whyHtml(L) : changedHtml();
      }

      /* ---- drawing ---- */
      function emptyHtml() {
        const n = ready.length;
        return `<div class="cd-empty" data-cd-empty><b>Calibration needs ${MIN} people.</b><span>${n === 0 ? "This need has none yet." : `This need has ${n}.`} Run a search for this need, or set the weights by hand.</span></div>`;
      }
      /* Every number and every sentence about
       the answers is the formula's own summary(); the card computes nothing. "Use these weights" saves exactly what apply(accepted ids) returns. */
      const agreeText = (/** @type {CalibHit | undefined} */ h) =>
        h && h.of >= 2
          ? `${PN()} agrees with ${h.agree} of your ${h.of} choices`
          : ""; /* the lab's agreeText (banner-lab/lab.js:163), fed by summary().hitRate */
      /** @type {{ [kind: string]: string }} */
      const DOES = {
        weight: "Accept: the search uses the learned weight. Refuse: it keeps the start weight.",
        must: "Accept: this must-have becomes a weighted criterion. Refuse: it stays a must-have.",
        reading: "Accept: the criterion is marked to check its wording. Refuse: it stays as it is.",
        unused: "Set to 0: it stays in the list and no longer counts. Keep: it stays with its weight.",
        new: "Accept: your reason becomes a new criterion. Refuse: it is not added."
      }; /* the kit's one line per kind (frame.js renderLearned) */
      const props = (/** @type {CalibSummary} */ sm) => sm.proposals.filter(p => p.kind !== "said-done");
      const chance = (/** @type {CalibSummary} */ sm) => (sm.checks || []).some(c => c.kind === "random");
      const isAcc = (/** @type {CalibProposal} */ p, /** @type {CalibSummary} */ sm) =>
        p.id in S.acc ? S.acc[p.id] : p.kind === "weight" && !chance(sm);
      /** @type {{ [kind: string]: string[] }} */
      const LBL = {
        unused: ["Set to 0", "Keep its weight"]
      }; /* "unused": the criterion is never deleted, it can only count for 0 */
      const ptext = (/** @type {CalibProposal} */ p) =>
        p.kind === "unused"
          ? `${crit.find(c => c.id === p.detail.criterion)?.name || p.detail.criterion} did not explain any of your choices.`
          : p.text;
      /** @typedef {{ detail: { times?: number, reason?: string, [key: string]: string | number | undefined } }} NoteProposal */
      /** @type {{ [kind: string]: ((p: NoteProposal) => string) | undefined }} */
      const NOTE = {
        must: p => `You chose against this must-have ${p.detail.times} times. Change it in Criteria.`,
        new: p => `You gave this reason ${p.detail.times} times: ${p.detail.reason}. Add it as a criterion in Criteria.`
      };
      const accIds = (/** @type {CalibSummary} */ sm) =>
        props(sm)
          .filter(p => !NOTE[p.kind] && isAcc(p, sm))
          .map(p => p.id);
      const canGoOn = () => !S.end; /* a pair can still be drawn: people are left */
      function endHtml() {
        const sm = live().summary(),
          n = list.filter(e => e.k !== "cannot").length,
          cr = criteria(),
          ps = props(sm);
        const checks = [...sm.proposals.filter(p => p.kind === "said-done"), ...(sm.checks || [])];
        const mv = (/** @type {CalibCriterion} */ c) =>
          sm.after[c.id] > sm.before[c.id]
            ? `<span class="cd-up ce-mv" data-ce-move="up">${UP}up</span>`
            : sm.after[c.id] < sm.before[c.id]
              ? `<span class="cd-down ce-mv" data-ce-move="down">${DOWN}down</span>`
              : `<span class="cd-same ce-mv" data-ce-move="same">same</span>`;
        const rows = cr
          .map(
            c =>
              `<div class="ce-row" data-ce-crit="${esc(c.id)}"><span class="ce-cn">${esc(c.name)}</span><span class="ce-w num"><span data-ce-before="${sm.before[c.id]}">${sm.before[c.id]}%</span><span class="ce-arr" aria-hidden="true">→</span><b data-ce-after="${sm.after[c.id]}">${sm.after[c.id]}%</b></span>${mv(c)}<span class="ce-sure" data-ce-sure>${esc(sm.sure[c.id])}</span></div>`
          )
          .join("");
        const pl = ps
          .map(p => {
            const on = isAcc(p, sm),
              lb = LBL[p.kind] || ["Accept", "Refuse"];
            if (NOTE[p.kind])
              return `<div class="ce-prop ce-note" data-ce-prop="${esc(p.id)}" data-ce-kind="${esc(p.kind)}"><div class="ce-pt"><div class="ce-ptx" data-ce-ptext>${esc(p.text)}</div><div class="ce-pd" data-ce-note>${esc(NOTE[p.kind]?.(p))}</div></div></div>`;
            return `<div class="ce-prop" data-ce-prop="${esc(p.id)}" data-ce-kind="${esc(p.kind)}"><div class="ce-pt"><div class="ce-ptx" data-ce-ptext>${esc(ptext(p))}</div><div class="ce-pd">${esc(DOES[p.kind] || "")}</div></div><span class="ce-seg" role="group" aria-label="${esc(lb.join(" or "))}"><button type="button" class="ce-sb${on ? " on" : ""}" data-ce-acc="${esc(p.id)}" aria-pressed="${on}">${esc(lb[0])}</button><button type="button" class="ce-sb${on ? "" : " on"}" data-ce-ref="${esc(p.id)}" aria-pressed="${!on}">${esc(lb[1])}</button></span></div>`;
          })
          .join("");
        const ck = checks
          .map(c => `<div class="ce-check" data-ce-check>${WARN}<span>${esc(c.text)}</span></div>`)
          .join("");
        const ag = agreeText(sm.hitRate);
        const head =
          leftN() === 1 && S.end
            ? "No new pair: one person is left, and a pair needs two."
            : `You have seen all ${ready.length} people of this need.`;
        /* the card's height is at most the stage's minus 32 px: its body scrolls, the foot stays; a soft shadow over the foot while content is under it */
        return `<div class="ce-wrap" data-cd-end><div class="ce-card" role="region" aria-label="What ${esc(PN())} learned"><div class="ce-body">
        <div class="ce-head"><b class="ce-h1" data-ce-head>${esc(head)}</b><span class="ce-h2" data-ce-taught>${n} answer${n === 1 ? "" : "s"} taught the weights.</span></div>
        <div class="ce-sec"><h3 class="ce-st">What ${esc(PN())} learned</h3><div class="ce-rows">${rows}</div></div>
        ${ps.length ? `<div class="ce-sec" data-ce-props><h3 class="ce-st">Proposals</h3>${chance(sm) ? `<div class="ce-kept" data-ce-kept>Start weights kept: your answers do not yet tell the weights.</div>` : ""}${pl}</div>` : ""}
        ${ck ? `<div class="ce-sec ce-checks" data-ce-checks>${ck}</div>` : ""}
        ${ag ? `<div class="ce-agree" data-ce-agree>${esc(ag)}</div>` : ""}</div>
        <div class="ce-foot"><span class="ce-said" data-ce-said>${S.used ? `${TICK}Saved with the need` : ""}</span>${canGoOn() ? `<button type="button" class="ce-qb" data-ce-goon>Go on calibrating</button>` : ""}<button type="button" class="cd-btn cd-pri ce-use" data-ce-use>${accIds(sm).length ? "Use these weights" : "Keep the start weights"}</button></div>
      </div></div>`;
      }
      const criteria = () => crit;
      function useWeights() {
        const sm = live().summary(),
          ids = accIds(sm),
          res = live().apply(ids);
        S.used = { accepted: ids.slice(), weights: { ...res.weights } };
        if (cfg.onSave)
          cfg.onSave(
            list.map(e => ({ ...e })),
            res.weights,
            res
          );
        if (host) mount(host);
      }
      function mount(/** @type {HTMLElement} */ el) {
        host = el;
        ACTIVE = ctl;
        if (!session) {
          el.innerHTML = `<div class="cd" data-cd>${emptyHtml()}</div>`;
          view();
          return;
        }
        draw();
        const two = phone() && !S.end && !S.endOpen;
        el.innerHTML = `<div class="cd" data-cd${two ? ` data-cd-show="${S.show}"` : ""}>${barHtml()}${two ? abHtml() : ""}<div class="cd-stage" data-cd-stage>${S.end || S.endOpen ? endHtml() : `<div class="cd-pair"><div data-cd-col="a" data-cal-card="A"></div><div data-cd-col="b" data-cal-card="B"></div></div><div class="cd-dock" data-cd-dock data-state="${S.st}"><div class="cd-card" role="group" aria-label="Decision"><div class="cd-in">${dockHtml()}</div></div></div>`}</div></div>`;
        size();
        shade();
        if (!S.end && !S.endOpen) {
          const [ca, cb] = el.querySelectorAll("[data-cd-col]"),
            pa = S.set && by.get(S.set.ids[0]),
            pb = S.set && by.get(S.set.ids[1]);
          if (ca instanceof HTMLElement && cb instanceof HTMLElement && pa && pb)
            pr = O01CALPROF.pair(ca, cb, pa, pb, {
              blind: S.blind,
              criteria: crit,
              musts,
              weights: W(),
              unread,
              labels: ["Candidate A", "Candidate B"]
            });
          focusSide();
          fit();
          room();
          mores();
          if (pr) pr.level();
        }
        wire();
        tip();
        view();
        tops();
      }
      /* the phone's switch of the two candidates; the labels are the dock's own (the first names when the names are shown) */
      function abHtml() {
        const L = labels();
        return `<div class="cd-ab" role="group" aria-label="Which candidate" data-cd-ab>${["a", "b"].map(k => `<button type="button" data-cd-show="${k}" aria-pressed="${S.show === k}">${esc(cap(L[k]))}</button>`).join("")}</div>`;
      }
      function show(/** @type {string} */ k) {
        S.show = k;
        const c = q("[data-cd]");
        if (!c || !c.hasAttribute("data-cd-show")) return;
        c.dataset.cdShow = k;
        c.querySelectorAll("[data-cd-ab] [data-cd-show]").forEach(b =>
          b.setAttribute("aria-pressed", String(b instanceof HTMLElement && b.dataset.cdShow === k))
        );
      }
      /* the copies in the top bar's actions, on a phone only; each one presses the dock's own button */
      function tops() {
        const acts = document.querySelector("#top .tacts");
        if (!acts) return;
        acts.querySelectorAll("[data-cd-tb]").forEach(b => b.remove());
        if (!phone() || !host || !host.isConnected || !session) return;
        const bl = host.querySelector("[data-cd-blind]"),
          le = host.querySelector("[data-cd-learned]"),
          la = host.querySelector("[data-cal-later]");
        const one = (/** @type {string} */ k, /** @type {string} */ ic, /** @type {string} */ t) =>
          `<button type="button" class="btn" data-cd-tb="${k}" aria-label="${esc(t)}">${ic}</button>`;
        acts.insertAdjacentHTML(
          "beforeend",
          (bl ? one("blind", EYE, S.blind ? "Show the names" : "Hide the names") : "") +
            (le ? one("learned", LEARN, le.getAttribute("aria-label") || "Learned") : "") +
            (la ? one("later", LATER, (la.textContent || "").trim()) : "")
        );
      }
      function tb(/** @type {string | undefined} */ k) {
        const b = q(k === "blind" ? "[data-cd-blind]" : k === "learned" ? "[data-cd-learned]" : "[data-cal-later]");
        if (b instanceof HTMLButtonElement && !b.disabled) act(b);
      }
      function remount() {
        if (host && host.isConnected) mount(host);
        else tops();
      }
      /* About and each role description keep their short form; when the text is longer than shown, a "more" link opens it and "less" closes it
       (a button: reachable by keys); none when the text fits */
      function mores() {
        if (!host) return;
        host.querySelectorAll("[data-cd-col] .pk-clamp2, [data-cd-col] .pk-clamp3").forEach(el => {
          if (!(el instanceof HTMLElement)) return;
          const nx = el.nextElementSibling,
            has = nx && nx.hasAttribute("data-cd-more");
          if (el.classList.contains("pk-open") || el.scrollHeight > el.clientHeight + 1) {
            if (!has)
              el.insertAdjacentHTML(
                "afterend",
                '<button type="button" class="pk-more" data-cd-more aria-expanded="false">more</button>'
              );
          } else if (has) nx?.remove();
        });
      }
      /* the tip of the "learned" button says the words the button shows at this width */
      function tip() {
        const b = q("[data-cd-learned]");
        if (!b) return;
        const l = [...b.querySelectorAll(".cd-lbl, .cd-lbs")].find(e => getComputedStyle(e).display !== "none");
        const w = l ? l.textContent || "" : "What " + PN() + " learned";
        b.title = w;
        b.setAttribute("aria-label", w);
      }
      /* the host learns the state on screen, to draw its own buttons quiet while pairs are to be answered */
      function view() {
        if (cfg.onView) {
          try {
            cfg.onView({ step: session ? (S.end || S.endOpen ? "end" : S.st) : "empty", used: !!S.used, end: !!S.end });
          } catch (e) {
            /* the host's drawing only */
          }
        }
      }
      /* the end card's shadow over its foot shows while content of its body lies under the foot */
      function shade() {
        const b = q(".ce-body"),
          c = b && b.closest(".ce-card");
        if (!b || !c) return;
        const set = () => c.classList.toggle("ce-scr", b.scrollHeight > b.clientHeight + b.scrollTop + 1);
        set();
        b.onscroll = set;
      }
      function size() {
        const st = q("[data-cd-stage]");
        if (!st) return;
        const ft = document.querySelector("#view .o01nn-ft"),
          top = st.getBoundingClientRect().top,
          bot = ft ? ft.getBoundingClientRect().top : window.innerHeight;
        st.style.height = Math.max(360, Math.round(bot - top - 12)) + "px";
      }
      function room() {
        const c = q(".cd-card");
        if (!c || !host) return;
        const v = c.offsetHeight + 32;
        if (v === lastRoom && pr) {
        }
        lastRoom = v;
        host.querySelectorAll("[data-cd-col] .pk-profile").forEach(p => {
          if (p instanceof HTMLElement) p.style.paddingBottom = v + "px";
        });
      }
      function focusSide() {
        if (!host) return;
        host
          .querySelectorAll("[data-cd-col]")
          .forEach(c =>
            c.classList.toggle(
              "cd-dim",
              S.st === "why" &&
                (S.picked === "a" || S.picked === "b") &&
                c instanceof HTMLElement &&
                c.dataset.cdCol !== S.picked
            )
          );
      }
      function fit() {
        if (S.st !== "why") return;
        const card = q(".cd-card"),
          grid = q(".cd-grid"),
          head = q(".cd-head"),
          foot = q(".cd-foot");
        if (!card || !grid || !head || !foot) return;
        grid.style.maxHeight = "none";
        const max = window.innerHeight <= 820 ? 260 : 300,
          avail = max - 2 - 16 - head.offsetHeight - foot.offsetHeight - 16,
          scr = grid.scrollHeight > avail;
        grid.style.maxHeight = (scr ? Math.max(1, Math.floor((avail - 22) / 52)) * 52 + 22 : avail) + "px";
        card.classList.toggle("cd-scr", scr);
      }
      function redock(/** @type {boolean} */ animate) {
        if (!host) return;
        const card = q(".cd-card"),
          inner = q(".cd-in"),
          dock = q("[data-cd-dock]");
        if (!card) return mount(host);
        if (!inner || !dock) return;
        const from = card.offsetHeight;
        dock.dataset.state = S.st;
        inner.innerHTML = dockHtml();
        fit();
        const to = card.offsetHeight;
        if (animate && from !== to && card.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
          card.animate([{ height: from + "px" }, { height: to + "px" }], {
            duration: 180,
            easing: "cubic-bezier(.2,.8,.2,1)"
          });
          inner.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
        }
        focusSide();
        room();
        wireInput();
        if (document.activeElement && card.contains(document.activeElement) && !S.editing)
          if (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement)
            document.activeElement.blur();
      }
      function rebar() {
        if (!host) return;
        const b = host.querySelector("[data-cd-bar]");
        if (b) {
          const t = document.createElement("div");
          t.innerHTML = barHtml();
          if (t.firstElementChild) b.replaceWith(t.firstElementChild);
        }
        tip();
        const ab = host.querySelector("[data-cd-ab]");
        if (ab) {
          const t = document.createElement("div");
          t.innerHTML = abHtml();
          if (t.firstElementChild) ab.replaceWith(t.firstElementChild);
        }
        tops();
      }
      function say(/** @type {string} */ m) {
        S.msg = m;
        clearTimeout(msgT);
        const s = q("[data-cd-msg]");
        if (s) s.innerHTML = WARN + esc(m);
        msgT = setTimeout(() => {
          S.msg = "";
          const s2 = host && host.querySelector("[data-cd-msg]");
          if (s2) s2.innerHTML = "";
        }, 4000);
      }
      function wireInput() {
        const inp = q("[data-cd-other]");
        if (!(inp instanceof HTMLInputElement)) return;
        inp.oninput = () => {
          S.other = inp.value;
          if (S.other.trim() && S.noReason) {
            S.noReason = false;
            const n = q("[data-cd-noreason]");
            if (n) {
              n.classList.remove("on");
              const t = n.querySelector(".cd-tick");
              if (t) t.remove();
            }
          }
        };
        inp.onfocus = () => {
          if (!S.editing) {
            S.editing = true;
            const pos = inp.value.length;
            redock(false);
            const i2 = q("[data-cd-other]");
            if (i2 instanceof HTMLInputElement) {
              i2.focus();
              i2.setSelectionRange(pos, pos);
            }
          }
        };
        inp.onblur = () => {
          if (!S.editing) return;
          setTimeout(() => {
            if (host && document.activeElement !== host.querySelector("[data-cd-other]")) {
              S.editing = false;
              S.other = S.other.trim();
              if (S.st === "why") redock(false);
            }
          }, 0);
        };
      }
      function wire() {
        const h = host;
        if (!h) return;
        if (h.__cd === ctl) return wireInput();
        h.__cd = ctl;
        h.addEventListener("click", e => {
          const t = e.target instanceof Element ? e.target.closest("button") : null;
          if (t && h.contains(t) && !t.disabled && h.__cd === ctl) act(t);
        });
        /* a phone: a swipe sideways over the candidate shows the other one */
        let /** @type {number | null} */ x0 = null,
          y0 = 0;
        h.addEventListener(
          "touchstart",
          e => {
            const s = e.target instanceof Element && e.target.closest("[data-cd-stage]");
            x0 = s && phone() && e.touches.length === 1 ? e.touches[0].clientX : null;
            y0 = x0 == null ? 0 : e.touches[0].clientY;
          },
          { passive: true }
        );
        h.addEventListener(
          "touchend",
          e => {
            if (x0 == null || h.__cd !== ctl) return;
            const p = e.changedTouches[0],
              dx = p.clientX - x0,
              dy = p.clientY - y0;
            x0 = null;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(dx < 0 ? "b" : "a");
          },
          { passive: true }
        );
        wireInput();
      }

      /* ---- actions ---- */
      function choose(/** @type {string} */ k) {
        if (S.st !== "choose") return;
        S.picked = k;
        S.ticks = [];
        S.noReason = false;
        S.other = "";
        S.editing = false;
        S.msg = "";
        S.st = "why";
        redock(true);
        if (k === "a" || k === "b") show(k);
      } /* a phone shows the chosen one */
      function cannot() {
        if (S.st !== "choose") return;
        if (!S.set) return;
        const ids = S.set.ids;
        live().answer({ ids, cannotTell: true });
        list.push({ a: ids[0], b: ids[1], k: "cannot" });
        meta.push({ no: S.set.no, left: S.set.left });
        save();
        next();
      }
      function confirm() {
        if (!S.ticks.length && !S.other.trim() && !S.noReason) {
          say(EMPTY_MSG);
          return;
        }
        if (!S.set) return;
        const ids = S.set.ids,
          k = S.picked === "a" ? "A" : S.picked === "b" ? "B" : "same",
          e = { a: ids[0], b: ids[1], k, reasons: S.ticks.slice(), other: S.other.trim(), noReason: S.noReason };
        S.before = W();
        S.named = S.ticks.slice();
        S.result = live().answer(toA(e));
        list.push(e);
        meta.push({ no: S.set.no, left: S.set.left });
        save();
        if (S.skipChanged) return next();
        S.st = "changed";
        rebar();
        redock(true);
        if (pr) pr.setAssessment(S.result.weights);
      }
      function next() {
        S.set = null;
        S.st = "choose";
        S.picked = null;
        S.result = null;
        S.msg = "";
        if (host) mount(host);
      }
      function undo() {
        if (!list.length) return;
        if (S.st === "changed") {
          live().undo();
          list.pop();
          meta.pop();
          save();
          S.st = "choose";
          S.picked = null;
          S.result = null;
          rebar();
          redock(true);
          if (pr) pr.setAssessment(W());
          return;
        }
        const last = list.pop(),
          lm = meta.length > list.length ? meta.pop() : null;
        if (!last) return;
        live().release();
        live().undo();
        save();
        S.set = {
          ids: [last.a, last.b],
          differs: differs([last.a, last.b]),
          no: lm && lm.no ? lm.no : list.length + 1,
          left: lm && lm.left != null ? lm.left : leftOf([])
        };
        S.end = false;
        S.endOpen = false;
        S.used = null;
        S.st = "choose";
        S.picked = null;
        S.result = null;
        if (host) mount(host);
      }
      function blind(/** @type {boolean} */ v) {
        S.blind = v;
        rebar();
        if (pr) pr.setBlind(v);
        if (q(".cd-card")) redock(false);
      }
      function act(/** @type {HTMLElement} */ t) {
        const d = t.dataset;
        if (d.cdShow) show(d.cdShow);
        else if (d.cdChoose) choose(d.cdChoose);
        else if (t.hasAttribute("data-cd-cannot")) cannot();
        else if (d.cdReason) {
          const k = d.cdReason,
            i = S.ticks.indexOf(k);
          if (i >= 0) S.ticks.splice(i, 1);
          else S.ticks.push(k);
          t.classList.toggle("on", i < 0);
          t.setAttribute("aria-pressed", String(i < 0));
          if (S.noReason) {
            S.noReason = false;
            redock(false);
          }
        } else if (t.hasAttribute("data-cd-noreason")) {
          S.noReason = !S.noReason;
          if (S.noReason) {
            S.ticks = [];
            S.other = "";
            S.editing = false;
          }
          redock(false);
        } else if (t.hasAttribute("data-cd-back")) {
          S.st = "choose";
          S.picked = null;
          redock(true);
        } else if (t.hasAttribute("data-cd-confirm")) confirm();
        else if (t.hasAttribute("data-cd-next")) next();
        else if (t.hasAttribute("data-cd-skip")) {
          S.skipChanged = !S.skipChanged;
          t.setAttribute("aria-checked", String(S.skipChanged));
        } else if (t.hasAttribute("data-cd-undo")) undo();
        else if (t.hasAttribute("data-cd-blind")) blind(!S.blind);
        else if (t.hasAttribute("data-cal-later")) {
          if (cfg.onLater) cfg.onLater();
        } else if (d.ceAcc || d.ceRef) {
          S.acc[d.ceAcc || d.ceRef || ""] = !!d.ceAcc;
          S.used = null;
          if (host) mount(host);
        } else if (t.hasAttribute("data-ce-use")) useWeights();
        else if (t.hasAttribute("data-ce-goon")) {
          S.endOpen = false;
          if (host) mount(host);
        } else if (t.hasAttribute("data-cd-more")) {
          const el = t.previousElementSibling;
          if (!el) return;
          const open = !el.classList.contains("pk-open");
          el.classList.toggle("pk-open", open);
          t.textContent = open ? "less" : "more";
          t.setAttribute("aria-expanded", String(open));
          if (pr) pr.level();
          room();
        } else if (t.hasAttribute("data-cd-learned")) {
          S.endOpen = !S.endOpen;
          if (host) mount(host);
        }
      }
      function key(/** @type {KeyboardEvent} */ e) {
        if (!host || !host.isConnected || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return false;
        if (
          document.querySelector(".pop-back, [aria-modal='true']:not([data-cd])") &&
          !host.closest("[aria-modal='true']")
        )
          return false;
        const t = e.target instanceof Element ? e.target : null,
          typing =
            t &&
            (t.tagName === "INPUT" ||
              t.tagName === "TEXTAREA" ||
              t.tagName === "SELECT" ||
              (t instanceof HTMLElement && t.isContentEditable));
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key,
          /** @type {{ [key: string]: string }} */ choiceKey = {
            a: '[data-cd-choose="a"]',
            b: '[data-cd-choose="b"]',
            e: '[data-cd-choose="equal"]',
            s: "[data-cd-cannot]"
          };
        if (typing) {
          if (S.st !== "why" || !(t instanceof HTMLInputElement) || t !== q("[data-cd-other]")) return false;
          if (k === "Enter") {
            e.preventDefault();
            S.other = t.value.trim();
            S.editing = false;
            if (S.other) S.noReason = false;
            confirm();
            return true;
          }
          if (k === "Escape") {
            e.preventDefault();
            S.other = t.value;
            t.blur();
            return true;
          }
          return false;
        }
        if (
          (k === "Enter" || k === " ") &&
          t &&
          t.closest &&
          t.closest(
            "button, a, input, select, textarea, summary, [role='button'], [role='switch'], [role='checkbox'], [role='link'], [tabindex]"
          )
        )
          return false; /* a focused control keeps its own Enter and Space */
        if (t && t.closest && t.closest("button, a, [role='button'], [tabindex]") && !host.contains(t)) return false;
        if (S.endOpen && !S.end && k === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          S.endOpen = false;
          mount(host);
          return true;
        }
        if (!session || S.end || S.endOpen) {
          if (k === "z" && list.length) {
            e.preventDefault();
            undo();
            return true;
          }
          return false;
        }
        /** @type {Element | null | undefined} */
        let b = null;
        if (k === "n") b = q("[data-cd-blind]");
        else if (k === "z") b = q("[data-cd-undo]");
        else if (S.st === "choose") b = q(choiceKey[k] || "x-none");
        else if (S.st === "why")
          b = /^[1-9]$/.test(k)
            ? host.querySelectorAll("[data-cd-reason]")[+k - 1]
            : k === "0"
              ? q("[data-cd-noreason]")
              : k === "Enter"
                ? q("[data-cd-confirm]")
                : k === "Escape"
                  ? q("[data-cd-back]")
                  : null;
        else if (k === "Enter") b = q("[data-cd-next]");
        if (b instanceof HTMLButtonElement && !b.disabled) {
          e.preventDefault();
          e.stopImmediatePropagation();
          act(b);
          return true;
        }
        return false;
      }
      /** @type {DockCtl} */
      const ctl = {
        mount,
        key,
        session,
        weights: W,
        people: () => ready.slice(),
        list: () => list.map(e => ({ ...e })),
        ready: () => ready.length,
        state: () => ({
          plain: !!(S.set && S.set.plain),
          step: session ? (S.end || S.endOpen ? "end" : S.st) : "empty",
          ids: S.set ? S.set.ids.slice() : null,
          blind: S.blind,
          result: S.result,
          before: S.before,
          weights: W(),
          answers: list.length
        }),
        /* the result in the shape a need keeps (n.calib) and the weights by criterion id: what a need's own Calibrate saves */
        openEnd: () => {
          if (session && host) {
            S.endOpen = true;
            mount(host);
          }
        } /* the end card while pairs are left (a later "What Moonshine learned" button, and the click test) */,
        saved: () => (S.used ? { accepted: S.used.accepted.slice(), weights: { ...S.used.weights } } : null),
        calib: () => ({
          picks: list.filter(e => e.k !== "cannot").map(e => ({ a: e.a, b: e.b, k: e.k })),
          w0: Object.fromEntries(crit.map(c => [c.name, c.w0])),
          at: new Date().toISOString()
        }),
        resize: () => {
          if (host) {
            size();
            fit();
            room();
            shade();
            mores();
            tip();
          }
        },
        remount,
        tb,
        destroy() {
          clearTimeout(msgT);
          if (ACTIVE === ctl) ACTIVE = null;
          if (host) host.__cd = null;
          host = null;
          tops();
        }
      };
      return ctl;
    }
    if (!O01CALDOCKKEYS) {
      O01CALDOCKKEYS = 1;
      document.addEventListener(
        "keydown",
        e => {
          if (ACTIVE) ACTIVE.key(e);
        },
        true
      );
      window.addEventListener("resize", () => {
        if (ACTIVE) ACTIVE.resize();
      });
      /* the phone's copies in the top bar press the dock's own buttons; a change of width draws the dock again in its form for that width */
      document.addEventListener("click", e => {
        const b = e.target instanceof Element ? e.target.closest("#top [data-cd-tb]") : null;
        if (b instanceof HTMLElement && ACTIVE) ACTIVE.tb(b.dataset.cdTb);
      });
      if (MQ)
        MQ.addEventListener("change", () => {
          if (ACTIVE) ACTIVE.remount();
        });
    }
    /** @type {DockApi["mountNeed"]} */
    function mountNeed(el, o) {
      let /** @type {DockCtl | null} */ ctl = null;
      ctl = create({
        people: o.people || [],
        criteria: (o.criteria || []).map(c => ({ id: c.id, name: c.name, w0: +(c.w || 0) })),
        musts: o.musts || [],
        saved: o.saved || [],
        onSave: (l, w) => {
          if (o.onSave && ctl) o.onSave(ctl.calib(), w);
        }
      });
      ctl.mount(el);
      return ctl;
    }
    // Both entry points start with one profile. Pair answers stay with the
    // comparison engine, including drafts created before individual reviews.
    /** @type {DockApi["review"]} */
    function review(cfg) {
      let /** @type {HTMLElement | undefined} */ host,
        /** @type {ReturnType<typeof createReview> | undefined} */ single,
        /** @type {DockCtl | undefined} */ pair,
        closed = false,
        comparing = !!cfg.saved?.length;
      const compare = () => {
        comparing = true;
        if (!host) return;
        if (!pair)
          pair = create({
            ...cfg,
            onSave(list, w, applied) {
              if (applied) host?.querySelector("[data-one]")?.remove();
              cfg.onSave?.(list, w, applied);
            }
          });
        host.innerHTML =
          '<button type="button" class="btn sm" data-one>Review one at a time</button><div data-pairs></div>';
        const one = host.querySelector("[data-one]"),
          pairs = host.querySelector("[data-pairs]");
        if (one instanceof HTMLElement)
          one.onclick = () => {
            comparing = false;
            pair?.destroy();
            if (host) mount(host);
          };
        if (pairs instanceof HTMLElement) pair.mount(pairs);
      };
      function mount(/** @type {HTMLElement} */ el) {
        host = el;
        if (!cfg.people.length) {
          el.innerHTML =
            '<div class="cd" data-cd><div class="cd-empty" data-cd-empty><b>No profiles to review</b><span>Run a search for this need or set the weights by hand.</span></div></div>';
          cfg.onView?.({ step: "empty" });
          return;
        }
        if (comparing) return compare();
        if (single) return single.mount(el);
        el.innerHTML = '<p class="muted" role="status">Opening profiles…</p>';
        import("./calib-review.js")
          .then(({ createReview }) => {
            if (closed || comparing || !host) return;
            single ??= createReview({ ...cfg, compare, renderProfile: O01CALPROF.render }, esc);
            single.mount(host);
          })
          .catch(() => {
            if (closed || comparing || !host) return;
            host.innerHTML = '<button class="btn" type="button">Could not open profiles. Retry</button>';
            const retry = host.querySelector("button");
            if (retry) retry.onclick = () => host && mount(host);
          });
      }
      return {
        mount,
        pending: () => !comparing && single?.pending(),
        calib: () => pair?.calib(),
        destroy() {
          closed = true;
          single?.destroy();
          pair?.destroy();
        }
      };
    }
    O01CALDOCK = {
      review,
      create,
      mountNeed,
      MIN,
      version: "1",
      active: () => ACTIVE
    }; /* active(): the controller on screen, read by the click test */
  })();
}
