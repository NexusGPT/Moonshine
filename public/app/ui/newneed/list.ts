/* The assessment criteria of a new need as the person changes them: added, renamed, made a must-have, weighed, removed and brought back. */
import type { NewNeedCriterion } from "../../../../src/screen-types-answers.ts";
import { APP } from "../../_kit/app.ts";
import { W, openList, openOne, type Host } from "../criteria/window.ts";
import { S, again, draw } from "./state.ts";
import { even, weigh } from "./weights.ts";

const START = 15;
const touched = (c: NewNeedCriterion) => {
  if (c.drafted) S.dtouch = true;
  S.wby = "hand";
};
/** must-have or scored; one that was scored before comes back with its weight */
function kind(c: NewNeedCriterion, must: boolean, weight = c.w0 || START) {
  delete c.priority;
  touched(c);
  if (must) {
    c.w0 = S.w[c.id];
    c.must = true;
    delete S.w[c.id];
    even();
  } else {
    c.must = false;
    weigh(c.id, weight);
  }
}
export function flip(c: NewNeedCriterion) {
  kind(c, !c.must);
  again();
}
export function setWeight(c: NewNeedCriterion, to: number) {
  weigh(c.id, to);
  touched(c);
  again();
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** it can be brought back for six seconds */
export function remove(c: NewNeedCriterion) {
  const undo = { c, at: S.ac.indexOf(c), w: { ...S.w } };
  if (undo.at < 0) return;
  touched(c);
  S.undo = undo;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (S.undo !== undo) return;
    S.undo = null;
    draw();
  }, 6000);
  S.ac = S.ac.filter(x => x !== c);
  delete S.w[c.id];
  even();
  again();
}
export function undo() {
  const u = S.undo;
  if (!u) return;
  S.undo = null;
  S.ac.splice(Math.min(u.at, S.ac.length), 0, u.c);
  S.w = { ...u.w };
  even();
  APP.toast(`${u.c.name} is back`);
  again();
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const host: Host = {
  redraw: draw,
  many: true,
  add({ name, desc, must, w }, saved) {
    if (S.ac.some(c => same(c.name, name))) return `Already in the list: ${name}.`;
    let k = 1;
    while (S.ac.some(c => c.id === `w${k}`)) k++;
    const id = `w${k}`;
    S.ac.push({ id, name, must, def: desc || name, isNew: true });
    /* a ready one is added without a weight chosen: it gets an equal share */
    const share = saved ? 100 / S.ac.filter(c => !c.must).length : Math.max(5, Math.min(80, w));
    if (!must) weigh(id, share);
    Object.assign(S, { wby: "hand", wline: "" });
    again();
    return "";
  },
  change(d) {
    const c = S.ac.find(x => x.id === d.id);
    if (!c) return;
    Object.assign(c, { name: d.name, def: d.desc });
    /* the sentence of a drafted one is what the need keeps */
    if (c.drafted) c.what = d.desc;
    if (!!c.must !== d.must) kind(c, d.must, d.w);
    else if (!c.must && d.w !== S.w[c.id]) weigh(c.id, d.w);
    touched(c);
    again();
  },
  remove(id) {
    const c = S.ac.find(x => x.id === id);
    if (c) remove(c);
  }
};
export const add = () => openList(host);
export const change = (c: NewNeedCriterion) =>
  openOne(host, {
    id: c.id,
    name: c.name,
    desc: c.what || c.def || "",
    must: !!c.must,
    w: c.must ? c.w0 || START : S.w[c.id] || 0
  });
export const adding = () => W.on?.host === host;
