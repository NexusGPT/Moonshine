/* A framed bar in the People card says it, with a link to the Criteria page, "Set the criteria" and "Later"; each line shows a
   dashed ring. "Set the criteria" opens the need's assessment criteria beside the list. The criteria come from the need (data.js model) or,
   when it has none, from the writer of New search (O01CW). After the confirm the AI reads the list on them. O01SRS: bar, ring, panel. */
/** @import { App, Needs, SearchRec } from "../../../src/screen-types.ts" */
/** @typedef {{ name: string, must?: boolean, source?: string }} Proposal */
import { O01CW } from "./screen.js";

/**
 * @type {{
 *   bar: (K: App, n: number) => string, ring: (K: App, s?: number) => string,
 *   panel: (K: App, X: Needs, S: SearchRec, n: number) => string,
 *   open: (X: Needs, S: SearchRec, repaint: () => void) => void, confirm: (X: Needs) => number
 * }}
 */
export let O01SRS;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const WHERE = "page";
    const cw = () => {
      const W = O01CW;
      if (!W) return null;
      if (!W.CW[WHERE]) W.CW[WHERE] = { open: false, st: "edit", text: "", props: [] };
      return W;
    };
    const bar = (
      /** @type {App} */ K,
      /** @type {number} */ n
    ) => `<div class="o01sr-sb" data-score-bar role="status"><span class="tile sm">${K.ic("scale")}</span><span class="t"><b>${n === 1 ? "This person is" : `These ${n} people are`} not scored yet</b><span data-tip="A score ranks the list on the assessment criteria of this need. You can start from the words of your search.">A score ranks the list on the assessment criteria of this need. You can start from the words of your search.</span></span>
    <a class="lnk" data-go="o01-criteria" style="flex:none;white-space:nowrap">Review the criteria</a><button class="btn pri sm" data-sr-setcrit>${K.ic("scale")}Set the criteria</button><button class="btn sm" data-sr-later>Later</button></div>`;
    const ring = (/** @type {App} */ K, /** @type {number | undefined} */ s) =>
      `<button class="o01sr-ring0" data-sr-setcrit data-noscore style="--s:${s || 32}px" aria-label="Not scored yet: set the criteria" data-tip="Not scored yet: set the criteria">${K.ic("scale")}</button>`;
    /* the criteria shown: the writer's proposals when there are some, else the need's own criteria */
    const items = (/** @type {Needs} */ X) => {
      const W = cw(),
        P = W ? W.CW[WHERE].props : [];
      if (P.length) {
        const ni = P.filter((/** @type {Proposal} */ p) => !p.must),
          sh = ni.length ? Math.round(100 / ni.length) : 0;
        return P.map((/** @type {Proposal} */ p) => ({
          name: p.name,
          must: p.must,
          def: p.source,
          w: p.must ? null : sh,
          prop: true
        }));
      }
      const M = X.model;
      return (M.crit || []).map(c => ({
        name: c.name,
        must: !!c.must,
        def: c.def || "",
        w: c.must ? null : Math.round((M.S.w || {})[c.id] || 0),
        prop: false
      }));
    };
    /* opens: with no criterion on the need and no proposal yet, Moonshine proposes from the search's sentence (once per opening) */
    function open(/** @type {Needs} */ X, /** @type {SearchRec} */ S, /** @type {() => void} */ repaint) {
      const W = cw();
      if (!W) return;
      const st = W.CW[WHERE];
      if (!(X.model.crit || []).length && !st.props.length) W.propose(WHERE, S.sentence || S.name || "", repaint);
    }
    function panel(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {SearchRec} */ S, /** @type {number} */ n) {
      const L = items(X),
        E = K.esc,
        back = S.at != null ? `back=${encodeURIComponent("state=one&s=" + S.at)}` : "";
      const row = (
        /** @type {{ name: string, must?: boolean, def?: string, w?: number | null }} */ c
      ) => `<div class="o01sr-cpr" data-cp-row><div class="hd"><span class="pill ${c.must ? "t-ink" : "t-info"}">${c.must ? "Must have" : "Nice to have"}</span><b>${E(c.name)}</b><a class="btn icon xs" data-go="o01-criteria" data-arg="${back}" data-tip="Change it on the Criteria screen" aria-label="Change ${E(c.name)}">${K.ic("pencil")}</a></div>
      ${c.must ? `<small>${E(c.def || "A person without it leaves the list.")}</small>` : `<span class="o01sr-cpw"><i style="--v:${c.w || 0}%"></i>Weight ${c.w || 0}%</span>`}</div>`;
      return `<aside class="card o01sr-cp" data-crit-panel aria-label="Assessment criteria of the need"><h3>${K.ic("scale")}Assessment criteria of the need<span class="sp"></span><button class="btn icon sm" data-sr-critx aria-label="Close" data-tip="Close  Esc">${K.ic("x")}</button></h3>
      <p>The AI reads the ${n} ${n === 1 ? "person" : "people"} of this list on these lines. Change, remove or add one, then confirm.</p>
      <div class="o01sr-cpl" data-cp-list>${L.map(row).join("")}
      <a class="btn sm o01sr-cpa" data-go="o01-criteria" data-arg="${back}">${K.ic("plus")}Add a criterion</a></div>
      ${X.critOK() ? `<p class="o01sr-cpm" data-cp-ok>${K.ic("circle-check")}Confirmed on ${E(X.okDate(X.critOK()))}. The AI reads the ${n} ${n === 1 ? "person" : "people"} on them.</p>` : `<button class="btn pri o01sr-cpok" data-sr-critok ${L.length ? "" : "disabled"}>${K.ic("check")}Confirm and score ${n} ${n === 1 ? "person" : "people"}</button>`}</aside>`;
    }
    /* the confirm: the proposals join the need's criteria (the writer's own confirm), else the need's criteria are confirmed as they are */
    function confirm(/** @type {Needs} */ X) {
      const W = cw(),
        st = W ? W.CW[WHERE] : null;
      if (W && st && st.props.length) return W.confirm(X, WHERE);
      if (!(X.model.crit || []).length) return 0;
      X.confirmCrit();
      return X.model.crit.length;
    }
    O01SRS = { bar, ring, panel, open, confirm };
  })();
}
