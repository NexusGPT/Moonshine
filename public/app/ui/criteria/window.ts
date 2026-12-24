/* The window that adds a criterion or changes one, for the Criteria page of a need and for the Criteria step of a new one: a saved
   criterion is picked or a new one written, then its name, its words, its kind and its weight. window.tsx draws it. */
import type { SavedCriterion } from "../../../../src/screen-types.ts";
import { O01X } from "../data.ts";
import { nameOf } from "../verdicts.ts";

export type Draft = { id?: string; name: string; desc: string; must: boolean; w: number; keep: boolean };
export type Written = Pick<Draft, "name" | "desc" | "must" | "w">;
/** the screen that holds the window */
export type Host = {
  redraw(): void;
  /** "" or why it was refused; `saved`: a ready one, taken as it is */
  add(c: Written, saved?: boolean): string;
  /** a need being made takes several, one after the other, and a ready one at once */
  many?: boolean;
  change?(c: Draft): void;
  remove?(id: string): void;
};
type Open = {
  host: Host;
  /** the criterion being written; null while one is chosen */
  draft: Draft | null;
  /** what is searched among the saved ones */
  q: string;
  /** what the last add did, or why it was refused */
  line: string;
  /** opened on the words of a search: the cursor stands in them */
  words?: boolean;
};
/** the window that is open */
export const W: { on: Open | null } = { on: null };

/* Ready-made criteria anyone can start from; the team's own saved ones come first. */
const READY: SavedCriterion[] = [
  ["Stakeholder management", "Keeps several parties aligned: client, contractor, authorities and internal teams."],
  ["Analytical", "Breaks a problem into parts and decides from figures."],
  ["Rigour", "Works with method on contracts, records and deadlines."],
  ["Autonomy", "Runs a scope alone and decides without daily supervision."],
  ["Leadership", "Leads people toward a result and takes the decision when it is hard."],
  ["Written communication", "Writes letters, claims and reports that a client or a court can rely on."]
].map(([name, def]) => ({ id: name, name, def }));
const mine = () => O01X.spec._mine ?? [];
export const saved = () => {
  const q = W.on?.q.trim().toLowerCase() ?? "";
  return [...mine(), ...READY].filter(c => c.name.toLowerCase().includes(q));
};
export const isMine = (name: string) => mine().some(c => c.name === name);

/** "Save it for other needs": one saved criterion per name */
function keepMine(d: Draft) {
  const list = mine(),
    old = list.find(c => c.name === d.name);
  if (old) Object.assign(old, { def: d.desc, must: d.must });
  else if (READY.some(c => c.name === d.name)) return;
  else {
    let u = 1;
    while (list.some(c => c.id === `u${u}`)) u++;
    O01X.spec._mine = [{ id: `u${u}`, mine: true, name: d.name, def: d.desc, must: d.must }, ...list];
  }
  O01X.save("spec");
}

const fresh = (words: string): Draft => ({ name: words && nameOf(words), desc: words, must: false, w: 15, keep: true });
const set = (change: Partial<Open>) => {
  if (!W.on) return;
  Object.assign(W.on, change);
  W.on.host.redraw();
};
export const openList = (host: Host) => {
  W.on = { host, draft: null, q: "", line: "" };
  host.redraw();
};
/** opens on words written elsewhere (a search's "Add as criterion"); the screen that is being drawn shows it */
export const openWords = (host: Host, words: string) => {
  W.on = { host, draft: fresh(words), q: "", line: "", words: true };
};
export const openOne = (host: Host, c: Omit<Draft, "keep">) => {
  W.on = { host, draft: { ...c, keep: isMine(c.name) }, q: "", line: "" };
  host.redraw();
};
export function close() {
  const host = W.on?.host;
  W.on = null;
  host?.redraw();
}
export const find = (q: string) => set({ q });
export const back = () => set({ draft: null, q: "", line: "" });
export const write = () => set({ draft: fresh(W.on?.q.trim() ?? ""), line: "" });
export const edit = (change: Partial<Draft>) => {
  if (W.on?.draft) set({ draft: { ...W.on.draft, ...change } });
};
export function pick(c: SavedCriterion) {
  if (!W.on) return;
  const one = { name: c.name, desc: c.def, w: 15 };
  if (!W.on.host.many) return set({ draft: { ...one, must: !!c.must, keep: false }, line: "" });
  set({ line: W.on.host.add({ ...one, must: false }, true) || `Added: ${c.name}, as scored.` });
}
export function save(another = false) {
  const on = W.on;
  if (!on?.draft) return;
  const name = on.draft.name.trim() || "New criterion",
    d = { ...on.draft, name, desc: on.draft.desc.trim() || name },
    refused = d.id ? "" : on.host.add(d);
  if (refused) return set({ line: refused });
  if (d.id) on.host.change?.(d);
  if (d.keep) keepMine(d);
  if (another) set({ draft: null, q: "", line: `Added: ${name}.` });
  else close();
}
export function remove() {
  const on = W.on;
  if (on?.draft?.id) on.host.remove?.(on.draft.id);
  close();
}
