/*
 * Moonshine calibration engine (ENGINE.md parts 1 to 10, changes C1 to C9). Plain rules, no library.
 *
 * THE FORMULA IN PLAIN WORDS
 * - Each person has a mix x: the judge's 0..10 score on each criterion, divided by 10.
 * - The value of a person is u = sum of t(c) * x(c). The weights are w(c) = t(c) / sum of t,
 *   and the sum of t says how decisive the recruiter is. Every t(c) stays 0 or more.
 * - The chance he picks person i out of a set S is exp(u(i)) / sum over j in S of exp(u(j)).
 *   For a pair this is 1 / (1 + exp(-(t . d))) with d = x(A) - x(B): only the DIFFERENCE of the
 *   two mixes matters, so no criterion has to be isolated.
 * - After every answer, ALL answers are fitted again: find t >= 0 that makes largest
 *   sum over choices of (weight of the choice) * log P(the choice he made)  -  L/2 * sum (t(c) - t0(c))^2,
 *   with t0 = b0 * start weights (b0 = 6, L = 1). Solved by repeated steps
 *   t <- max(0, t + step * gradient), gradient(c) = sum (chosen - P) * x(c) - L * (t(c) - t0(c)).
 * - Shown weights: round(100 * t / sum t), the last one takes the rest (sum 100).
 * - How sure: H = sum of P(1-P) d d' (the spread of the mixes under P, for sets) + L on the diagonal;
 *   500 seeded draws of t around the fit with spread H^-1; the band is the middle 80 percent.
 * - Next set: the allowed set (a real trade-off, never a person shown before) with the largest
 *   gain P(1-P) d' H^-1 d, summed over its pairs.
 * - Quality bar: 100 * (1 - mean band half-width now / the same with no answer), never under 0. No round limit.
 * - Elo: the classic one-step update t <- t + K (result - P) d is one step of the same formula;
 *   it is given as "push" for display only (K = 4 points per unit of score difference on 0..1).
 */
import { APPBRAND } from "./words.js";

/** @typedef {{ [id: string]: number }} CalibWeights  a number for each criterion id */
/** @typedef {{ [id: string]: [number, number] }} CalibBands  the middle 80 percent of each weight */
/** @typedef {{ id: string, name: string, w0: number, w?: number, check?: boolean, fromMust?: boolean, isNew?: boolean, saidDone?: string }} CalibCriterion */
/** @typedef {{ id: string, name: string }} CalibMust */
/** @typedef {{ id: string, scores: CalibWeights, musts?: { [mustId: string]: boolean } }} CalibPerson  a person as the engine reads it */
/** @typedef {{ ids?: string[], best?: string, worst?: string, order?: string[], ties?: [string, string][], yes?: string[], no?: string[],
 *   equal?: boolean, cannotTell?: boolean, reasons?: string[], worstReasons?: string[], other?: string, noReason?: boolean }} CalibAnswer */
/** @typedef {{ X: number[][], c: number, w: number }} CalibTerm  one choice: the mixes shown, the index chosen, its weight */
/** @typedef {{ kind: string, side: string, words: string, criterion?: string }} CalibFlag */
/** @typedef {{ kind: string, side: string, words: string, criterion: string }} CalibReading  a flag about how a ticked criterion reads */
/** @typedef {{ b0: number, L: number, reasonWeight: number, seed: number, rounds: number, maxRounds: number, floor: number, K: number, draws: number, mustRounds: number[], randomSims: number }} CalibOptions */
/** @typedef {{ criteria: CalibCriterion[], musts?: CalibMust[], people: CalibPerson[], options?: Partial<CalibOptions> }} CalibConfig */
/** @typedef {{ agree: number, of: number }} CalibHit */
/** @typedef {{ value: number, word: string, gainOfLast: number }} CalibQuality */
/** @typedef {{ weights: CalibWeights, bands: CalibBands, sure: { [id: string]: string }, changed: { id: string, from: number, to: number, words: string }[],
 *   push: CalibWeights, flags: CalibFlag[], hitRate: CalibHit, round: number, rounds: number, canStopEarly: boolean, suggestMore: boolean, quality: CalibQuality }} CalibResult */
/** @typedef {{ ids: string[], gain?: number, differs: string[], withMustDoubt: boolean, held?: boolean }} CalibSet */
/** @typedef {{ a: CalibAnswer, shown: { [id: string]: CalibWeights }, before: CalibWeights, after: CalibWeights }} CalibRecord */
/** @typedef {{ id: string, text: string } & (
 *   { kind: "weight", detail: { criterion: string, from: number, to: number } }
 *   | { kind: "must", detail: { must: string, times: number } }
 *   | { kind: "reading", detail: { criterion: string, times: number } }
 *   | { kind: "unused", detail: { criterion: string } }
 *   | { kind: "new", detail: { reason: string, times: number } }
 *   | { kind: "said-done", detail: { said: string, done: string } }
 * )} CalibProposal */
/** @typedef {{ kind: string, text: string, detail?: { a: string, b: string, corr: number } }} CalibCheck */
/** @typedef {{ before: CalibWeights, after: CalibWeights, bands: CalibBands, sure: { [id: string]: string }, hitRate: CalibHit, quality: CalibQuality,
 *   suggestMore: boolean, proposals: CalibProposal[], checks: CalibCheck[] }} CalibSummary */
/** @typedef {{ size?: number, id?: string, ids?: string[], answer?: number }} CalibErrorDetail */
/** @typedef {{ round: number, rounds: number, maxRounds: number, shown: string[], answers: CalibRecord[], weights: CalibWeights, bands: CalibBands,
 *   sure: { [id: string]: string }, hitRate: CalibHit, canStopEarly: boolean, suggestMore: boolean, quality: CalibQuality, poolLeft: number }} CalibState */
/** @typedef {{
 *   nextSet(size?: number, o?: { hold?: boolean, from?: string[], mustDoubt?: boolean, another?: boolean }): CalibSet | null,
 *   answer(a: CalibAnswer): CalibResult,
 *   undo(): CalibResult,
 *   release(ids?: string | string[] | null): { held: string[][], shown: string[] },
 *   preview(a: CalibAnswer): CalibResult,
 *   state(): CalibState,
 *   summary(): CalibSummary,
 *   apply(accepted?: string[]): { weights: CalibWeights, musts: CalibMust[], criteria: CalibCriterion[] },
 *   _internal: { fit: (terms: CalibTerm[], t0: number[], L: number, zero?: number) => number[], terms: (list: CalibAnswer[], noReasons?: boolean) => CalibTerm[],
 *     t0: number[], X: (id: string) => number[], fixedPairs: [string, string][] },
 *   replayRefused?: { a: string, b: string, code: string }[]
 * }} CalibSession */
