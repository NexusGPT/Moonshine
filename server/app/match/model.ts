/* The feature row and the linear model of the match (lane match-server; moved from the ab-search tool: learn.mjs featuresOf for the
   APP features, learn5.mjs explain and its codes). The model is a file (model.json, written by the tool's `--rules7`): feature names,
   means, spreads, weights, intercept; no id and no word. Pure apart from reading the model file.
   APP features: per field t, s, o, c: W_hits (groups of today's keyword writer answer hit), W_bm25, X_bm25 (the job text and the title
   as words); len_<field> = log(1 + words); kind_employee; then the dated facts G1 (facts.ts). */

import type { FactCtx } from "./facts.ts";
import type { Index } from "./index.ts";
/** The linear model of model.json. */
export type Model = {
  name: string;
  trainedOn: string | null;
  names: string[];
  cols: Int32Array;
  w: number[];
  mean: number[];
  sd: number[];
  b0: number;
};
import fs from "node:fs";
import { searchToFields } from "../routes/v3/_ai-search-fields.ts";
import { FIELDS, scoreGroups } from "./index.ts";
import { G1, factsOf } from "./facts.ts";
import { textWords } from "./text.ts";

export const APP = [
  ...FIELDS.flatMap(f => [`W_hits_${f}`, `W_bm25_${f}`, `X_bm25_${f}`]),
  ...FIELDS.map(f => `len_${f}`),
  "kind_employee",
  ...G1
];
export const MODEL_FILE = new URL("./model.json", import.meta.url);

/** The writer's stored answer (raw `{ output: {...} }` or the search itself) -> its required groups, by the app's own mapper. */
export function groupsOfSpec(spec: unknown) {
  if (!spec || typeof spec !== "object") return [];
  const inner = "output" in spec ? spec.output : null;
  const o = inner && typeof inner === "object" ? inner : spec;
  const key = searchToFields(o).key ?? {};
  return (Array.isArray(key.groups) ? key.groups : [])
    .map(g => g.filter(w => typeof w === "string" && w.trim()))
    .filter(g => g.length);
}

/** The feature matrix of one need over every person: Float32Array(n * APP.length). need = { id, at, company, title, text, spec }. */
export function featureMatrix(
  I: Index,
  ctx: FactCtx,
  need: {
    id: string | null;
    at: string | number | Date;
    company?: string | null;
    title?: string | null;
    text?: string | null;
    spec?: unknown;
  }
) {
  const n = I.n,
    D = APP.length,
    X = new Float32Array(n * D);
  const W = groupsOfSpec(need.spec),
    words = textWords(`${need.text ?? ""} . ${need.title ?? ""}`),
    T = words.map(w => [w]);
  FIELDS.forEach((f, fi) => {
    const one = { t: 0, s: 0, o: 0, c: 0, [f]: 1 };
    const cols: [string[][], "count" | "bm25f"][] = [
      [W, "count"],
      [W, "bm25f"],
      [T, "bm25f"]
    ];
    cols.forEach(([groups, mode], k) => {
      if (!groups.length) return;
      const s = scoreGroups(I, groups, one, mode);
      for (let i = 0; i < n; i++) X[i * D + fi * 3 + k] = s[i];
    });
    for (let i = 0; i < n; i++) X[i * D + 12 + fi] = Math.log1p(I.F[f].len[i]);
  });
  const g = factsOf(ctx, need),
    k = G1.length;
  for (let i = 0; i < n; i++) {
    X[i * D + 16] = I.kind[i];
    for (let c = 0; c < k; c++) X[i * D + 17 + c] = g[i * k + c];
  }
  return X;
}

/** Reads and checks a model file: every feature it names is one this module computes, in any order. */
export function loadModel(file = MODEL_FILE) {
  const m = JSON.parse(fs.readFileSync(file, "utf8")),
    names: string[] = (m.features ?? []).map((x: { name: string }) => x.name),
    L = m.model ?? {};
  const unknown = names.filter((x: string) => !APP.includes(x));
  if (unknown.length) throw new Error(`the model names ${unknown.length} feature(s) this module does not compute`);
  if (![L.weights, L.means, L.spreads].every(a => Array.isArray(a) && a.length === names.length))
    throw new Error("the model's weights, means and spreads do not match its features");
  return {
    name: m.arm ?? "model",
    trainedOn: m.learnedFrom ?? null,
    names,
    cols: Int32Array.from(names, x => APP.indexOf(x)),
    w: L.weights,
    mean: L.means,
    sd: L.spreads.map((s: number) => s || 1),
    b0: L.intercept ?? 0
  };
}

/** The score of every person (the model's logit). */
export function predictAll(M: Model, X: Float32Array, n: number) {
  const D = APP.length,
    s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let z = M.b0;
    for (let j = 0; j < M.cols.length; j++) z += (M.w[j] * (X[i * D + M.cols[j]] - M.mean[j])) / M.sd[j];
    s[i] = z;
  }
  return s;
}

export const CODES = ["action_recent", "proposed_before", "same_company", "title_match", "skills_match", "employee"];
const codeOf = (name: string) =>
  /^act/.test(name)
    ? "action_recent"
    : /^prop/.test(name)
      ? "proposed_before"
      : name === "same_company"
        ? "same_company"
        : name === "employee" || name === "kind_employee"
          ? "employee"
          : /_t$/.test(name) && /^(W|X)_/.test(name)
            ? "title_match"
            : /^(W|X)_(hits|bm25)_[soc]$/.test(name)
              ? "skills_match"
              : null;
/** True when the person has the fact a code names. */
function present(code: string, row: ArrayLike<number>) {
  const v = (n: string) => row[APP.indexOf(n)];
  if (code === "action_recent") return v("act365") > 0;
  if (code === "proposed_before") return v("prop_before") > 0;
  if (code === "same_company") return v("same_company") > 0;
  if (code === "employee") return v("employee") > 0;
  if (code === "title_match") return ["W_hits_t", "W_bm25_t", "X_bm25_t"].some(n => v(n) > 0);
  if (code === "skills_match")
    return ["s", "o", "c"].some(f => ["W_hits_", "W_bm25_", "X_bm25_"].some(p => v(p + f) > 0));
  return false;
}
/** Up to three codes that pushed this person up most (w * (x - mean) / sd summed per code), only facts the person has. */
export function reasonsOf(M: Model, row: ArrayLike<number>) {
  const by = new Map();
  M.names.forEach((name, j) => {
    const c = codeOf(name);
    if (c) by.set(c, (by.get(c) ?? 0) + (M.w[j] * (row[M.cols[j]] - M.mean[j])) / M.sd[j]);
  });
  return [...by]
    .filter(([c, v]) => v > 1e-9 && present(c, row))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c);
}
