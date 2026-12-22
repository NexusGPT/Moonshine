/* One need against the kept index (lane match-server): every person scored by the model, the filters of the request, the best first.
   Pure: no I/O. need = { id, at, company, title, text, spec }; filters = { withCv, kind ("candidate" | "consultant" | null), exceptIds, limit }.
   Returns { total (people left after the filters), people: [{ id, rank, hasCv, reasons }] } in rank order (equal scores: the person id). */

/** @import { Index } from "./index.mjs" */
/** @import { FactCtx } from "./facts.mjs" */
/** @import { Model } from "./model.mjs" */
import { featureMatrix, predictAll, reasonsOf, APP } from "./model.mjs";

/** @param {{ I: Index, ctx: FactCtx, withCv: Set<number> }} index @param {Model} M @param {Parameters<typeof featureMatrix>[2]} need
    @param {{ withCv?: boolean, kind?: "candidate" | "consultant" | null, exceptIds?: string[], limit?: number }} [filters] */
export function matchNeed(index, M, need, { withCv = false, kind = null, exceptIds = [], limit = 50 } = {}) {
  const { I, ctx } = index,
    n = I.n,
    X = featureMatrix(I, ctx, need),
    s = predictAll(M, X, n);
  const except = new Set(exceptIds),
    want = kind === "candidate" ? 0 : kind === "consultant" ? 1 : null,
    keep = [];
  for (let i = 0; i < n; i++) {
    if (withCv && !index.withCv.has(i)) continue;
    if (want !== null && I.kind[i] !== want) continue;
    if (except.has(I.ids[i])) continue;
    keep.push(i);
  }
  keep.sort((a, b) => s[b] - s[a] || (I.ids[a] < I.ids[b] ? -1 : I.ids[a] > I.ids[b] ? 1 : 0));
  const D = APP.length;
  return {
    total: keep.length,
    people: keep.slice(0, limit).map((i, k) => ({
      id: I.ids[i],
      rank: k + 1,
      hasCv: index.withCv.has(i),
      reasons: reasonsOf(M, X.subarray(i * D, (i + 1) * D))
    }))
  };
}