/** @typedef {{
 *   create(cfg: CalibConfig): CalibSession,
 *   score(person: { scores?: CalibWeights }, weights: CalibWeights): number,
 *   rank<P extends { id: string, scores?: CalibWeights }>(people: P[], weights: CalibWeights): P[],
 *   words(result: { changed?: { words: string }[], flags?: { words: string }[] }): string[],
 *   CalibError: new (code: string, message: string, detail?: CalibErrorDetail) => Error & { code: string, detail: CalibErrorDetail },
 *   version: string
 * }} CalibEngineApi */

/** @type {CalibEngineApi} */
let engine;
export { engine as CalibEngine };

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    /* the product's name of the settings (ui/words.js), in the words a person reads; the product's own name where no page set one */
    const PN = () => (APPBRAND && APPBRAND.name) || "Moonshine";

    function rng(/** @type {number} */ seed) {
      let a = seed >>> 0 || 1;
      return function () {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function normal(/** @type {() => number} */ r) {
      let u = 0;
      while (u === 0) u = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
    }
    function dot(/** @type {number[]} */ a, /** @type {number[]} */ b) {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i] * b[i];
      return s;
    }
    function sig(/** @type {number} */ z) {
      return 1 / (1 + Math.exp(-z));
    }
    function round1(/** @type {number} */ v) {
      return Math.round(v * 10) / 10;
    }

    // softmax probabilities of the rows of X under t
    function probs(/** @type {number[][]} */ X, /** @type {number[]} */ t) {
      const u = X.map(x => dot(x, t));
      const m = Math.max.apply(null, u);
      const e = u.map(v => Math.exp(v - m));
      const s = e.reduce((a, b) => a + b, 0);
      return e.map(v => v / s);
    }
    // a term: { X: [mix, ...], c: index chosen, w: weight of the choice }
    function loglik(/** @type {CalibTerm[]} */ terms, /** @type {number[]} */ t) {
      let s = 0;
      for (const T of terms) {
        const p = probs(T.X, t);
        s += T.w * Math.log(Math.max(p[T.c], 1e-300));
      }
      return s;
    }
    /**
     * @param {CalibTerm[]} terms
     * @param {number[]} t0
     * @param {number} L
     * @param {number} [zero]
     */
    function fit(terms, t0, L, zero) {
      const k = t0.length;
      const t = t0.slice();
      if (zero != null) t[zero] = 0;
      let lip = L;
      for (const T of terms) lip += (T.w * k) / 4;
      const step = 1 / lip;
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
          const nv = Math.max(0, t[c] + step * g[c]);
          move = Math.max(move, Math.abs(nv - t[c]));
          t[c] = nv;
        }
        if (move < 1e-12) break;
      }
      return t;
    }
    function info(/** @type {CalibTerm[]} */ terms, /** @type {number[]} */ t, /** @type {number} */ L) {
      const k = t.length;
      /** @type {number[][]} */
      const H = [];
      for (let i = 0; i < k; i++) {
        H.push(new Array(k).fill(0));
        H[i][i] = L;
      }
      for (const T of terms) {
        const p = probs(T.X, t);
        const m = new Array(k).fill(0);
        T.X.forEach((x, j) => {
          for (let c = 0; c < k; c++) m[c] += p[j] * x[c];
        });
        T.X.forEach((x, j) => {
          for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) H[a][b] += T.w * p[j] * (x[a] - m[a]) * (x[b] - m[b]);
        });
      }
      return H;
    }
    function inverse(/** @type {number[][]} */ A) {
      const n = A.length;
      const M = A.map((r, i) => r.concat(A.map((_, j) => (i === j ? 1 : 0))));
      for (let i = 0; i < n; i++) {
        let piv = i;
        for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
        const tmp = M[i];
        M[i] = M[piv];
        M[piv] = tmp;
        const d = M[i][i];
        for (let j = 0; j < 2 * n; j++) M[i][j] /= d;
        for (let r = 0; r < n; r++)
          if (r !== i) {
            const f = M[r][i];
            for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[i][j];
          }
      }
      return M.map(r => r.slice(n));
    }
    function cholesky(/** @type {number[][]} */ A) {
      const n = A.length;
      const Lw = A.map(() => new Array(n).fill(0));
      for (let i = 0; i < n; i++)
        for (let j = 0; j <= i; j++) {
          let s = A[i][j];
          for (let q = 0; q < j; q++) s -= Lw[i][q] * Lw[j][q];
          Lw[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / Lw[j][j];
        }
      return Lw;
    }
    function toWeights(/** @type {number[]} */ t, /** @type {string[]} */ ids) {
      const s = t.reduce((a, b) => a + b, 0);
      /** @type {CalibWeights} */
      const out = {};
      if (!(s > 0)) {
        ids.forEach((id, i) => {
          out[id] =
            i === ids.length - 1 ? 100 - Math.round(100 / ids.length) * (ids.length - 1) : Math.round(100 / ids.length);
        });
        return out;
      }
      let used = 0;
      ids.forEach((id, i) => {
        if (i < ids.length - 1) {
          out[id] = Math.round((100 * t[i]) / s);
          used += out[id];
        } else out[id] = 100 - used;
      });
      if (out[ids[ids.length - 1]] < 0) {
        // rare: fall back to largest remainder
        const raw = t.map(v => (100 * v) / s);
        const fl = raw.map(Math.floor);
        let rest = 100 - fl.reduce((a, b) => a + b, 0);
        raw
          .map((v, i) => [v - fl[i], i])
          .sort((a, b) => b[0] - a[0])
          .forEach(([, i]) => {
            if (rest > 0) {
              fl[i]++;
              rest--;
            }
          });
        ids.forEach((id, i) => {
          out[id] = fl[i];
        });
      }
      return out;
    }
    function sureWord(/** @type {[number, number]} */ band) {
      const h = (band[1] - band[0]) / 2;
      return h <= 5 ? "sure" : h <= 10 ? "fairly sure" : "not sure yet";
    }
    function pct(/** @type {number[]} */ sorted, /** @type {number} */ q) {
      const i = (sorted.length - 1) * q;
      const lo = Math.floor(i);
      const hi = Math.ceil(i);
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
    }

    /** @type {CalibEngineApi["score"]} */
    function score(person, weights) {
      let s = 0,
        w = 0;
      for (const c in weights) {
        s += weights[c] * ((person.scores && person.scores[c]) || 0);
        w += weights[c];
      }
      return w > 0 ? round1((10 * s) / w) : 0;
    }
    /** @type {CalibEngineApi["rank"]} */
    function rank(people, weights) {
      return people
        .slice()
        .sort((a, b) => score(b, weights) - score(a, weights) || (a.id > b.id ? 1 : a.id < b.id ? -1 : 0));
    }
    // the engine's own error: a plain sentence and a code per kind of refused input.
    // codes: "unknown-person", "not-in-set", "bad-size", "pair-again". Nothing of the session changes when it is thrown.
    class CalibError extends Error {
      constructor(
        /** @type {string} */ code,
        /** @type {string} */ message,
        /** @type {CalibErrorDetail | undefined} */ detail
      ) {
        super(message);
        this.name = "CalibError";
        this.code = code;
        this.detail = detail || {};
      }
    }
    /** @type {CalibEngineApi["words"]} */
    function words(result) {
      const out = (result.changed || []).map(c => c.words).concat((result.flags || []).map(f => f.words));
      return out.length ? out : ["Nothing moved: this answer agrees with the weights you have."];
    }

    /** @type {CalibEngineApi["create"]} */
    function create(cfg) {
      const opt = Object.assign(
        {
          b0: 6,
          L: 1,
          reasonWeight: 0.5,
          seed: 1,
          rounds: 10,
          maxRounds: 20,
          floor: 25,
          K: 4,
          draws: 500,
          mustRounds: [2, 5],
          randomSims: 100
        },
        cfg.options || {}
      );
      const criteria = cfg.criteria;
      const cids = criteria.map(c => c.id);
      const k = cids.length;
      const musts = cfg.musts || [];
      const people = cfg.people;
      /** @type {{ [id: string]: CalibPerson }} */
      const byId = {};
      people.forEach(p => {
        byId[p.id] = p;
      });
      const X = (/** @type {string} */ id) => cids.map(c => (byId[id].scores[c] || 0) / 10);
      /** @type {CalibWeights} */
      const w0 = {};
      criteria.forEach(c => {
        w0[c.id] = c.w0;
      });
      const wsum = criteria.reduce((a, c) => a + c.w0, 0);
      const t0 = criteria.map(c => (opt.b0 * c.w0) / wsum);
      const cname = (/** @type {string} */ id) => {
        const c = criteria.find(q => q.id === id);
        return c ? c.name : id;
      };
      const hasAll = (/** @type {string} */ id) => musts.every(m => !byId[id].musts || byId[id].musts[m.id] !== false);
      const missOne = (/** @type {string} */ id) =>
        musts.filter(m => byId[id].musts && byId[id].musts[m.id] === false).length === 1;
      /** @type {CalibRecord[]} */
      const answers = [];
      /** @type {(string[] & { _gain?: number, _doubt?: boolean, _hold?: boolean })[]} */
      let held = [];
      /** @type {string[]} */
      const passed = []; // held: sets handed out by nextSet, not yet answered or released
      // fixed set of 30 pairs for the stop test (C4)
      const fixedPairs = (function () {
        const r = rng(opt.seed * 7919 + 13);
        /** @type {[string, string][]} */
        const out = [];
        let guard = 0;
        while (out.length < 30 && guard++ < 5000 && people.length > 1) {
          const a = people[Math.floor(r() * people.length)].id,
            b = people[Math.floor(r() * people.length)].id;
          if (a !== b && tradeOff(X(a), X(b))) out.push([a, b]);
        }
        return out;
      })();

      function tradeOff(/** @type {number[]} */ a, /** @type {number[]} */ b) {
        let up = false,
          down = false;
        for (let c = 0; c < a.length; c++) {
          if (a[c] > b[c]) up = true;
          if (a[c] < b[c]) down = true;
        }
        return up && down;
      }
      function norm(/** @type {string | undefined} */ s) {
        return String(s || "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
      }

      // turn one answer into terms (part 3, C2, C6)
      function termsOf(/** @type {CalibAnswer | null | undefined} */ a) {
        /** @type {{ choice: CalibTerm[], reason: CalibTerm[], flags: CalibReading[], pairs: [string, string][], others: string[], ticks: string[] }} */
        const out = { choice: [], reason: [], flags: [], pairs: [], others: [], ticks: [] };
        if (!a || a.cannotTell) return out;
        const ticks = (a.reasons || []).filter(r => cids.indexOf(r) >= 0);
        const wTicks = (a.worstReasons || []).filter(r => cids.indexOf(r) >= 0);
        const others = (a.reasons || [])
          .filter(r => cids.indexOf(r) < 0)
          .map(norm)
          .filter(Boolean);
        if (norm(a.other)) others.push(norm(a.other));
        out.others = others;
        out.ticks = ticks.concat(wTicks);
        const mult = others.length ? 0.5 : 1;
        /** @type {[string[], number, number, boolean][]} */
        const raw = []; // [ids list, chosen index, weight, negate]
        /** @type {[string, string][]} */
        let pairs = []; // (winner, loser)
        /** @type {[string, string][]} */
        let wPairs = []; // (other, worst): for the reasons against the worst person
        if (a.yes || a.no) {
          (a.yes || []).forEach(y =>
            (a.no || []).forEach(n => {
              raw.push([[y, n], 0, mult, false]);
              pairs.push([y, n]);
            })
          );
        } else if (a.equal) {
          const ids = a.ids || [];
          for (let i = 0; i < ids.length; i++)
            for (let j = i + 1; j < ids.length; j++) {
              raw.push([[ids[i], ids[j]], 0, 0.5 * mult, false]);
              raw.push([[ids[i], ids[j]], 1, 0.5 * mult, false]);
            }
        } else if (a.order) {
          // ties: people of a tie are neighbours; every order of each tied group counts, with equal shares (half each side for two)
          const groups = groupsOf(a.order, a.ties);
          /** @type {string[][]} */
          let orders = [[]];
          groups.forEach(g => {
            /** @type {string[][]} */
            const next = [];
            perms(g).forEach(p => orders.forEach(o => next.push(o.concat(p))));
            orders = next;
          });
          orders.forEach(ord => {
            const rest = ord.slice();
            while (rest.length > 1) {
              raw.push([rest.slice(), 0, mult / orders.length, false]);
              rest.shift();
            }
          });
          const top = groups[0],
            bottom = groups[groups.length - 1],
            order = a.order;
          if (groups.length > 1) {
            top.forEach(w => order.filter(l => top.indexOf(l) < 0).forEach(l => pairs.push([w, l])));
            bottom.forEach(w => order.filter(o => bottom.indexOf(o) < 0).forEach(o => wPairs.push([o, w])));
          }
        } else if (a.best != null) {
          const bids = a.ids || [],
            best = a.best,
            worst = a.worst;
          raw.push([bids.slice(), bids.indexOf(best), mult, false]);
          bids.filter(i => i !== best).forEach(l => pairs.push([best, l]));
          if (worst != null && bids.length > 2) {
            const rest = bids.filter(i => i !== best);
            raw.push([rest, rest.indexOf(worst), mult, true]);
          }
          if (worst != null) bids.filter(i => i !== worst).forEach(o => wPairs.push([o, worst]));
        }
        out.pairs = pairs;
        /** @type {boolean[]} */
        const drop = new Array(k).fill(false);
        // a tick is consistent when the side it explains is strictly higher on it than every person of the other side
        const tick = (
          /** @type {string} */ r,
          /** @type {[string, string][]} */ prs,
          /** @type {boolean} */ worstSide
        ) => {
          const c = cids.indexOf(r);
          if (!prs.length) return;
          const contra = prs.some(([wn, ls]) => byId[wn].scores[r] <= byId[ls].scores[r]);
          if (contra) {
            drop[c] = true;
            out.flags.push({
              kind: "reading",
              criterion: r,
              side: worstSide ? "worst" : "best",
              words: worstSide
                ? "You ticked " +
                  cname(r) +
                  " against the last person, but " +
                  PN() +
                  " scored that person higher or equal on it than another person."
                : "You ticked " + cname(r) + ", but " + PN() + " scored the other person higher or equal on it."
            });
          } else {
            prs.forEach(([wn, ls]) => {
              const xw = new Array(k).fill(0),
                xl = new Array(k).fill(0);
              xw[c] = X(wn)[c];
              xl[c] = X(ls)[c];
              out.reason.push({ X: [xw, xl], c: 0, w: opt.reasonWeight / prs.length });
            });
          }
        };
        ticks.forEach(r => tick(r, pairs, false));
        wTicks.forEach(r => tick(r, wPairs, true));
        raw.forEach(([ids, ci, w, neg]) => {
          const M = ids.map(id => X(id).map((v, c) => (drop[c] ? 0 : neg ? -v : v)));
          out.choice.push({ X: M, c: ci, w: w });
        });
        return out;
      }
      function groupsOf(/** @type {string[]} */ order, /** @type {[string, string][] | undefined} */ ties) {
        /** @type {{ [id: string]: string }} */
        const root = {};
        order.forEach(id => {
          root[id] = id;
        });
        /** @type {(x: string) => string} */
        const find = x => (root[x] === x ? x : (root[x] = find(root[x])));
        (ties || []).forEach(([p, q]) => {
          if (p in root && q in root) root[find(p)] = find(q);
        });
        /** @type {string[][]} */
        const groups = [];
        order.forEach((id, i) => {
          if (i && find(id) === find(order[i - 1])) groups[groups.length - 1].push(id);
          else groups.push([id]);
        });
        return groups;
      }
      function perms(/** @type {string[]} */ arr) {
        if (arr.length < 2) return [arr.slice()];
        /** @type {string[][]} */
        const out = [];
        arr.forEach((x, i) => perms(arr.filter((_, j) => j !== i)).forEach(p => out.push([x].concat(p))));
        return out;
      }
      /**
       * @param {CalibAnswer[]} list
       * @param {boolean} [noReasons]
       */
      function allTerms(list, noReasons) {
        /** @type {CalibTerm[]} */
        let T = [];
        list.forEach(a => {
          const q = termsOf(a);
          T = T.concat(q.choice);
          if (!noReasons) T = T.concat(q.reason);
        });
        return T;
      }
      function fitOf(/** @type {CalibAnswer[]} */ list) {
        return fit(allTerms(list), t0, opt.L);
      }
      function bandsOf(/** @type {number[]} */ t, /** @type {number[][]} */ H) {
        const C = cholesky(inverse(H));
        const r = rng(opt.seed * 104729 + 1);
        /** @type {number[][]} */
        const draws = cids.map(() => []);
        for (let n = 0; n < opt.draws; n++) {
          const z = cids.map(() => normal(r));
          const tt = t.map((v, i) => {
            let s = v;
            for (let j = 0; j <= i; j++) s += C[i][j] * z[j];
            return Math.max(0, s);
          });
          const s = tt.reduce((a, b) => a + b, 0);
          tt.forEach((v, i) => draws[i].push(s > 0 ? (100 * v) / s : 100 / k));
        }
        /** @type {CalibBands} */
        const bands = {};
        cids.forEach((id, i) => {
          const d = draws[i].sort((a, b) => a - b);
          bands[id] = [Math.round(pct(d, 0.1)), Math.round(pct(d, 0.9))];
        });
        return bands;
      }
      function agrees(/** @type {CalibAnswer} */ a, /** @type {number[]} */ t) {
        const u = (/** @type {string} */ id) => dot(X(id), t);
        if (a.cannotTell || a.equal) return null;
        if (a.yes || a.no) {
          const yes = a.yes || [],
            no = a.no || [];
          if (!yes.length || !no.length) return null;
          return Math.min.apply(null, yes.map(u)) > Math.max.apply(null, no.map(u));
        }
        const top = a.order ? groupsOf(a.order, a.ties)[0] : a.best == null ? [] : [a.best];
        if (top[0] == null) return null;
        const ids = a.order || a.ids || [];
        const ub = Math.max.apply(null, top.map(u));
        return ids.every(i => u(i) <= ub + 1e-12);
      }
      function hitOf(/** @type {CalibAnswer[]} */ list, /** @type {number[]} */ t) {
        let agree = 0,
          of = 0;
        list.forEach(a => {
          const g = agrees(a, t);
          if (g === null) return;
          of++;
          if (g) agree++;
        });
        return { agree, of };
      }
      function rankKey(/** @type {number[]} */ t) {
        return cids
          .map((_, i) => i)
          .sort((a, b) => t[b] - t[a] || a - b)
          .join(",");
      }
      function predict(/** @type {number[]} */ t) {
        return fixedPairs.map(([a, b]) => (dot(X(a), t) >= dot(X(b), t) ? "a" : "b")).join("");
      }

      // quality bar: 100 * (1 - m / m0), m = mean half-width of the bands now, m0 = the same with no answer
      const halfMean = (/** @type {CalibBands} */ b) => cids.reduce((q, c) => q + (b[c][1] - b[c][0]) / 2, 0) / k;
      /** @type {number | null} */
      let m0 = null;
      function qualityValue(/** @type {CalibBands} */ bands) {
        if (m0 === null) {
          const H0 = cids.map((_, i) => cids.map((__, j) => (i === j ? opt.L : 0)));
          m0 = halfMean(bandsOf(t0, H0));
        }
        return m0 > 0 ? Math.max(0, Math.round(100 * (1 - halfMean(bands) / m0))) : 0;
      }
      /** @returns {CalibResult & { _t: number[] }} */
      function resultOf(/** @type {CalibAnswer[]} */ list) {
        const n = list.length;
        const t = fitOf(list);
        const terms = allTerms(list);
        const weights = toWeights(t, cids);
        const H = info(terms, t, opt.L);
        const bands = bandsOf(t, H);
        /** @type {{ [id: string]: string }} */
        const sure = {};
        cids.forEach(c => {
          sure[c] = sureWord(bands[c]);
        });
        const tPrev = n ? fitOf(list.slice(0, n - 1)) : t;
        const wPrev = toWeights(tPrev, cids);
        /** @type {CalibResult["changed"]} */
        const changed = [];
        cids.forEach(c => {
          if (weights[c] !== wPrev[c])
            changed.push({
              id: c,
              from: wPrev[c],
              to: weights[c],
              words:
                cname(c) +
                " counts " +
                (weights[c] > wPrev[c] ? "more" : "less") +
                ": " +
                wPrev[c] +
                " to " +
                weights[c]
            });
        });
        /** @type {CalibWeights} */
        const push = {};
        cids.forEach(c => {
          push[c] = 0;
        });
        /** @type {CalibFlag[]} */
        let flags = [];
        if (n) {
          const last = list[n - 1];
          const q = termsOf(last);
          flags = q.flags;
          // people with the same scores on every criterion give no difference to learn from; say so instead of "this answer agrees"
          const li = idsOf(last);
          const x0 = li.length ? X(li[0]).join(",") : "";
          if (!last.cannotTell && li.length > 1 && li.every(id => X(id).join(",") === x0))
            flags = flags.concat([
              {
                kind: "same-scores",
                side: "best",
                words: "These people have the same scores on every criterion: this answer cannot change the weights."
              }
            ]);
          /** @type {[string, string, number][]} */
          let pr = q.pairs.map(p => [p[0], p[1], 1]);
          if (last.equal) {
            pr = [];
            const ids = last.ids || [];
            for (let i = 0; i < ids.length; i++)
              for (let j = i + 1; j < ids.length; j++) pr.push([ids[i], ids[j], 0.5]);
          }
          pr.forEach(([wn, ls, S]) => {
            const d = X(wn).map((v, c) => v - X(ls)[c]);
            const E = sig(dot(tPrev, d));
            cids.forEach((c, i) => {
              push[c] += (opt.K * (S - E) * d[i]) / pr.length;
            });
          });
          cids.forEach(c => {
            push[c] = round1(push[c]);
          });
        }
        const hitRate = hitOf(list, t);
        let canStopEarly = false;
        if (n >= 3) {
          const ts = [fitOf(list.slice(0, n - 3)), fitOf(list.slice(0, n - 2)), tPrev, t];
          const sameOrder = ts.every(x => rankKey(x) === rankKey(t));
          const narrow = cids.every(c => (bands[c][1] - bands[c][0]) / 2 <= 8);
          const stable = predict(ts[1]) === predict(t) && predict(ts[2]) === predict(t);
          canStopEarly = sameOrder && narrow && stable;
        }
        const qNow = qualityValue(bands);
        const qPrev = n ? qualityValue(bandsOf(tPrev, info(allTerms(list.slice(0, n - 1)), tPrev, opt.L))) : qNow;
        const quality = {
          value: qNow,
          word: qNow < 25 ? "just started" : qNow < 55 ? "rough" : qNow < 80 ? "good" : "very good",
          gainOfLast: qNow - qPrev
        };
        const suggestMore = qNow < 80; // no round limit: more sets are proposed while the quality is under 80
        return {
          weights,
          bands,
          sure,
          changed,
          push,
          flags,
          hitRate,
          round: n,
          rounds: opt.rounds,
          canStopEarly,
          suggestMore,
          quality,
          _t: t
        };
      }
      /** @returns {CalibResult} */
      function pub(/** @type {CalibResult & { _t: number[] }} */ r) {
        /** @type {CalibResult & { _t?: number[] }} */
        const o = Object.assign({}, r);
        delete o._t;
        return o;
      }

      function shownIds() {
        /** @type {string[]} */
        const s = [];
        const add = (/** @type {string} */ id) => {
          if (s.indexOf(id) < 0) s.push(id);
        };
        answers.forEach(rec => idsOf(rec.a).forEach(add));
        passed.forEach(add);
        held.forEach(h => h.forEach(add));
        return s;
      }
      function idsOf(/** @type {CalibAnswer} */ a) {
        return (a.ids || []).concat(a.yes || [], a.no || [], a.order || []).filter((v, i, arr) => arr.indexOf(v) === i);
      }

      /** @type {CalibSession["nextSet"]} */
      function nextSet(size, o) {
        if (size != null && size !== 2 && size !== 3 && size !== 4)
          throw new CalibError("bad-size", "A set holds 2, 3 or 4 people; " + String(size) + " was asked.", { size });
        size = size || 2;
        o = o || {};
        // opt-in { hold: true }: the same unanswered held set comes back until it is answered or released. ({ another } is accepted and ignored.)
        const hs = held.filter(x => x._hold);
        held
          .filter(x => !x._hold)
          .forEach(x =>
            x.forEach(id => {
              if (passed.indexOf(id) < 0) passed.push(id);
            })
          );
        held = hs;
        if (o.hold && hs.length) {
          const h = hs[0];
          const hd = cids.filter(c => {
            const v = h.map(id => byId[id].scores[c]);
            return Math.max.apply(null, v) - Math.min.apply(null, v) >= 2;
          });
          return { ids: h.slice(), gain: h._gain, differs: hd, withMustDoubt: !!h._doubt, held: true };
        }
        const shown = shownIds();
        const list = answers.map(r => r.a);
        const t = fitOf(list);
        const Hi = inverse(info(allTerms(list), t, opt.L));
        const weights = toWeights(t, cids);
        const pool = people
          .filter(
            p => shown.indexOf(p.id) < 0 && (!o.from || o.from.indexOf(p.id) >= 0) && score(p, weights) >= opt.floor
          )
          .map(p => p.id);
        const full = pool.filter(hasAll);
        /** @type {{ [key: string]: number }} */
        const gainMemo = {};
        const pg = (/** @type {string} */ a, /** @type {string} */ b) => {
          const key = a < b ? a + "|" + b : b + "|" + a;
          if (key in gainMemo) return gainMemo[key];
          const d = X(a).map((v, c) => v - X(b)[c]);
          const P = sig(dot(t, d));
          let q = 0;
          for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) q += d[i] * Hi[i][j] * d[j];
          return (gainMemo[key] = P * (1 - P) * q);
        };
        // balance rule of the first rounds: each criterion a clear side (3 points or more) in at least two sets
        const strong = new Array(k).fill(0);
        if (shown.length < 2 * k) {
          answers.forEach(rec => {
            const ids = idsOf(rec.a);
            cids.forEach((c, i) => {
              const v = ids.map(id => byId[id].scores[c]);
              if (Math.max.apply(null, v) - Math.min.apply(null, v) >= 3) strong[i]++;
            });
          });
        }
        const bonus = (/** @type {string} */ a, /** @type {string} */ b) => {
          if (shown.length >= 2 * k) return 1;
          let n = 0;
          cids.forEach((c, i) => {
            if (strong[i] < 2 && Math.abs(byId[a].scores[c] - byId[b].scores[c]) >= 3) n++;
          });
          return 1 + n;
        };
        const doubt = o.mustDoubt !== false && opt.mustRounds.indexOf(answers.length) >= 0;
        /** @returns {{ ids: string[], g: number } | null} */
        function bestPair(/** @type {string[]} */ A, /** @type {string[]} */ B) {
          /** @type {{ ids: string[], g: number } | null} */
          let best = null;
          A.forEach(a =>
            B.forEach(b => {
              if (a === b || !tradeOff(X(a), X(b))) return;
              const g = pg(a, b) * bonus(a, b);
              if (!best || g > best.g + 1e-15) best = { ids: [a, b], g };
            })
          );
          return best;
        }
        let /** @type {{ ids: string[], g: number } | null} */ pick = null,
          withMustDoubt = false;
        if (doubt) {
          const miss = pool.filter(missOne);
          if (miss.length) {
            pick = bestPair(miss, full);
            if (pick) withMustDoubt = true;
          }
        }
        if (!pick) pick = bestPair(full, full);
        // the people who have every must-have are used up: a person missing one must-have may complete the set
        let addFrom = full;
        if (!pick) {
          const miss = pool.filter(missOne);
          pick = bestPair(miss, full) || bestPair(miss, miss);
          if (pick) {
            withMustDoubt = true;
            addFrom = pool.filter(id => hasAll(id) || missOne(id));
          }
        }
        if (!pick) return null;
        const ids = pick.ids.slice();
        while (ids.length < size) {
          /** @type {string | null} */
          let add = null,
            ag = -1;
          addFrom.forEach(c => {
            if (ids.indexOf(c) >= 0 || !ids.every(i => tradeOff(X(i), X(c)))) return;
            const g = ids.reduce((s, i) => s + pg(i, c), 0);
            if (g > ag + 1e-15) {
              ag = g;
              add = c;
            }
          });
          if (add == null) return null;
          ids.push(add);
        }
        let gain = 0;
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) gain += pg(ids[i], ids[j]);
        const differs = cids.filter(c => {
          const v = ids.map(id => byId[id].scores[c]);
          return Math.max.apply(null, v) - Math.min.apply(null, v) >= 2;
        });
        /** @type {(typeof held)[number]} */
        const h = ids.slice();
        h._gain = gain;
        h._doubt = withMustDoubt;
        h._hold = !!o.hold;
        held.push(h);
        return { ids, gain, differs, withMustDoubt };
      }

      function record(/** @type {CalibAnswer} */ a) {
        const before = resultOf(answers.map(r => r.a)).weights;
        const list = answers.map(r => r.a).concat([a]);
        const res = resultOf(list);
        /** @type {{ [id: string]: CalibWeights }} */
        const shownScores = {};
        idsOf(a).forEach(id => {
          shownScores[id] = Object.assign({}, byId[id].scores);
        });
        return { res, rec: { a: JSON.parse(JSON.stringify(a)), shown: shownScores, before, after: res.weights } };
      }
      // refuse an answer the engine cannot read, before anything is computed or kept: an unknown person, a best or worst person outside the set, a pair answered before
      function check(/** @type {CalibAnswer} */ a) {
        const named = idsOf(a).concat(a.best != null ? [a.best] : [], a.worst != null ? [a.worst] : []);
        named.forEach(id => {
          if (!Object.prototype.hasOwnProperty.call(byId, id))
            throw new CalibError(
              "unknown-person",
              "Person " + String(id) + " is not one of the people of this calibration.",
              { id }
            );
        });
        if (a.best != null || a.worst != null) {
          const ids = Array.isArray(a.ids) ? a.ids : [];
          const list = ids.length ? " (" + ids.join(", ") + ")" : "";
          if (a.best != null && ids.indexOf(a.best) < 0)
            throw new CalibError(
              "not-in-set",
              "The best person, " + String(a.best) + ", is not one of the people of this answer" + list + ".",
              { id: a.best, ids: ids.slice() }
            );
          if (a.worst != null && ids.indexOf(a.worst) < 0)
            throw new CalibError(
              "not-in-set",
              "The worst person, " + String(a.worst) + ", is not one of the people of this answer" + list + ".",
              { id: a.worst, ids: ids.slice() }
            );
          if (a.best != null && a.worst != null && String(a.best) === String(a.worst))
            throw new CalibError(
              "not-in-set",
              "The best and the worst person are the same person, " + String(a.best) + ".",
              { id: a.best, ids: ids.slice() }
            );
        }
        const ids = idsOf(a);
        for (let i = 0; i < answers.length; i++) {
          const before = idsOf(answers[i].a).map(String);
          for (let x = 0; x < ids.length; x++)
            for (let y = x + 1; y < ids.length; y++) {
              if (before.indexOf(String(ids[x])) >= 0 && before.indexOf(String(ids[y])) >= 0)
                throw new CalibError(
                  "pair-again",
                  "People " +
                    String(ids[x]) +
                    " and " +
                    String(ids[y]) +
                    " were already compared in answer " +
                    (i + 1) +
                    ". Undo that answer to answer them again.",
                  { ids: [ids[x], ids[y]], answer: i + 1 }
                );
            }
        }
      }
      function answer(/** @type {CalibAnswer} */ a) {
        check(a);
        const r = record(a);
        answers.push(r.rec);
        const ai = idsOf(a);
        held = held.filter(h => !h.some(id => ai.indexOf(id) >= 0));
        return pub(r.res);
      }
      function preview(/** @type {CalibAnswer} */ a) {
        check(a);
        return pub(resultOf(answers.map(r => r.a).concat([a])));
      }
      function undo() {
        answers.pop();
        held = held.filter(h => h._hold);
        return pub(resultOf(answers.map(r => r.a)));
      }
      // release(ids): put back people handed out by nextSet and never answered; no ids: every held set.
      // A held set that loses a person is dropped; its other people stay counted as shown.
      /** @type {CalibSession["release"]} */
      function release(ids) {
        const back = ids == null ? null : [ids].flat();
        /** @type {typeof held} */
        const keep = [];
        held.forEach(h => {
          if (back && !h.some(id => back.indexOf(id) >= 0)) {
            keep.push(h);
            return;
          }
          h.forEach(id => {
            if (back && back.indexOf(id) < 0 && passed.indexOf(id) < 0) passed.push(id);
          });
        });
        held = keep;
        return { held: held.map(h => h.slice()), shown: shownIds() };
      }

      /** @returns {CalibState} */
      function state() {
        const r = resultOf(answers.map(q => q.a));
        const shown = shownIds();
        return {
          round: r.round,
          rounds: opt.rounds,
          maxRounds: opt.maxRounds,
          shown,
          answers: answers.map(q => JSON.parse(JSON.stringify(q))),
          weights: r.weights,
          bands: r.bands,
          sure: r.sure,
          hitRate: r.hitRate,
          canStopEarly: r.canStopEarly,
          suggestMore: r.suggestMore,
          quality: r.quality,
          poolLeft: people.filter(p => shown.indexOf(p.id) < 0 && hasAll(p.id)).length
        };
      }

      function corr(/** @type {string} */ a, /** @type {string} */ b) {
        const n = people.length;
        const ma = people.reduce((s, p) => s + p.scores[a], 0) / n,
          mb = people.reduce((s, p) => s + p.scores[b], 0) / n;
        let sab = 0,
          saa = 0,
          sbb = 0;
        people.forEach(p => {
          const da = p.scores[a] - ma,
            db = p.scores[b] - mb;
          sab += da * db;
          saa += da * da;
          sbb += db * db;
        });
        return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
      }
      /** @returns {CalibAnswer} */
      function randomAnswer(/** @type {CalibAnswer} */ a, /** @type {() => number} */ r) {
        if (a.cannotTell || a.equal) return a;
        const shuffle = (/** @type {string[]} */ arr) => {
          const x = arr.slice();
          for (let i = x.length - 1; i > 0; i--) {
            const j = Math.floor(r() * (i + 1));
            const tmp = x[i];
            x[i] = x[j];
            x[j] = tmp;
          }
          return x;
        };
        if (a.yes || a.no) {
          const all = shuffle((a.yes || []).concat(a.no || []));
          return { yes: all.slice(0, (a.yes || []).length), no: all.slice((a.yes || []).length) };
        }
        if (a.order) return { ids: a.ids, order: shuffle(a.order) };
        const s = shuffle(a.ids || []);
        /** @type {CalibAnswer} */
        const o = { ids: a.ids, best: s[0] };
        if (a.worst != null) o.worst = s[1];
        return o;
      }

      /** @returns {CalibSummary} */
      function summary() {
        const list = answers.map(q => q.a);
        const r = resultOf(list);
        const t = r._t;
        /** @type {CalibProposal[]} */
        const proposals = [];
        /** @type {CalibCheck[]} */
        const checks = [];
        cids.forEach(c => {
          if (Math.abs(r.weights[c] - w0[c]) >= 2)
            proposals.push({
              id: "weight-" + c,
              kind: "weight",
              text: cname(c) + ": " + w0[c] + " to " + r.weights[c],
              detail: { criterion: c, from: w0[c], to: r.weights[c] }
            });
        });
        musts.forEach(m => {
          let n = 0;
          list.forEach(a => {
            const q = termsOf(a);
            if (
              q.pairs.some(
                ([wn, ls]) =>
                  byId[wn].musts &&
                  byId[wn].musts[m.id] === false &&
                  !(byId[ls].musts && byId[ls].musts[m.id] === false)
              )
            )
              n++;
          });
          if (n >= 2)
            proposals.push({
              id: "must-" + m.id,
              kind: "must",
              text: "Is " + m.name + " really a must? You preferred " + n + " times a person without it.",
              detail: { must: m.id, times: n }
            });
        });
        /** @type {{ [id: string]: number }} */
        const flagN = {};
        /** @type {{ [id: string]: number }} */
        const tickN = {};
        /** @type {{ [id: string]: number }} */
        const otherN = {};
        list.forEach(a => {
          const q = termsOf(a);
          q.flags.forEach(f => {
            flagN[f.criterion] = (flagN[f.criterion] || 0) + 1;
          });
          q.ticks.forEach(c => {
            tickN[c] = (tickN[c] || 0) + 1;
          });
          q.others
            .filter((v, i, arr) => arr.indexOf(v) === i)
            .forEach(w => {
              otherN[w] = (otherN[w] || 0) + 1;
            });
        });
        cids.forEach(c => {
          if ((flagN[c] || 0) >= 2)
            proposals.push({
              id: "reading-" + c,
              kind: "reading",
              text:
                PN() +
                " reads " +
                cname(c) +
                " differently from you on " +
                flagN[c] +
                " people: check its wording or the people.",
              detail: { criterion: c, times: flagN[c] }
            });
        });
        const choiceTerms = allTerms(list);
        if (hitOf(list, t).of >= 3) {
          const llAll = loglik(allTerms(list, true), t);
          cids.forEach((c, i) => {
            const tz = fit(choiceTerms, t0, opt.L, i);
            if (t[i] <= 1e-9 || loglik(allTerms(list, true), tz) >= llAll)
              proposals.push({
                id: "unused-" + c,
                kind: "unused",
                text: cname(c) + " did not explain any of your choices: keep it?",
                detail: { criterion: c }
              });
          });
        }
        Object.keys(otherN).forEach(w => {
          if (otherN[w] >= 2)
            proposals.push({
              id: "new-" + w.replace(/[^a-z0-9]+/g, "-"),
              kind: "new",
              text: 'New criterion "' + w + '"? You gave it as a reason ' + otherN[w] + " times.",
              detail: { reason: w, times: otherN[w] }
            });
        });
        const ticked = Object.keys(tickN).sort((a, b) => tickN[b] - tickN[a] || (a > b ? 1 : -1))[0];
        const heavy = cids.slice().sort((a, b) => r.weights[b] - r.weights[a] || (a > b ? 1 : -1))[0];
        if (ticked && ticked !== heavy)
          proposals.push({
            id: "said-done",
            kind: "said-done",
            text:
              "You ticked " + cname(ticked) + " most, but your choices weigh " + cname(heavy) + " most. You decide.",
            detail: { said: ticked, done: heavy }
          });
        // checks (C5, part 10)
        const plain = allTerms(list, true);
        const counted = hitOf(list, t);
        if (counted.of >= 5) {
          const real = loglik(plain, fit(plain, t0, opt.L));
          const rr = rng(opt.seed * 31 + 5);
          let atLeast = 0;
          for (let s = 0; s < opt.randomSims; s++) {
            const sim = list.map(a => randomAnswer(a, rr));
            const st = allTerms(sim, true);
            if (loglik(st, fit(st, t0, opt.L)) >= real) atLeast++;
          }
          if (atLeast / opt.randomSims > 0.05)
            checks.push({
              kind: "random",
              text:
                "Your answers are no better than chance on these sets: " + PN() + " cannot tell the weights from them."
            });
          const top = heavy;
          const ti = cids.indexOf(top);
          let alone = 0,
            n = 0;
          list.forEach(a => {
            const q = termsOf(a);
            q.pairs.forEach(([wn, ls]) => {
              const dv = byId[wn].scores[top] - byId[ls].scores[top];
              if (dv === 0) return;
              n++;
              if (dv > 0) alone++;
            });
          });
          if (ti >= 0 && n >= 5 && alone / n >= 0.9 && r.weights[top] >= 50)
            checks.push({
              kind: "one",
              text: cname(top) + " alone decides your choices: the other criteria barely count."
            });
        }
        for (let i = 0; i < k; i++)
          for (let j = i + 1; j < k; j++) {
            const rho = corr(cids[i], cids[j]);
            if (rho >= 0.6)
              checks.push({
                kind: "twins",
                text:
                  cname(cids[i]) +
                  " and " +
                  cname(cids[j]) +
                  " move together in these people: " +
                  PN() +
                  " cannot separate them and splits the weight.",
                detail: { a: cids[i], b: cids[j], corr: round1(rho * 10) / 10 }
              });
          }
        return {
          before: Object.assign({}, w0),
          after: r.weights,
          bands: r.bands,
          sure: r.sure,
          hitRate: r.hitRate,
          quality: r.quality,
          suggestMore: r.suggestMore,
          proposals,
          checks
        };
      }

      /** @type {CalibSession["apply"]} */
      function apply(accepted) {
        accepted = accepted || [];
        const sm = summary();
        const acc = sm.proposals.filter(p => accepted.indexOf(p.id) >= 0);
        let crit = criteria.map(c => Object.assign({}, c));
        let mus = musts.map(m => Object.assign({}, m));
        /** @type {CalibWeights} */
        const fixed = {};
        acc
          .filter(p => p.kind === "weight")
          .forEach(p => {
            fixed[p.detail.criterion] = p.detail.to;
          });
        acc.forEach(p => {
          if (p.kind === "reading")
            crit.forEach(c => {
              if (c.id === p.detail.criterion) c.check = true;
            });
          if (p.kind === "unused") {
            crit = crit.filter(c => c.id !== p.detail.criterion);
            delete fixed[p.detail.criterion];
          }
          if (p.kind === "must") {
            const m = mus.find(q => q.id === p.detail.must);
            mus = mus.filter(q => q.id !== p.detail.must);
            if (m) crit.push({ id: m.id, name: m.name, w0: 0, fromMust: true });
          }
          if (p.kind === "new")
            crit.push({ id: "N" + (crit.filter(c => c.isNew).length + 1), name: p.detail.reason, w0: 0, isNew: true });
          if (p.kind === "said-done")
            crit.forEach(c => {
              if (c.id === p.detail.said) c.saidDone = p.detail.done;
            });
        });
        // weights: accepted ones take the learned value, the others keep their start value, scaled to fill 100
        /** @type {CalibWeights} */
        const weights = {};
        const fixedSum = Object.keys(fixed).reduce((s, c) => s + fixed[c], 0);
        const free = crit.filter(c => !(c.id in fixed));
        const freeSum = free.reduce((s, c) => s + (c.w0 || 0), 0);
        crit.forEach(c => {
          weights[c.id] = c.id in fixed ? fixed[c.id] : c.w0 || 0;
        });
        const target = 100 - fixedSum;
        if (free.length && freeSum !== target) {
          const raw = free.map(c => (freeSum > 0 ? (target * (c.w0 || 0)) / freeSum : target / free.length));
          const fl = raw.map(Math.floor);
          let rest = target - fl.reduce((a, b) => a + b, 0);
          raw
            .map((v, i) => [v - fl[i], i])
            .sort((a, b) => b[0] - a[0])
            .forEach(([, i]) => {
              if (rest > 0) {
                fl[i]++;
                rest--;
              }
            });
          free.forEach((c, i) => {
            weights[c.id] = fl[i];
          });
        }
        crit.forEach(c => {
          c.w = weights[c.id];
        });
        return { weights, musts: mus, criteria: crit };
      }

      return {
        nextSet,
        answer,
        undo,
        release,
        preview,
        state,
        summary,
        apply,
        _internal: { fit, terms: allTerms, t0, X, fixedPairs }
      };
    }

    const CalibEngine = { create, score, rank, words, CalibError, version: "1" };
    engine = CalibEngine;
  })();
}
