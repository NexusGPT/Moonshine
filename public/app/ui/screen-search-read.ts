/* What the sentence of a search was read as, and the edits of its criteria before it runs (search/read-box.tsx draws it). */
import type { AiRead, KeywordOffer, Needs, SearchFieldState } from "../../../src/screen-types.ts";
/** what one sentence was read as */
export type Writer = {
  fields: { [fieldId: string]: SearchFieldState };
  kg: string[][] | null;
  kgl?: (string | null)[];
  kgf?: boolean[];
  kgo?: KeywordOffer[];
  count?: { sig?: string; total?: number; rn?: boolean; wait?: boolean; line?: string } | null;
  max?: number;
  maxOver?: boolean;
  unreach?: boolean;
  aiRead?: (AiRead & { tooLong?: { n: number; max: number }; via?: string }) | null;
  ask?: boolean;
  text?: string;
  label?: string;
};
import { O01SRL, type KwState } from "./screen-searches-crit.ts";

/** The most people one run reads: RUN_MAX_LIMIT of server/app/routes/v3/people-run.ts, change both together. */
export const O01RUNMAX = 10000;
/** The click key of one press: the server starts one run a key, however often it is sent. */
export const pressKey = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
/** Tells the server to stop a run: it asks the paid search for nothing more. key: the press's click key, while no answer named its run. */
export function tellStop(runId: string | undefined, key?: string) {
  if (runId || key)
    fetch("/api/v3/people-search/run/stop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(key ? { key } : { runId })
    }).catch(() => {});
}

/** the criteria that hold a value, in the order of the fields */
export const critOf = (X: Needs, f: { [fieldId: string]: SearchFieldState }) =>
  X.groups
    .filter(g => f[g.id] && ((f[g.id].inc || []).length || (f[g.id].exc || []).length))
    .map(g => ({
      id: g.id,
      l: g.l,
      ic: g.ic,
      inc: [...f[g.id].inc],
      exc: [...(f[g.id].exc || [])],
      range: f[g.id].range || null
    }));
/** the criteria as their lines read them */
export const critSet = (X: Needs, R: Writer) => ({
  crit: critOf(X, R.fields),
  kg: R.kg,
  kgl: R.kgl,
  kgf: R.kgf,
  kgo: R.kgo
});

/** one edit of the rows: a value or a keyword removed or added (a new group past the last), a group taken from the offer or removed */
export function editRead(
  X: Needs,
  R: Writer,
  a: {
    del?: [string, string];
    add?: [string, string[]];
    kwdel?: [number, string];
    kwadd?: [number, string[]];
    offer?: number;
    gdel?: number;
  }
) {
  const f = R.fields,
    slot = (id: string) => {
      f[id] ||= { inc: [], exc: [], range: null };
      return f[id];
    },
    gs = () =>
      (Array.isArray(R.kg) && R.kg.length ? R.kg : f.key?.inc.length ? [f.key.inc.slice()] : []).map(g => g.slice());
  const L = O01SRL,
    apply = (st: KwState) => {
      L.norm(st);
      R.kg = st.kg;
      R.kgl = st.kgl;
      R.kgf = st.kgf;
      R.kgo = st.kgo;
      if (R.kg.length) {
        const k = slot("key");
        k.inc = [...new Set(R.kg.flat())];
        k.groups = R.kg;
        k.labels = R.kgl;
      } else delete f.key;
      if (f.key) {
        if (R.kgo.length) f.key.more = R.kgo;
        else delete f.key.more;
      }
    };
  const setKg = (kg: string[][]) => {
    const st = L.kst(critSet(X, R));
    st.kg = kg;
    apply(st);
  };
  if (a.del) {
    const [id, v] = a.del,
      c = f[id];
    if (!c) return;
    c.inc = c.inc.filter(x => x !== v);
    c.exc = (c.exc || []).filter(x => x !== v);
    if (!c.inc.length) c.range = null;
    if (id === "key") {
      R.kg = null;
      delete c.groups;
    }
    if (!c.inc.length && !c.exc.length) delete f[id];
  }
  if (a.add) {
    const [id, vs] = a.add,
      c = slot(id);
    vs.forEach(v => {
      if (!c.inc.some(x => x.toLowerCase() === v.toLowerCase())) c.inc.push(v);
    });
  }
  if (a.kwdel) {
    const kg = gs(),
      [i, v] = a.kwdel;
    if (kg[i]) kg[i] = kg[i].filter(w => w !== v);
    setKg(kg);
  }
  if (a.kwadd) {
    const kg = gs(),
      [i, vs] = a.kwadd;
    kg[i] = [...(kg[i] || []), ...vs];
    setKg(kg);
  }
  if (a.offer != null) apply(L.offer(L.kst(critSet(X, R)), a.offer));
  if (a.gdel != null) apply(L.gdel(L.kst(critSet(X, R)), a.gdel));
}
