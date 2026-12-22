/* Action `read-need` { needId }: the AI step read-need (ai-steps/read-need/) reads the client's text into criteria.
   1. The need, when the caller may change it (need-access.mjs).
   2. runStep("read-need", { needText, today }): server/ai/step.mjs with the runner the settings name for the step.
      The input holds the client's text and the day only: no person, no firm name. A step that is not ready or a
      runner that fails answers `unavailable` (`refused` when the runner refused); an output outside
      readNeedOutputSchema answers `internal`.
   3. noNeed → `refused`, nothing written.
   4. ONE transaction: the criteria the step wrote before (origin stated or assumed) are replaced; criteria a member
      added stay; each new criterion carries sample: true when the runner's answer is a sample (the canned runner).
      The first condition of kind deadline that carries a date fills need.deadline.
   5. record.changed to the caller after the commit. Out: ActionResult with one change per criterion and the deadline. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { NeedArgs, ActionInput } from "../types.ts" */
import { randomUUID } from "node:crypto";
import { readNeedOutputSchema } from "../../../../src/contracts/index.mjs";
import { writableNeed, NeedActionError } from "./need-access.mjs";
import { actionDone, change, isoNow } from "./action-result.mjs";
import { faultOf } from "../../db/database.mjs";
import { productName } from "../../../settings/load.mjs";

export const NO_NEED_MESSAGE = `${productName()} found no client need in this text.`;
/** The AI step of this action. */
export const READ_NEED_STEP = "read-need";

const DELETE_READ_SQL = "delete from criterion where need_id = $1 and origin <> 'added' returning id, text";
const INSERT_SQL = `insert into criterion (id, need_id, text, priority, factor, origin, quote, confirmed_by_client, sample)
  select x.id, $1, x.text, x.priority, x.factor, x.origin, x.quote, false, $3
  from jsonb_to_recordset($2::jsonb) as x(id text, text text, priority text, factor text, origin text, quote text)`;
const DEADLINE_SQL = "update need set deadline = $2 where id = $1";

/** The runner of an AI step: answers { output, sample }.
    @typedef {(name: string, input: { needText: string, today: string }) => Promise<{ output: unknown, sample?: boolean }>} RunStep */

/** The step's answer, or a NeedActionError with a plain reason (never the input, never a setting's value). */
/** @param {RunStep} runStep @param {{ needText: string, today: string }} input */
async function askStep(runStep, input) {
  let got;
  try {
    got = await runStep(READ_NEED_STEP, input);
  } catch (e) {
    const fault = faultOf(e);
    const code = fault.code === "refused" ? "refused" : "unavailable";
    const reason =
      fault.name === "StepError"
        ? `the AI step ${READ_NEED_STEP} is not ready on this server`
        : code === "refused"
          ? `the AI step ${READ_NEED_STEP} refused the request`
          : `the AI step ${READ_NEED_STEP} could not be reached`;
    throw Object.assign(new NeedActionError(code, reason, null), {
      stepError: String(e instanceof Error ? e.message : e)
    });
  }
  const p = readNeedOutputSchema.safeParse(got?.output);
  if (!p.success)
    throw Object.assign(
      new NeedActionError(
        "internal",
        `the AI step ${READ_NEED_STEP} answered something ${productName()} cannot read`,
        null
      ),
      { stepError: p.error.issues[0]?.message ?? "outside the schema" }
    );
  return { output: p.data, sample: got.sample === true };
}

/** @param {NeedArgs<ActionInput<"read-need">> & { runStep: RunStep }} args */
export async function readNeed({ db, memberId, input, runStep, publish, now }) {
  const need = await writableNeed(db, memberId, input.needId);
  const at = isoNow(now);
  const { output, sample } = await askStep(runStep, { needText: need.clientText, today: at.slice(0, 10) });
  if (output.noNeed) throw new NeedActionError("refused", NO_NEED_MESSAGE, null);

  const rows = output.criteria.map(c => ({
    id: `crit-${randomUUID()}`,
    text: c.text.trim(),
    priority: c.priority,
    factor: c.factor,
    origin: c.origin,
    quote: c.quote
  }));
  const deadline = output.conditions.find(c => c.kind === "deadline" && c.date)?.date ?? null;

  const changes = await db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<{ id: string, text: string }>} */
    const deleted = await tx.query(DELETE_READ_SQL, [need.id]);
    const removed = deleted.rows;
    if (rows.length) await tx.query(INSERT_SQL, [need.id, JSON.stringify(rows), sample]);
    const out = [
      ...removed.map(r => change("criterion", r.id, "text", r.text, null)),
      ...rows.map(r => change("criterion", r.id, "text", null, r.text))
    ];
    if (deadline && deadline !== need.deadline) {
      await tx.query(DEADLINE_SQL, [need.id, deadline]);
      out.push(change("need", need.id, "deadline", need.deadline, deadline));
    }
    return out;
  });
  return actionDone({ action: "read-need", at, record: "need", id: need.id, changes, memberId, publish });
}
