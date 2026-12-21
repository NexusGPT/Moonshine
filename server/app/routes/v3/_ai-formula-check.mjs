/* Not a route: the router skips a file that starts with "_".

   After the writer's first answer is validated, Moonshine checks its own word rules on invented test profiles:
   - ONE call of the cases step CASES_STEP (check-rule) for the request, through the step runner (_ai-map.mjs askStep;
     limit CASES_TIMEOUT_MS): input { text, kind, name, today };
     output { must_match: [{ label, profile }], must_not_match: [{ label, profile }] }.
   - decide.js runs each proposal on every case: a must_match that fails a must-have (or scores 0 as a nice-to-have) is
     "missed"; a must_not_match that passes (or scores above 0) is "leaked".
   - With any miss or leak, ONE second call of the writer step (write-rule; limit REWRITE_TIMEOUT_MS), input { text, kind, today,
     must_match, must_not_match }, each entry { label, profile, fault }: only the cases that went wrong, fault
     "missed" or "leaked". The second answer is validated as the first and checked on the same cases. A proposal of the second
     answer is matched to the first by its source, by its place only when both lists have the same length, else the first
     stays; it replaces the first only when it has FEWER faults (a tie keeps the first).
   - Each proposal gains check { ran, cases, missed, leaked, rewritten, reason? }. selfCheck answers { proposals, sample }:
     sample true when a step call of the check was answered by a sample (the canned runner).
   Nothing here turns a 200 into an error: a failed, late or wrong cases answer gives check { ran: false, reason }; a failed
   second writer call keeps the first proposals (check.ran true, rewritten false). At most one cases call and one second
   writer call per request. Worst case by the limits: 25 s (first writer call) + 20 s + 25 s = 70 s, under 75 s. */

import { askStep, stepReason } from "./_ai-map.mjs";
import { validateProposal, loadDecide, stampOn, stampFormula } from "./_ai-formula.mjs";

export const SELF_CHECK_VAR = "APP_FORMULA_SELF_CHECK";
/** The AI step that writes the invented test profiles (ai-steps/check-rule/). */
export const CASES_STEP = "check-rule";
export const CASES_TIMEOUT_MS = 20000;
export const REWRITE_TIMEOUT_MS = 25000;
const CASES_MAX = 12,
  LABEL_MAX = 120;
const LOG = "[app:v3-ai]";

/** On when the setting is "1" (read at call time): an on/off switch, not a step id. */
export const selfCheckOn = (env = process.env) => String(env[SELF_CHECK_VAR] ?? "").trim() === "1";

/** One step call with its own limit: { ok: true, out, sample } or { ok: false, reason }. Never throws. */
async function callStep(step, input, ms) {
  try {
    const { output, sample } = await askStep(step, input, ms);
    return { ok: true, out: output, sample };
  } catch (err) {
    return { ok: false, reason: stepReason(err, step, ms) };
  }
}

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
/** The cases of the task's answer, or { reason } when it is not the declared form. */
export function readCases(out) {
  if (!isObj(out) || !Array.isArray(out.must_match) || !Array.isArray(out.must_not_match))
    return { reason: "the cases answer is not { must_match, must_not_match }" };
  const one = c =>
    isObj(c) && typeof c.label === "string" && c.label.trim() !== "" && c.label.length <= LABEL_MAX && isObj(c.profile);
  if (![...out.must_match, ...out.must_not_match].every(one)) return { reason: "a case is not { label, profile }" };
  const must = out.must_match.slice(0, CASES_MAX),
    not = out.must_not_match.slice(0, CASES_MAX);
  if (!must.length && !not.length) return { reason: "the cases answer holds no case" };
  return { must, not };
}

/** The faults of one formula on the cases: { missed: [labels], leaked: [labels] }. A case decide.js cannot run counts as
    missed (must_match) or leaked (must_not_match). Read parts are read at 7, as in the validator's run. `today` (the request's
    date, YYYY-MM-DD, the one the cases task was given) is the engine's date: a role of a case still open ends at its year. */
