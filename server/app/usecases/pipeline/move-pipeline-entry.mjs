/* Action move-pipeline-entry { entryId, stage, interviewAt? }. One transaction:
   1. lock every pipeline row of the entry's need (the presentation limit is per need), read the entry;
      unknown → 404. Who may move: the entry's member, or a partner → else 403.
   2. signed choice 12: a move to Presented or Accepted while PRESENTED_MAX OTHER rows of the need already
      stand at Presented or Accepted → 422 "Two profiles at most. Ask the client for a third place".
   3. stage = the new stage, stageDates[stage] = now (a move to the same stage keeps its date);
      interviewAt: absent = unchanged, null = cleared.
   Out: { entry, from, changes, notify } — the route publishes after the commit. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { Me, DbArgs, ActionInput } from "../types.ts" */
/** @import { PipelineEntry } from "../../../../src/contracts/types.ts" */
import { refuse, change } from "../dashboard/action-error.mjs";
import { PRESENTED_MAX, THIRD_PRESENTATION_REFUSAL } from "../../../../src/contracts/screens/api-pipeline.mjs";

const PRESENTING = ["Presented", "Accepted"];

/** @param {DbArgs<ActionInput<"move-pipeline-entry">>} args */
export async function movePipelineEntry({ db, me, input, now }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<{ needId: string }>} */
    const found = await tx.query("select need_id from pipeline_entry where id = $1", [input.entryId]);
    if (!found.rows[0]) refuse("not-found", "This card no longer exists.", "entryId");
    /** @type {Rows<Pick<PipelineEntry, "id" | "personId" | "needId" | "memberId" | "stage" | "stageDates" | "interviewAt">>} */
    const { rows } = await tx.query(
      "select id, person_id, need_id, member_id, stage, stage_dates, interview_at from pipeline_entry where need_id = $1 order by id for update",
      [found.rows[0].needId]
    );
    const entry = rows.find(r => r.id === input.entryId);
    if (!entry) refuse("not-found", "This card no longer exists.", "entryId");
    if (entry.memberId !== me.member.id && me.role !== "partner")
      refuse("forbidden", "Only the member who follows this person, or a partner, moves this card.", "entryId");
    if (PRESENTING.includes(input.stage) && !PRESENTING.includes(entry.stage)) {
      const presented = rows.filter(r => r.id !== entry.id && PRESENTING.includes(r.stage)).length;
      if (presented >= PRESENTED_MAX) refuse("refused", THIRD_PRESENTATION_REFUSAL, "stage");
    }
    const stageDates = entry.stage === input.stage ? entry.stageDates : { ...entry.stageDates, [input.stage]: now };
    const interviewAt = input.interviewAt === undefined ? entry.interviewAt : input.interviewAt;
    await tx.query(
      "update pipeline_entry set stage = $2, stage_dates = $3::jsonb, interview_at = $4::timestamptz where id = $1",
      [entry.id, input.stage, JSON.stringify(stageDates), interviewAt]
    );
    const changes = [];
    if (entry.stage !== input.stage) {
      changes.push(change("pipeline-entry", entry.id, "stage", entry.stage, input.stage));
      changes.push(change("pipeline-entry", entry.id, "stageDates", entry.stageDates, stageDates));
    }
    if (entry.interviewAt !== interviewAt)
      changes.push(change("pipeline-entry", entry.id, "interviewAt", entry.interviewAt, interviewAt));
    return {
      id: entry.id,
      entry: { ...entry, stage: input.stage },
      from: entry.stage,
      changes,
      notify: [...new Set([me.member.id, entry.memberId])]
    };
  });
}
