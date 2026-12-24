/* The formula that learns the weights from pairs of people. Plain rules, no AI, no network, no random but its own seed.
 *
 * - Each person has a mix x: the AI's 0..10 reading on each criterion, divided by 10.
 * - The value of a person is u = sum of t(c) * x(c). The weights are t(c) / sum of t, and the sum of t says how decisive the
 *   recruiter is. Every t(c) stays 0 or more.
 * - The chance A is picked over B is 1 / (1 + exp(-(t . d))) with d = x(A) - x(B): only the difference of the two mixes matters.
 * - After every answer all answers are fitted again: the t >= 0 that makes largest
 *   sum of (weight of the choice) * log P(the choice made)  -  L/2 * sum (t(c) - t0(c))^2, with t0 = B0 * start weights.
 * - How sure: 500 seeded draws of t around the fit; the band is the middle 80 percent (math.ts).
 * - Next pair: two people never shown who trade one criterion against another, with the largest gain P(1-P) d' H^-1 d.
 * - Quality: 100 * (1 - mean half-width of the bands now / the same with no answer), never under 0. */
import { APPBRAND } from "../words.ts";
import { bands, dot, fit, info, inverse, loglik, rng, share, sig, sum, together, toWeights } from "./math.ts";
import type { Answer, Applied, Criterion, Must, Proposal, Reading, Result, Summary, Term, Weights } from "./types.ts";

const B0 = 6,
  L = 1,
  /* what a ticked criterion counts beside the choice itself */
  REASON = 0.5,
  SEED = 1,
  /* a person whose match is under this is not proposed */
  FLOOR = 25,
  /* after this many answers a pair may hold someone who misses one must-have */
  DOUBT = [2, 5];

/** An answer the formula cannot read; the session stays as it was. */
export class CalibError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "CalibError";
    this.code = code;
  }
}
/** the match of a person: each reading times what its criterion counts for, of 100 */
export function score(person: { scores?: Weights }, weights: Weights) {
  const of = sum(Object.values(weights));
  if (!of) return 0;
  return Math.round((100 * sum(Object.keys(weights).map(c => weights[c] * (person.scores?.[c] || 0)))) / of) / 10;
}
/* the name in the settings; a test runs without them */
const brand = () => APPBRAND?.name ?? "Moonshine";
const norm = (s = "") => s.trim().toLowerCase().replace(/\s+/g, " ");
const tradeOff = (a: number[], b: number[]) => a.some((v, i) => v > b[i]) && a.some((v, i) => v < b[i]);
const tally = (words: string[]) => {
  const n = new Map<string, number>();
  for (const w of words) n.set(w, (n.get(w) ?? 0) + 1);
  return n;
};
/** what an answer says: the choice and its reasons as terms, who was preferred to whom, and what does not fit the readings */
type Said = {
  choice: Term[];
  reason: Term[];
  pair: [string, string] | null;
  ticks: string[];
  others: string[];
  off: string[];
};
type Fitted = Result & { t: number[]; sure: { [id: string]: string }; hit: { agree: number; of: number } };
export type Session = ReturnType<typeof createSession>;

