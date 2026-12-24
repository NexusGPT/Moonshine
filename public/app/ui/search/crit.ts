/* One writer of an assessment criterion for the start of a search, the page of a need and the list of a search. The sentence becomes one
   criterion in the person's own words; it scores nobody until the confirm click. */
import type { Needs } from "../../../../src/screen-types.ts";
import { nameOf } from "../verdicts.ts";
import { piecesOf } from "./marks.ts";
import type { CwState } from "./types.ts";

export const CW: { [where: string]: CwState } = {
  search: { open: false, st: "edit", text: "", props: [] },
  need: { open: false, st: "edit", text: "", props: [] },
  page: { open: false, st: "edit", text: "", props: [] }
};
export const CWCORE = ["titles", "years", "lang"];
export const lst = (a: string[]) => (a.length < 2 ? a[0] || "" : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
export const cwSentence = (s: string) => {
  const P = piecesOf(s).filter(p => !p.excl && p.key !== "loc");
  if (!P.length) return String(s || "").trim();
  const mu = P.filter(p => CWCORE.includes(p.key)).map(p => p.t),
    ni = P.filter(p => !CWCORE.includes(p.key)).map(p => p.t);
  return mu.length ? `Must have ${lst(mu)}${ni.length ? `; better with ${lst(ni)}` : ""}` : `Better with ${lst(ni)}`;
};
export const cwPropose = (where: string, text: string, repaint: () => void) => {
  const S = CW[where];
  text = String(text || "")
    .trim()
    .slice(0, 6000);
  if (!text) return;
  Object.assign(S, { text, st: "proposed", props: [{ name: nameOf(text), source: text, must: false }] });
  repaint();
};
export const cwConfirm = (X: Needs, where: string) => {
  const S = CW[where];
  if (!S.props.length) return 0;
  const n = X.addCrit(S.props).length;
  X.confirmCrit();
  Object.assign(S, { open: false, st: "edit", props: [] });
  return n;
};
