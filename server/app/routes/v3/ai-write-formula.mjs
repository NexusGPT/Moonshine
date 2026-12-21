/* POST /api/v3/ai/write-formula: the formula writer of the Criteria screen.

   Request  { text: string (1 to 6,000 characters after trim), kind?: "must" | "nice" | null }
            For one release `sentence` is read when `text` is absent; both present: 400 "send text only".
   Answer   200 { available: true, proposals: [{ name, source, formula, ran, trimmed_words, added_words, removed_words }], left_out: [{ source, reason }],
                  failed: [{ source, fault }], reason, sample }   reason is null unless proposals is empty; sample true when a
                  step call of the request was answered by a sample (the canned runner)
            A request that used `sentence` ALSO gets the old { name, formula } of the first kept proposal (or null), so the
            present Criteria screen keeps working.
            400 a wrong request; 401 no caller; 503 the step failed (its folder not ready included), gave no answer in time, or answered something that
            is not { proposals, left_out }. A proposal that fails validateProposal (_ai-formula.mjs) is NOT fatal: it goes
            to `failed` with its fault; the others are kept.
            added_words [{ part, group, word }]: the acronyms of the proposal's source the server added alone, in lower case, to
            its word groups (addAcronymWords in _ai-formula.mjs), before the check and the run; an empty list when none.
            trimmed_words [{ part, group, words }]: the words the server cut from a group that held more than the validator's
            word limit (trimWordGroups), so the proposal is kept and not refused; an empty list when none.
            removed_words [{ part, group, word }]: a code alone ("prince2") the server removed because the source names a level
            right after it ("PRINCE2 Practitioner"; removeLevelledCodes); an empty list when none.

   Step input { text, kind, today }; step output { proposals: [{ name, source, formula }], left_out: [{ source, reason }] }.
   The route runs the AI step write-rule through the step runner (_ai-map.mjs askStep: server/ai/step.mjs runStep and the
   runner the settings name). No body is logged: one line per failed call, and one per failed proposal with its fault
   (a path and a rule, never a text of the request). */

import { resolveCaller } from "../../identity/caller.mjs";
import { askStep, stepReason } from "./_ai-map.mjs";
import { validateProposal, LIMITS, stampOn, stampFormula } from "./_ai-formula.mjs";
import { selfCheckOn, selfCheck } from "./_ai-formula-check.mjs";
import { productName } from "../../../settings/load.mjs";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.mjs";

/** The AI step of the formula writer (ai-steps/write-rule/). */
export const FORMULA_STEP = "write-rule";
/** The time the formula writer may take. */
export const TIMEOUT_MS = 25000;
const TEXT_MAX = LIMITS.textChars;
const NO_PROPOSAL = `${productName()} found no requirement a rule can show in this text.`;
const UNREADABLE = `the AI step ${FORMULA_STEP} answered something ${productName()} cannot read`;
const LOG = "[app:v3-ai]";

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** The writer's first answer: { output, sample }; a failing, late or unreadable step is 503 in words. */
async function runFormulaStep(ctx, input) {
  try {
    return await askStep(FORMULA_STEP, input, TIMEOUT_MS);
  } catch (err) {
    const reason = stepReason(err, FORMULA_STEP, TIMEOUT_MS);
    console.error(`${LOG} req=${ctx.requestId} write-formula: ${reason}`);
    ctx.fail("unavailable", reason);
  }
}

/** The request, checked: { text, kind, old } (old: the request used `sentence`). */
const formulaText = field =>
  z
    .string({ error: `${field} is required` })
    .refine(v => v.trim() !== "", { error: `${field} is required` })
    .refine(v => v.trim().length <= TEXT_MAX, { error: `${field} is at most ${TEXT_MAX} characters` })
    .nullish();

/** The body of write-formula: the criterion's text (or, from an older page, its sentence) and its kind; the answer
    tells which of the two it read (old: true for the sentence). */
export const writeFormulaBodySchema = z.preprocess(
  objectOf,
  z
    .object({
      text: formulaText("text"),
      sentence: formulaText("sentence"),
      kind: z.enum(["must", "nice"], { error: 'kind is "must", "nice" or null' }).nullish()
    })
    // one of the two names, never both
    .superRefine((b, zc) => {
      if (b.text != null && b.sentence != null)
        zc.addIssue({ code: "custom", message: "send text only", path: ["text"] });
      else if (b.text == null && b.sentence == null)
        zc.addIssue({ code: "custom", message: "text is required", path: ["text"] });
    })
    .transform(b => ({ text: (b.text ?? b.sentence).trim(), kind: b.kind ?? null, old: b.text == null }))
);
/** @typedef {z.infer<typeof writeFormulaBodySchema>} WriteFormulaBody */

const answer = (fields, old) => {
  const out = { available: true, proposals: [], left_out: [], failed: [], reason: null, ...fields };
  if (old) {
    const first = out.proposals[0];
    out.name = first ? first.name : null;
    out.formula = first ? first.formula : null;
  }
  return out;
};

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/write-formula",
    handler: async ctx => {
      await caller(ctx);
      const { text, kind, old } = await bodyOf(ctx, writeFormulaBodySchema);
      const today = new Date().toISOString().slice(0, 10),
        options = { addAcronyms: true, trimWords: true, removeLevelled: true };
      const { output: out, sample: firstSample } = await runFormulaStep(ctx, { text, kind, today });
      let sample = firstSample;
      /* A group over the word limit is cut (trimWordGroups), then the acronym alone ("ev" for "EV battery testing") is added
         (addAcronymWords), both in code before the check and the run */
      const v = validateProposal(out, { text, kind, ...options });
      if (!v.ok) {
        console.error(`${LOG} req=${ctx.requestId} write-formula: refused, ${v.fault.split(":")[0]}`);
        ctx.fail("unavailable", UNREADABLE);
      }
      for (const f of v.failed)
        console.error(
          `${LOG} req=${ctx.requestId} write-formula: proposal ${f.index} refused, ${f.fault.replace(/"[^"]*"/g, '"…"')}`
        );
      /* Word rule R2: with the setting APP_FORMULA_WORD_RULE=r2 every part of every returned criterion is stamped { match: "r2" } */
      let proposals = stampOn() ? v.proposals.map(p => ({ ...p, formula: stampFormula(p.formula) })) : v.proposals;
      /* The self-check (_ai-formula-check.mjs): with APP_FORMULA_SELF_CHECK=1 the rules are checked on invented profiles
         (step check-rule), with at most one cases call and one second writer call; off, the answer is exactly as before */
      if (selfCheckOn()) {
        const checked = await selfCheck(ctx, {
          text,
          kind,
          today,
          proposals,
          writerStep: FORMULA_STEP,
          validateOptions: options
        });
        proposals = checked.proposals;
        sample = sample || checked.sample;
      }
      return answer(
        {
          proposals,
          left_out: v.left_out,
          failed: v.failed.map(f => ({ source: f.source, fault: f.fault })),
          reason: v.proposals.length ? null : NO_PROPOSAL,
          sample
        },
        old
      );
    }
  }
];
