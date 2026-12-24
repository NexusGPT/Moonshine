/* The arithmetic of the calibration (engine.ts): a seeded random, the fit of the weights to the answers, and how sure they are. No library. */
import type { Term, Weights } from "./types.ts";

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(r: () => number) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}
export const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export const sig = (z: number) => 1 / (1 + Math.exp(-z));

/** the chance of each row of X under t */
function probs(X: number[][], t: number[]) {
  const u = X.map(x => dot(x, t)),
    m = Math.max(...u),
    e = u.map(v => Math.exp(v - m)),
    s = sum(e);
  return e.map(v => v / s);
}
export const loglik = (terms: Term[], t: number[]) =>
  terms.reduce((s, T) => s + T.w * Math.log(Math.max(probs(T.X, t)[T.c], 1e-300)), 0);

/** the t >= 0 that explains the choices best while it stays near t0; `zero` holds one criterion at 0 */
export function fit(terms: Term[], t0: number[], L: number, zero = -1) {
  const k = t0.length,
    t = t0.map((v, c) => (c === zero ? 0 : v)),
    step = 1 / terms.reduce((s, T) => s + (T.w * k) / 4, L);
  for (let it = 0; it < 200000; it++) {
    const g = t.map((v, c) => -L * (v - t0[c]));
    for (const T of terms) {
      const p = probs(T.X, t);
      for (let c = 0; c < k; c++) {
        let m = 0;
        for (let j = 0; j < T.X.length; j++) m += p[j] * T.X[j][c];
        g[c] += T.w * (T.X[T.c][c] - m);
      }
    }
    let move = 0;
    for (let c = 0; c < k; c++) {
      if (c === zero) continue;
      const next = Math.max(0, t[c] + step * g[c]);
      move = Math.max(move, Math.abs(next - t[c]));
      t[c] = next;
    }
    if (move < 1e-12) break;
  }
  return t;
}
/** what the choices tell about each criterion and each two of them, with L on the diagonal */
export function info(terms: Term[], t: number[], L: number) {
  const k = t.length,
    H = t.map((_, i) => t.map((__, j) => (i === j ? L : 0)));
  for (const T of terms) {
    const p = probs(T.X, t),
      m = t.map((_, c) => T.X.reduce((s, x, j) => s + p[j] * x[c], 0));
    T.X.forEach((x, j) => {
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) H[a][b] += T.w * p[j] * (x[a] - m[a]) * (x[b] - m[b]);
    });
  }
  return H;
}
export function inverse(A: number[][]) {
  const n = A.length,
    M = A.map((r, i) => r.concat(A.map((_, j) => (i === j ? 1 : 0))));
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    const d = M[i][i];
    for (let j = 0; j < 2 * n; j++) M[i][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = M[r][i];
      for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[i][j];
    }
  }
  return M.map(r => r.slice(n));
}
function cholesky(A: number[][]) {
  const out = A.map(() => A.map(() => 0));
  for (let i = 0; i < A.length; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let q = 0; q < j; q++) s -= out[i][q] * out[j][q];
      out[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / out[j][j];
    }
  return out;
}
/** whole numbers that add up to `total`: the largest remainders take what rounding down left */
export function share(raw: number[], total: number) {
  const out = raw.map(Math.floor);
  let rest = total - sum(out);
  const byRest = raw.map((v, i): [number, number] => [v - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of byRest) {
    if (rest <= 0) break;
    out[i]++;
    rest--;
  }
  return out;
}
/** t as whole percents that add up to 100, the last one takes the rest */
export function toWeights(t: number[], ids: string[]): Weights {
  const s = sum(t),
    exact = t.map(v => (s > 0 ? (100 * v) / s : 100 / t.length)),
    head = exact.slice(0, -1).map(Math.round),
    last = 100 - sum(head),
    out = last < 0 ? share(exact, 100) : [...head, last];
  return Object.fromEntries(ids.map((id, i) => [id, out[i]]));
}
function at(sorted: number[], q: number) {
  const i = (sorted.length - 1) * q,
    lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
}
/** the middle 80 percent of each weight, of 500 seeded draws around t with the spread the answers leave */
export function bands(t: number[], H: number[][], seed: number) {
  const C = cholesky(inverse(H)),
    r = rng(seed * 104729 + 1),
    draws: number[][] = t.map(() => []);
  for (let n = 0; n < 500; n++) {
    const z = t.map(() => normal(r)),
      tt = t.map((v, i) =>
        Math.max(
          0,
          C[i].slice(0, i + 1).reduce((s, c, j) => s + c * z[j], v)
        )
      ),
      s = sum(tt);
    tt.forEach((v, i) => {
      draws[i].push(s > 0 ? (100 * v) / s : 100 / t.length);
    });
  }
  return draws.map((d): [number, number] => {
    d.sort((a, b) => a - b);
    return [Math.round(at(d, 0.1)), Math.round(at(d, 0.9))];
  });
}
/** how far two rows of figures move together: -1 to 1 */
export function together(a: number[], b: number[]) {
  const ma = sum(a) / a.length,
    mb = sum(b) / b.length,
    saa = sum(a.map(v => (v - ma) ** 2)),
    sbb = sum(b.map(v => (v - mb) ** 2));
  return saa > 0 && sbb > 0 ? sum(a.map((v, i) => (v - ma) * (b[i] - mb))) / Math.sqrt(saa * sbb) : 0;
}
