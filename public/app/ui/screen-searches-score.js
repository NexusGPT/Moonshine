/* A framed bar in the People card says it, with a link to the Criteria page, "Set the criteria" and "Later"; each line shows a
   dashed ring. "Set the criteria" opens the need's assessment criteria beside the list. The criteria come from the need (data.js model) or,
   when it has none, from the writer of New search (window.O01CW: POST ai/write-formula, never with nostore=1). One confirm scores the list
   with the page's own scoring (decide.js through data.js). No rule of the score changes here. window.O01SRS: bar, ring, panel. */
import { APPBRAND } from "./words.js";
import { O01CW } from "./screen.js";

export let O01SRS;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const WHERE = "page";
    const cw = () => {
      const W = O01CW;
      if (!W) return null;
      if (!W.CW[WHERE]) W.CW[WHERE] = { open: false, st: "edit", text: "", props: [], reason: "" };
      return W;
    };
    const bar = (
      K,
      n
    ) => `<div class="o01sr-sb" data-score-bar role="status"><span class="tile sm">${K.ic("scale")}</span><span class="t"><b>${n === 1 ? "This person is" : `These ${n} people are`} not scored yet</b><span data-tip="A score ranks the list on the assessment criteria of this need. ${K.esc(APPBRAND.name)} can propose the criteria from your search.">A score ranks the list on the assessment criteria of this need. ${K.esc(APPBRAND.name)} can propose the criteria from your search.</span></span>
    <a class="lnk" data-go="o01-criteria" style="flex:none;white-space:nowrap">Review the criteria</a><button class="btn pri sm" data-sr-setcrit>${K.ic("sparkles")}Set the criteria</button><button class="btn sm" data-sr-later>Later</button></div>`;
    const ring = (K, s) =>
      `<button class="o01sr-ring0" data-sr-setcrit data-noscore style="--s:${s || 32}px" aria-label="Not scored yet: set the criteria" data-tip="Not scored yet: set the criteria">${K.ic("scale")}</button>`;
    /* the criteria shown: the writer's proposals when there are some, else the need's own criteria */
    const items = X => {
      const W = cw(),
        P = W ? W.CW[WHERE].props : [];
      if (P.length) {
        const ni = P.filter(p => !p.must),
          sh = ni.length ? Math.round(100 / ni.length) : 0;
        return P.map(p => ({ name: p.name, must: p.must, def: p.source, w: p.must ? null : sh, prop: true }));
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
    function open(X, S, repaint) {
      const W = cw();
      if (!W) return;
      const st = W.CW[WHERE];
      if (!(X.model.crit || []).length && !st.props.length && st.st !== "working")
        W.propose(WHERE, S.sentence || S.name || "", repaint);
    }
    function panel(K, X, S, n) {
      const W = cw(),
        st = W ? W.CW[WHERE] : { st: "edit", props: [] },
        L = items(X),
        E = K.esc,
        back = S.at != null ? `back=${encodeURIComponent("state=one&s=" + S.at)}` : "";
      const row =
        c => `<div class="o01sr-cpr" data-cp-row><div class="hd"><span class="pill ${c.must ? "t-ink" : "t-info"}">${c.must ? "Must have" : "Nice to have"}</span><b>${E(c.name)}</b><a class="btn icon xs" data-go="o01-criteria" data-arg="${back}" data-tip="Change it on the Criteria screen" aria-label="Change ${E(c.name)}">${K.ic("pencil")}</a></div>
      ${c.must ? `<small>${E(c.def || "A person without it leaves the list.")}</small>` : `<span class="o01sr-cpw"><i style="--v:${c.w || 0}%"></i>Weight ${c.w || 0}%</span>`}</div>`;
      const msg =
        st.st === "working"
          ? `<p class="o01sr-cpm" data-cp-msg="working">${K.ic("loader-circle")}${K.esc(APPBRAND.name)} is writing criteria from your search.</p>`
          : !L.length && st.st === "notsetup"
            ? `<p class="o01sr-cpm" data-cp-msg="off">${K.ic("circle-alert")}${K.esc(APPBRAND.name)} could not propose criteria here. Add them on the Criteria screen.</p>`
            : !L.length && st.st === "nothing"
              ? `<p class="o01sr-cpm" data-cp-msg="none">${K.ic("info")}${E(st.reason || `${APPBRAND.name} found no requirement in this search.`)}</p>`
              : "";
      return `<aside class="card o01sr-cp" data-crit-panel aria-label="Assessment criteria of the need"><h3>${K.ic("scale")}Assessment criteria of the need<span class="sp"></span><button class="btn icon sm" data-sr-critx aria-label="Close" data-tip="Close  Esc">${K.ic("x")}</button></h3>
      <p>${K.esc(APPBRAND.name)} proposes these from your search. Change, remove or add a line, then confirm: the ${n} ${n === 1 ? "person is" : "people are"} scored at once.</p>
      <div class="o01sr-cpl" data-cp-list>${msg}${L.map(row).join("")}
      <a class="btn sm o01sr-cpa" data-go="o01-criteria" data-arg="${back}">${K.ic("plus")}Add a criterion</a></div>
      ${X.critOK() ? `<p class="o01sr-cpm" data-cp-ok>${K.ic("circle-check")}Confirmed on ${E(X.okDate(X.critOK()))}. The ${n} ${n === 1 ? "person is" : "people are"} scored on them.</p>` : `<button class="btn pri o01sr-cpok" data-sr-critok ${L.length ? "" : "disabled"}>${K.ic("check")}Confirm and score ${n} ${n === 1 ? "person" : "people"}</button>`}</aside>`;
    }
    /* the confirm: the proposals join the need's criteria (the writer's own confirm), else the need's criteria are confirmed as they are */
    function confirm(X) {
      const W = cw(),
        st = W ? W.CW[WHERE] : null;
      if (st && st.props.length) return W.confirm(X, WHERE);
      if (!(X.model.crit || []).length) return 0;
      X.confirmCrit();
      return X.model.crit.length;
    }
    O01SRS = { bar, ring, panel, open, confirm };
  })();
}
