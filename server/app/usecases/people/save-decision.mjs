/* Use case: keep or skip a person for a need (action `save-decision`), inside the route's ONE transaction.

   In: tx, { memberId (signed-in person), input { needId, personId, kind, reason }, now }.
   Computation:
     1. the need must be one the caller may see (VISIBLE_NEEDS_CTE), else not-found;
     2. the person must be on the need's list (an evaluation row) or be a CRM record of the need's unit,
        else refused; a person ruled out and not brought back -> refused ("Bring this person back first");
     4. one `decision` row (a history: the latest row wins);
     5. A skip changes no pipeline row.
   Out: { decisionId, changes, entry: { id, created } | null, previous }. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
/** @import { Change } from "../../../../src/contracts/types.ts" */
import { randomUUID } from "node:crypto";
import { VISIBLE_NEEDS_CTE } from "../search/sql.mjs";
import { resolvePoolPerson } from "../pool/resolve-person.mjs";
import { PeopleRefusal } from "./refusal.mjs";
import { productName } from "../../../settings/load.mjs";

const NEED_SQL = `with ${VISIBLE_NEEDS_CTE.trim()} select id, unit, sample from vis_need where id = $2`;
const ON_LIST_SQL = `select
  exists (select 1 from evaluation where need_id = $1 and person_id = $2) as listed,
  (select r.id from ruled_out r where r.need_id = $1 and r.person_id = $2 and r.brought_back is null order by r.at desc limit 1) as ruled_out_id,
  exists (select 1 from source s join crm_record b on b.id = s.detail
          where s.kind = 'CRM' and s.person_id = $2 and lower(btrim(b.unit)) = lower(btrim($3::text))) as crm_of_unit`;
const LAST_SQL = `select kind from decision where need_id = $1 and person_id = $2 order by at desc, id desc limit 1`;
const INSERT_DECISION = `insert into decision (id, need_id, person_id, member_id, kind, reason, at, sample) values ($1, $2, $3, $4, $5, $6, $7, $8)`;
const INSERT_ENTRY = `insert into pipeline_entry (id, person_id, need_id, member_id, stage, stage_dates, interview_at, notes, sample)
  values ($1, $2, $3, $4, 'Sourced', $5, null, null, $6) on conflict (person_id, need_id) do nothing returning id`;

/** @param {Queryable} tx @param {{ memberId: string, input: ActionInput<"save-decision">, now: string }} args */
export async function saveDecision(tx, { memberId, input, now }) {
  /** @type {Rows<{ id: string, unit: string | null, sample: boolean }>} */
  const needs = await tx.query(NEED_SQL, [memberId, input.needId]);
  const need = needs.rows[0];
  if (!need) throw new PeopleRefusal("not-found", "No need with this id that you may see", "needId");
  const who = await resolvePoolPerson(tx, input.personId, now);
  if (!who) throw new PeopleRefusal("not-found", `Nobody in ${productName()} has the id ${input.personId}`, "personId");
  /** @type {Rows<{ listed: boolean, ruledOutId: string | null, crmOfUnit: boolean }>} */
  const onList = await tx.query(ON_LIST_SQL, [need.id, who.personId, need.unit]);
  const on = onList.rows[0];
  if (!on.listed && !on.crmOfUnit)
    throw new PeopleRefusal("refused", "This person is not on the list of this need", "personId");
  if (on.ruledOutId)
    throw new PeopleRefusal(
      "refused",
      "This person is ruled out for this need. Bring this person back first.",
      "personId"
    );

  /** @type {Rows<{ kind: string }>} */
  const lasts = await tx.query(LAST_SQL, [need.id, who.personId]);
  const previous = lasts.rows[0]?.kind ?? null;
  const decisionId = `dec-${randomUUID()}`;
  await tx.query(INSERT_DECISION, [
    decisionId,
    need.id,
    who.personId,
    memberId,
    input.kind,
    input.reason,
    now,
    need.sample
  ]);
  const changes = [
    ...who.created,
    { record: "decision", id: decisionId, field: "kind", before: previous, after: input.kind }
  ];
  let entry = null;
  if (input.kind === "keep") {
    const entryId = `pe-${randomUUID()}`;
    const made = (
      await tx.query(INSERT_ENTRY, [
        entryId,
        who.personId,
        need.id,
        memberId,
        JSON.stringify({ Sourced: now }),
        need.sample
      ])
    ).rows[0];
    if (made) {
      entry = { id: entryId, created: true };
      changes.push({ record: "pipeline-entry", id: entryId, field: "stage", before: null, after: "Sourced" });
    }
  }
  return { decisionId, personId: who.personId, needId: need.id, changes, entry, previous };
}
