/* What changes the criteria of a search: each change is kept with the search at once; nothing runs by itself. */
import type { App, Needs, SearchCrit, SearchRec } from "../../../../src/screen-types.ts";
import type { Edit } from "../search/rows.tsx";
import { again } from "./base.ts";
import { groups } from "./facts.ts";
import { fieldsOf, put } from "./keep.ts";
import { type KwState, gdel, kst, norm, offer } from "./keywords.ts";

const critAt = (X: Needs, S: SearchRec, id: string) => {
  const had = S.crit.find(c => c.id === id);
  if (had) return had;
  const g = X.groups.find(x => x.id === id) || { id, l: id, ic: "list-checks" },
    c: SearchCrit = { id: g.id, l: g.l, ic: g.ic, inc: [], exc: [], range: null };
  S.crit.push(c);
  return c;
};
function save(K: App, X: Needs, S: SearchRec) {
  S.crit = S.crit.filter(c => c.inc.length || c.exc.length || c.range);
  S.fields = fieldsOf(X, S.crit);
  const key = S.fields.key,
    kg = groups(S);
  if (key && kg.length) Object.assign(key, { groups: kg, labels: (S.kgl || []).slice(0, kg.length) });
  if (key && S.kgo?.length) key.more = S.kgo;
  put(K, S, ["fields", "kg", "kgl", "kgf", "kgo"]);
  again(K);
}

/** one change made on the lines of the criteria (search/rows.tsx) */
export function editCrit(K: App, X: Needs, S: SearchRec, e: Edit) {
  if (e.del) {
    const [id, v] = e.del,
      c = S.crit.find(x => x.id === id);
    if (!c) return;
    c.inc = c.inc.filter(x => x !== v);
    c.exc = c.exc.filter(x => x !== v);
    if (!c.inc.length) c.range = null;
    if (id === "key") S.kg = null;
  }
  if (e.add) {
    const [id, vs] = e.add,
      c = critAt(X, S, id);
    for (const v of vs) if (!c.inc.some(x => x.toLowerCase() === v.toLowerCase())) c.inc.push(v);
  }
  let st: KwState | null = null;
  if (e.kwdel || e.kwadd) st = kst(S);
  if (st && e.kwdel) {
    const [i, w] = e.kwdel;
    st.kg[i] = (st.kg[i] || []).filter(x => x !== w);
  }
  if (st && e.kwadd) {
    const [i, ws] = e.kwadd;
    st.kg[i] = [...(st.kg[i] || []), ...ws];
  }
  if (e.offer != null) st = offer(kst(S), e.offer);
  if (e.gdel != null) st = gdel(kst(S), e.gdel);
  if (st) {
    norm(st);
    Object.assign(S, st);
    critAt(X, S, "key").inc = [...new Set(st.kg.flat())];
  }
  save(K, X, S);
}

/** a value the AI reading was not sure of: kept, it is searched from the next run; else it goes. */
export function answerUnsure(K: App, X: Needs, S: SearchRec, i: number, keep: boolean) {
  const u = S.aiRead?.unsure?.splice(i, 1)[0];
  if (!u) return again(K);
  if (keep) {
    const c = critAt(X, S, X.groups.some(g => g.id === u.field) ? u.field : "key"),
      side = u.side === "exc" ? c.exc : c.inc;
    if (!side.includes(u.value)) side.push(u.value);
    S.fields = fieldsOf(X, S.crit);
  }
  put(K, S, keep ? ["aiRead", "fields"] : ["aiRead"]);
  again(K);
}

/** a job title or a company is searched as the current one, a past one or both */
export function setWhen(K: App, S: SearchRec, field: string, when: string) {
  S.when = { ...(S.when || {}), [field]: when };
  put(K, S, ["when"]);
  again(K);
}
/** the search names no place on purpose: it looks everywhere */
export function anyPlace(K: App, S: SearchRec) {
  S.noPlace = true;
  put(K, S, ["noPlace"]);
  again(K);
}
/** the job titles read from the kind of employer go; the reason of the reading that named them is not shown again */
export function dropEmployer(K: App, S: SearchRec) {
  S.empGone = S.employer?.titles?.why || "";
  S.employer = null;
  put(K, S, ["employer", "empGone"]);
  again(K);
}
