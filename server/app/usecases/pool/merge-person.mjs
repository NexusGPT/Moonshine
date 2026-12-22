/* Use case: merge two records of one person (action `merge-person`), in one transaction.

   In: tx, the caller's member id, the parsed input { winnerPersonId, mergedPersonId, factsKept }, now.
   Computation:
     1. both ids resolve to a person (resolve-person.mjs; a CRM record id becomes its person row);
        unknown -> not-found; the same person twice -> invalid;
     2. CRM wins (DATA-MAP person-merge: "CRM wins when one record is a CRM record"): when the
        merged record holds a CRM record and the winner does not -> refused; two CRM records ->
        refused (CRM itself holds that merge);
     3. factsKept names facts taken from the merged record (MERGE_FACTS); an unknown name -> invalid;
        when the winner holds a CRM record, a CRM fact (CRM_FACTS) in factsKept -> refused:
        no choice is offered for it;
     4. the merged person must not already be merged into someone (conflict);
     5. one `person_merge` row (undone false). Nothing else is rewritten: every read resolves an
        active merge (sources, campaigns, contacts of the merged person count for the winner), so the
        undo restores the exact state.
   Out: { mergeId, changes }. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
import { randomUUID } from "node:crypto";
import { MERGE_FACTS, CRM_FACTS } from "../../../../src/contracts/screens/api-pool.mjs";
import { resolvePoolPerson } from "./resolve-person.mjs";
import { PoolRefusal } from "./refusal.mjs";

const TAKEN_SQL = `select id from person_merge where not undone and (merged_person_id = $1 or merged_person_id = $2) limit 1`;
const SAMPLE_SQL = `select bool_or(sample) as sample from person where id = any($1::text[])`;
const INSERT_SQL = `insert into person_merge (id, winner_person_id, merged_person_id, facts_kept, "by", at, undone, sample)
  values ($1, $2, $3, $4, $5, $6, false, $7)`;

/** @param {Queryable} tx @param {{ memberId: string, input: ActionInput<"merge-person">, now: string }} args */
export async function mergePerson(tx, { memberId, input, now }) {
  const bad = input.factsKept.filter(f => !MERGE_FACTS.some(m => m === f));
  if (bad.length) throw new PoolRefusal("invalid", `unknown fact: ${bad.join(", ")}`, "factsKept");
  if (input.winnerPersonId === input.mergedPersonId)
    throw new PoolRefusal("invalid", "a merge needs two different records", "mergedPersonId");

  /** @type {Rows<{ id: string }>} */
  const alreadyRows = await tx.query(TAKEN_SQL, [input.mergedPersonId, input.winnerPersonId]);
  const already = alreadyRows.rows[0];
  if (already)
    throw new PoolRefusal("conflict", "one of these records is already merged into another person", "mergedPersonId");
  const winner = await resolvePoolPerson(tx, input.winnerPersonId, now);
  if (!winner)
    throw new PoolRefusal("not-found", `nobody in the pool has the id ${input.winnerPersonId}`, "winnerPersonId");
  const merged = await resolvePoolPerson(tx, input.mergedPersonId, now);
  if (!merged)
    throw new PoolRefusal("not-found", `nobody in the pool has the id ${input.mergedPersonId}`, "mergedPersonId");
  if (winner.personId === merged.personId)
    throw new PoolRefusal("conflict", "these two records are already one person", "mergedPersonId");

  if (winner.crmId && merged.crmId)
    throw new PoolRefusal("refused", "both records are CRM records: merge them in CRM", "mergedPersonId");
  if (merged.crmId)
    throw new PoolRefusal(
      "refused",
      "CRM is the record of truth: keep the CRM record and merge the other into it",
      "winnerPersonId"
    );
  if (winner.crmId) {
    const locked = input.factsKept.filter(f => CRM_FACTS.some(c => c === f));
    if (locked.length)
      throw new PoolRefusal("refused", `CRM wins for ${locked.join(", ")}: this fact comes from CRM`, "factsKept");
  }

  /** @type {Rows<{ id: string }>} */
  const takenRows = await tx.query(TAKEN_SQL, [merged.personId, winner.personId]);
  const taken = takenRows.rows[0];
  if (taken)
    throw new PoolRefusal("conflict", "one of these records is already merged into another person", "mergedPersonId");

  /** @type {Rows<{ sample: boolean | null }>} */
  const samples = await tx.query(SAMPLE_SQL, [[winner.personId, merged.personId]]);
  const sample = samples.rows[0].sample ?? true;
  const mergeId = `merge-${randomUUID()}`;
  const factsKept = [...new Set(input.factsKept)];
  await tx.query(INSERT_SQL, [
    mergeId,
    winner.personId,
    merged.personId,
    JSON.stringify(factsKept),
    memberId,
    now,
    sample
  ]);
  return {
    mergeId,
    changes: [
      ...winner.created,
      ...merged.created,
      { record: "person-merge", id: mergeId, field: "mergedPersonId", before: null, after: merged.personId },
      { record: "person-merge", id: mergeId, field: "winnerPersonId", before: null, after: winner.personId }
    ]
  };
}
