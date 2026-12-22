/* The dated facts of a person for a need (lane match-server; moved from the ab-search tool, facts4.mjs G1). Only rows dated STRICTLY
   before the need's date D count; the need's own proposals never count. Dates, ids, kinds and counts only. Pure: no I/O.
     existed, age_log, act90, act365, act_days_log (3650 days when none), prop_before, prop365, prop_days_log, same_company, employee. */

export const G1 = [
  "existed",
  "age_log",
  "act90",
  "act365",
  "act_days_log",
  "prop_before",
  "prop365",
  "prop_days_log",
  "same_company",
  "employee"
];
const DAY = 86400000,
  NONE = 3650;
export const ms = (/** @type {string | number | Date | null | undefined} */ v) =>
  v === null || v === undefined || v === "" ? NaN : new Date(v).getTime();

/** The dated rows by person: people [{ id, created }], actions [{ person, at }], proposals [{ person, need, at, company }]. */
/** The dated context of every person (contextOf).
    @typedef {{ n: number, kind: Uint8Array, created: Float64Array, acts: Map<number, number[]>, props: Map<number, { t: number, need: string | null, company: string | null }[]> }} FactCtx */

/** @param {string[]} ids @param {{ id: string, created?: string | null }[]} people @param {{ person: string, at: string | null }[]} actions
    @param {{ person: string, need: string | null, at: string | null, company?: string | null }[]} proposals @returns {FactCtx} */
export function contextOf(ids, people, actions, proposals) {
  const pos = new Map(ids.map((id, i) => [id, i])),
    n = ids.length,
    P = new Map(people.map(p => [p.id, p]));
  /** @type {FactCtx} */
  const ctx = {
    n,
    kind: Uint8Array.from(ids, id => (id.startsWith("resource:") ? 1 : 0)),
    created: Float64Array.from(ids, id => ms(P.get(id)?.created)),
    acts: new Map(),
    props: new Map()
  };
  for (const a of actions) {
    const i = pos.get(a.person),
      t = ms(a.at);
    if (i === undefined || Number.isNaN(t)) continue;
    const list = ctx.acts.get(i) ?? [];
    ctx.acts.set(i, list);
    list.push(t);
  }
  for (const l of ctx.acts.values()) l.sort((x, y) => x - y);
  for (const p of proposals) {
    const i = pos.get(p.person),
      t = ms(p.at);
    if (i === undefined || Number.isNaN(t)) continue;
    const list = ctx.props.get(i) ?? [];
    ctx.props.set(i, list);
    list.push({ t, need: p.need, company: p.company ?? null });
  }
  for (const l of ctx.props.values()) l.sort((x, y) => x.t - y.t);
  return ctx;
}

/** G1 of one need over every person: Float32Array(n * 10). need = { id (or null), at, company }. */
/** @param {FactCtx} ctx @param {{ id: string | null, at: string | number | Date, company?: string | null }} need */
export function factsOf(ctx, need) {
  const n = ctx.n,
    D = ms(need.at),
    k = G1.length,
    g = new Float32Array(n * k),
    none = Math.log1p(NONE);
  for (let i = 0; i < n; i++) {
    const o = i * k,
      c = ctx.created[i];
    if (c < D) {
      g[o] = 1;
      g[o + 1] = Math.log1p((D - c) / DAY);
    }
    g[o + 4] = none;
    g[o + 7] = none;
    g[o + 9] = ctx.kind[i];
  }
  for (const [i, l] of ctx.acts) {
    const o = i * k;
    let last = NaN;
    for (const t of l) {
      if (!(t < D)) break;
      if (t >= D - 90 * DAY) g[o + 2]++;
      if (t >= D - 365 * DAY) g[o + 3]++;
      last = t;
    }
    if (!Number.isNaN(last)) g[o + 4] = Math.log1p(Math.min(NONE, (D - last) / DAY));
  }
  for (const [i, l] of ctx.props) {
    const o = i * k;
    let last = NaN;
    for (const p of l) {
      if (!(p.t < D)) break;
      if (need.id && p.need === need.id) continue;
      g[o + 5]++;
      if (p.t >= D - 365 * DAY) g[o + 6]++;
      if (need.company && p.company === need.company) g[o + 8] = 1;
      last = p.t;
    }
    if (!Number.isNaN(last)) g[o + 7] = Math.log1p(Math.min(NONE, (D - last) / DAY));
  }
  return g;
}