export function createSession(criteria: Criterion[], musts: Must[], people: Reading[]) {
  const cids = criteria.map(c => c.id),
    byId = new Map(people.map(p => [p.id, p])),
    of = (id: string) => {
      const p = byId.get(id);
      if (!p) throw new CalibError("unknown-person", `Person ${id} is not one of the people of this calibration.`);
      return p;
    },
    mixes = new Map(people.map(p => [p.id, cids.map(c => (p.scores[c] || 0) / 10)])),
    X = (id: string) => mixes.get(id) ?? [],
    w0: Weights = Object.fromEntries(criteria.map(c => [c.id, c.w0])),
    t0 = criteria.map(c => (B0 * c.w0) / sum(criteria.map(q => q.w0))),
    name = (id: string) => criteria.find(c => c.id === id)?.name ?? id,
    misses = (id: string) => musts.filter(m => of(id).musts?.[m.id] === false).length;
  let answers: Answer[] = [],
    /* the pair on screen: it comes back until it is answered or released */
    held: string[] | null = null,
    now: Fitted | null = null;

  function read(a: Answer): Said {
    const out: Said = { choice: [], reason: [], pair: null, ticks: [], others: [], off: [] };
    if (a.cannotTell) return out;
    out.ticks = (a.reasons ?? []).filter(r => cids.includes(r));
    out.others = [...(a.reasons ?? []).filter(r => !cids.includes(r)), a.other].map(norm).filter(Boolean);
    const w = out.others.length ? 0.5 : 1,
      drop = new Set<number>(),
      loser = a.ids.find(id => id !== a.best);
    if (a.best && loser) {
      const best = a.best;
      out.pair = [best, loser];
      for (const r of out.ticks) {
        const c = cids.indexOf(r);
        /* a tick only counts when the person it explains reads higher on it */
        if (of(best).scores[r] <= of(loser).scores[r]) {
          drop.add(c);
          out.off.push(r);
        } else
          out.reason.push({
            X: [best, loser].map(id => cids.map((_, i) => (i === c ? X(id)[c] : 0))),
            c: 0,
            w: REASON
          });
      }
    }
    const mix = a.ids.map(id => X(id).map((v, c) => (drop.has(c) ? 0 : v)));
    if (a.equal) out.choice = [0, 1].map(c => ({ X: mix, c, w: 0.5 * w }));
    else out.choice = [{ X: mix, c: a.ids.indexOf(a.best ?? ""), w }];
    return out;
  }
  const choices = (list: Answer[]) => list.flatMap(a => read(a).choice);
  const terms = (list: Answer[]) =>
    list.flatMap(a => {
      const s = read(a);
      return [...s.choice, ...s.reason];
    });

  const half = (b: [number, number][]) => sum(b.map(([lo, hi]) => (hi - lo) / 2)) / cids.length;
  let half0: number | null = null;
  function quality(b: [number, number][]) {
    half0 ??= half(bands(t0, info([], t0, L), SEED));
    return half0 > 0 ? Math.max(0, Math.round(100 * (1 - half(b) / half0))) : 0;
  }
  function fitted(list: Answer[]): Fitted {
    const T = terms(list),
      t = fit(T, t0, L),
      b = bands(t, info(T, t, L), SEED),
      value = quality(b),
      last = list.at(-1);
    let before = value;
    const flags: string[] = [];
    if (last) {
      const old = terms(list.slice(0, -1)),
        tOld = fit(old, t0, L);
      before = quality(bands(tOld, info(old, tOld, L), SEED));
      for (const c of read(last).off)
        flags.push(`You ticked ${name(c)}, but ${brand()} scored the other person higher or equal on it.`);
      if (!last.cannotTell && String(X(last.ids[0])) === String(X(last.ids[1])))
        flags.push("These people have the same scores on every criterion: this answer cannot change the weights.");
    }
    /* how many of the choices the weights would make too */
    const chosen = list.flatMap(a => (a.best && !a.cannotTell ? [{ best: a.best, ids: a.ids }] : []));
    return {
      t,
      weights: toWeights(t, cids),
      sure: Object.fromEntries(
        cids.map((c, i) => {
          const h = (b[i][1] - b[i][0]) / 2;
          return [c, h <= 5 ? "sure" : h <= 10 ? "fairly sure" : "not sure yet"];
        })
      ),
      flags,
      hit: {
        of: chosen.length,
        agree: chosen.filter(a => a.ids.every(id => dot(X(id), t) <= dot(X(a.best), t) + 1e-12)).length
      },
      quality: {
        value,
        word: value < 25 ? "just started" : value < 55 ? "rough" : value < 80 ? "good" : "very good",
        gainOfLast: value - before
      }
    };
  }
  const state = () => {
    now ??= fitted(answers);
    return now;
  };
  const shown = () => new Set([...answers.flatMap(a => a.ids), ...(held ?? [])]);
  /** the criteria on which two people read two points or more apart */
  const differs = (ids: string[]) =>
    cids.filter(c => Math.abs((of(ids[0]).scores[c] || 0) - (of(ids[1]).scores[c] || 0)) >= 2);

  function nextPair(): string[] | null {
    if (held) return held;
    const seen = shown(),
      { t, weights } = state(),
      Hi = inverse(info(terms(answers), t, L)),
      open = people.filter(p => !seen.has(p.id) && score(p, weights) >= FLOOR).map(p => p.id),
      full = open.filter(id => !misses(id)),
      one = open.filter(id => misses(id) === 1),
      early = seen.size < 2 * cids.length,
      apart = (a: string, b: string, c: string) => Math.abs(of(a).scores[c] - of(b).scores[c]) >= 3,
      /* the first rounds favour a criterion that fewer than two pairs told apart clearly */
      weak = cids.filter(c => answers.filter(a => apart(a.ids[0], a.ids[1], c)).length < 2),
      gain = (a: string, b: string) => {
        const d = X(a).map((v, c) => v - X(b)[c]),
          p = sig(dot(t, d));
        let q = 0;
        for (let i = 0; i < d.length; i++) for (let j = 0; j < d.length; j++) q += d[i] * Hi[i][j] * d[j];
        return p * (1 - p) * q;
      };
    const bestPair = (A: string[], B: string[]) => {
      let best: string[] | null = null,
        most = Number.NEGATIVE_INFINITY;
      for (const a of A)
        for (const b of B) {
          if (a === b || !tradeOff(X(a), X(b))) continue;
          const g = gain(a, b) * (early ? 1 + weak.filter(c => apart(a, b, c)).length : 1);
          if (g > most + 1e-15) {
            best = [a, b];
            most = g;
          }
        }
      return best;
    };
    held =
      (DOUBT.includes(answers.length) ? bestPair(one, full) : null) ??
      bestPair(full, full) ??
      bestPair(one, full) ??
      bestPair(one, one);
    return held;
  }

  /* refused before anything is computed or kept */
  function check(a: Answer) {
    for (const id of [...a.ids, ...(a.best ? [a.best] : [])]) of(id);
    if (a.best && !a.ids.includes(a.best))
      throw new CalibError("not-in-set", `The best person, ${a.best}, is not one of the people of this answer.`);
    const i = answers.findIndex(q => a.ids.every(id => q.ids.includes(id)));
    if (i >= 0)
      throw new CalibError(
        "pair-again",
        `People ${a.ids.join(" and ")} were already compared in answer ${i + 1}. Undo that answer to answer them again.`
      );
  }
  function answer(a: Answer): Result {
    check(a);
    answers = [...answers, a];
    now = null;
    if (held && a.ids.some(id => held?.includes(id))) held = null;
    return state();
  }
  /** takes the last answer back; the people of the pair on screen are free again */
  function undo() {
    answers = answers.slice(0, -1);
    now = null;
    held = null;
  }

  /** the choices could as well be by chance: random answers on the same pairs explain as much */
  function byChance() {
    const plain = choices(answers),
      real = loglik(plain, fit(plain, t0, L)),
      r = rng(SEED * 31 + 5);
    let atLeast = 0;
    for (let s = 0; s < 100; s++) {
      const T = choices(
        answers.map(a => (a.cannotTell || a.equal ? a : { ids: a.ids, best: a.ids[Math.floor(r() * 2) ? 0 : 1] }))
      );
      if (loglik(T, fit(T, t0, L)) >= real) atLeast++;
    }
    return atLeast > 5;
  }
  function summary(): Summary {
    const { t, weights: after, sure, hit } = state(),
      said = answers.map(read),
      proposals: Proposal[] = [],
      checks: string[] = [],
      ticks = tally(said.flatMap(s => s.ticks)),
      off = tally(said.flatMap(s => s.off)),
      reasons = tally(said.flatMap(s => [...new Set(s.others)])),
      most = (n: (id: string) => number, ids: string[]) =>
        [...ids].sort((a, b) => n(b) - n(a) || (a > b ? 1 : -1)).at(0) ?? "",
      heavy = most(c => after[c], cids),
      ticked = most(c => ticks.get(c) ?? 0, [...ticks.keys()]);
    for (const c of cids)
      if (Math.abs(after[c] - w0[c]) >= 2)
        proposals.push({
          id: `weight-${c}`,
          kind: "weight",
          criterion: c,
          to: after[c],
          text: `${name(c)}: ${w0[c]} to ${after[c]}`
        });
    for (const m of musts) {
      const times = said.filter(
        s => s.pair && of(s.pair[0]).musts?.[m.id] === false && of(s.pair[1]).musts?.[m.id] !== false
      ).length;
      if (times >= 2)
        proposals.push({
          id: `must-${m.id}`,
          kind: "must",
          times,
          text: `Is ${m.name} really a must? You preferred ${times} times a person without it.`
        });
    }
    for (const c of cids) {
      const n = off.get(c) ?? 0;
      if (n >= 2)
        proposals.push({
          id: `reading-${c}`,
          kind: "reading",
          criterion: c,
          text: `${brand()} reads ${name(c)} differently from you on ${n} people: check its wording or the people.`
        });
    }
    if (hit.of >= 3) {
      const T = terms(answers),
        plain = choices(answers),
        whole = loglik(plain, t);
      cids.forEach((c, i) => {
        if (t[i] <= 1e-9 || loglik(plain, fit(T, t0, L, i)) >= whole)
          proposals.push({
            id: `unused-${c}`,
            kind: "unused",
            criterion: c,
            text: `${name(c)} did not explain any of your choices.`
          });
      });
    }
    for (const [reason, times] of reasons)
      if (times >= 2)
        proposals.push({
          id: `new-${reason.replace(/[^a-z0-9]+/g, "-")}`,
          kind: "new",
          reason,
          times,
          text: `New criterion "${reason}"? You gave it as a reason ${times} times.`
        });
    if (ticked && ticked !== heavy)
      checks.push(`You ticked ${name(ticked)} most, but your choices weigh ${name(heavy)} most. You decide.`);
    const chance = hit.of >= 5 && byChance();
    if (chance)
      checks.push(
        `Your answers are no better than chance on these sets: ${brand()} cannot tell the weights from them.`
      );
    if (hit.of >= 5) {
      const d = said.flatMap(s => (s.pair ? [of(s.pair[0]).scores[heavy] - of(s.pair[1]).scores[heavy]] : [])),
        told = d.filter(v => v !== 0),
        alone = told.filter(v => v > 0).length;
      if (told.length >= 5 && alone / told.length >= 0.9 && after[heavy] >= 50)
        checks.push(`${name(heavy)} alone decides your choices: the other criteria barely count.`);
    }
    cids.forEach((a, i) => {
      for (const b of cids.slice(i + 1))
        if (
          together(
            people.map(p => p.scores[a]),
            people.map(p => p.scores[b])
          ) >= 0.6
        )
          checks.push(
            `${name(a)} and ${name(b)} move together in these people: ${brand()} cannot separate them and splits the weight.`
          );
    });
    return { before: { ...w0 }, after, sure, hit, proposals, checks, chance };
  }
  /** the weights once the accepted proposals are taken: those at the learned value, the others share what is left as they did */
  function apply(accepted: string[]): Applied {
    const taken = summary().proposals.filter(p => accepted.includes(p.id)),
      out = new Set(taken.flatMap(p => (p.kind === "unused" ? [p.criterion] : []))),
      fixed = new Map(
        taken.flatMap((p): [string, number][] =>
          p.kind === "weight" && !out.has(p.criterion) ? [[p.criterion, p.to]] : []
        )
      ),
      kept = criteria.filter(c => !out.has(c.id)),
      free = kept.filter(c => !fixed.has(c.id)),
      left = 100 - sum([...fixed.values()]),
      had = sum(free.map(c => c.w0)),
      parts =
        had === left
          ? free.map(c => c.w0)
          : share(
              free.map(c => (had > 0 ? (left * c.w0) / had : left / free.length)),
              left
            );
    free.forEach((c, i) => {
      fixed.set(c.id, parts[i]);
    });
    return { weights: Object.fromEntries(kept.map(c => [c.id, fixed.get(c.id) ?? 0])), criteria: kept };
  }
  return { nextPair, differs, answer, undo, state, shown, summary, apply };
}
