/* The assessment criteria beside the list: those of the need, else what the writer of New search proposes from the search's words. */
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { CW, cwConfirm, cwPropose } from "../search/crit.ts";
import { R, again, data, shown } from "./base.ts";
import { decideAll, savePdl } from "./keep.ts";
import { inList } from "./rows.ts";

export type Line = { name: string; must: boolean; def: string; w: number };
export function lines(K: App): Line[] {
  const { props } = CW.page,
    { model: M } = data(K);
  if (!props.length)
    return M.crit.map(c => ({ name: c.name, must: !!c.must, def: c.def || "", w: Math.round(M.S.w[c.id] || 0) }));
  /* the proposals share the weight between them */
  const w = Math.round(100 / Math.max(1, props.filter(p => !p.must).length));
  return props.map(p => ({ name: p.name, must: !!p.must, def: p.source || "", w }));
}

export function openPanel(K: App, S: SearchRec) {
  Object.assign(R, { full: false, person: null, critPan: true });
  if (!data(K).model.crit.length && !CW.page.props.length)
    cwPropose("page", S.sentence || S.name || "", () => shown() && again(K));
  again(K);
}

/** the criteria are confirmed: the AI reads the people of the list on them */
export function confirm(K: App, S: SearchRec) {
  const X = data(K);
  if (CW.page.props.length) cwConfirm(X, "page");
  else if (X.model.crit.length) X.confirmCrit();
  else return;
  const ps = S.people.filter(p => p.pdl && !p.lite);
  decideAll(K, ps);
  if (ps.length && S.at != null) savePdl(K, S);
  R.critPan = false;
  K.toast(`${inList(K, S)} people to read on ${X.model.crit.length} assessment criteria`);
  again(K);
}