export function faultsOf(formula, cases, decide, today) {
  const readings = {};
  (formula.parts || []).forEach(pt => {
    if (pt.kind === "read") readings[pt.key] = 7;
  });
  const hit = profile => {
    try {
      const r = decide.crit(formula, profile, { readings, now: today });
      return formula.type === "must" ? r.pass === true : Number(r.score) > 0;
    } catch {
      return null;
    }
  };
  return {
    missed: cases.must.filter(c => hit(c.profile) !== true).map(c => c.label),
    leaked: cases.not.filter(c => hit(c.profile) !== false).map(c => c.label)
  };
}
const count = f => f.missed.length + f.leaked.length;

/** The proposals with check, after at most one cases call and one second writer call. `proposals` are the route's (stamped). */
export async function selfCheck(ctx, { text, kind, today, proposals, writerStep, validateOptions }) {
  let sample = false;
  if (!proposals.length) return { proposals, sample };
  const decide = loadDecide();
  const no = reason => ({
    proposals: proposals.map(p => ({
      ...p,
      check: { ran: false, cases: 0, missed: [], leaked: [], rewritten: false, reason }
    })),
    sample
  });
  if (!decide) return no("decide.js could not be loaded");
  const name = proposals
    .map(p => p.name)
    .join("; ")
    .slice(0, 400);
  const got = await callStep(CASES_STEP, { text, kind, name, today }, CASES_TIMEOUT_MS);
  if (!got.ok) {
    console.error(`${LOG} req=${ctx.requestId} write-formula: self-check skipped, ${got.reason}`);
    return no(got.reason);
  }
  sample = got.sample;
  const cases = readCases(got.out);
  if (cases.reason) {
    console.error(`${LOG} req=${ctx.requestId} write-formula: self-check skipped, ${cases.reason}`);
    return no(cases.reason);
  }
  const n = cases.must.length + cases.not.length;
  const first = proposals.map(p => ({ p, f: faultsOf(p.formula, cases, decide, today), rewritten: false }));
  const done = list => ({
    proposals: list.map(({ p, f, rewritten }) => ({
      ...p,
      check: { ran: true, cases: n, missed: f.missed, leaked: f.leaked, rewritten }
    })),
    sample
  });
  if (!first.some(x => count(x.f))) return done(first);

  /* ONE second writer call: only the cases that went wrong in any proposal, with their fault */
  const missed = new Set(first.flatMap(x => x.f.missed)),
    leaked = new Set(first.flatMap(x => x.f.leaked));
  const input = {
    text,
    kind,
    today,
    must_match: cases.must
      .filter(c => missed.has(c.label))
      .map(c => ({ label: c.label, profile: c.profile, fault: "missed" })),
    must_not_match: cases.not
      .filter(c => leaked.has(c.label))
      .map(c => ({ label: c.label, profile: c.profile, fault: "leaked" }))
  };
  const again = await callStep(writerStep, input, REWRITE_TIMEOUT_MS);
  if (!again.ok) {
    console.error(`${LOG} req=${ctx.requestId} write-formula: second call failed, first rules kept: ${again.reason}`);
    return done(first);
  }
  sample = sample || again.sample;
  const v = validateProposal(again.out, { text, kind, decide, ...validateOptions });
  if (!v.ok) {
    console.error(`${LOG} req=${ctx.requestId} write-formula: second answer refused, first rules kept`);
    return done(first);
  }
  const second = stampOn() ? v.proposals.map(p => ({ ...p, formula: stampFormula(p.formula) })) : v.proposals;
  return done(
    first.map((x, i) => {
      const twin = second.find(s => s.source === x.p.source) ?? (second.length === proposals.length ? second[i] : null);
      if (!twin) return x;
      const f = faultsOf(twin.formula, cases, decide, today);
      return count(f) < count(x.f) ? { p: twin, f, rewritten: true } : x;
    })
  );
}
