/* Use cases: the candidate record (screen `candidate`), the peek (screen `peek`) and the split
   (screen `people-split`). Each is ONE statement (read-statement.mjs) and the pure record step.

   candidate    In: { memberId, needId, personId }. Out: the record.
   peek         Out: the record + the decision as People shows it ("Kept" / "Skipped", who, when, why)
                + the latest note on the person.
   people-split In: { memberId, needId, personId (null: the first person of the list) }. Out: the list of the
                need + selectedId + the selected person's record (null when the list is empty). */

/** @import { Database } from "../../db/database.mjs" */
/** @import { PeopleArgs } from "./read-statement.mjs" */
import { readPeopleData } from "./read-statement.mjs";
import { recordOf } from "./record.mjs";
import { listPayload } from "./read-people.mjs";

/** @param {Database} db @param {PeopleArgs} args */
export async function readCandidate(db, { memberId, needId, personId }) {
  const raw = await readPeopleData(db, { memberId, needId, personId, withRecord: true });
  return recordOf(raw, needId).record;
}

/** @param {Database} db @param {PeopleArgs} args */
export async function readPeek(db, { memberId, needId, personId }) {
  const raw = await readPeopleData(db, { memberId, needId, personId, withRecord: true });
  const { record } = recordOf(raw, needId);
  const r = record.row;
  const decision =
    r && r.decision && r.decisionBy && r.decisionAt
      ? {
          kind: r.decision,
          label: r.decision === "keep" ? "Kept" : "Skipped",
          reason: r.decisionReason,
          by: r.decisionBy,
          at: r.decisionAt
        }
      : null;
  return { ...record, decision, latestNote: raw.notes[0] ?? null };
}

/** The split: $3 null opens on the best scored person of the main list (sql-candidate.mjs, tp). */
/** @param {Database} db @param {PeopleArgs} args */
export async function readPeopleSplit(db, { memberId, needId, personId }) {
  const raw = await readPeopleData(db, { memberId, needId, personId, withRecord: true });
  if (!raw.person && !personId) {
    const { payload } = listPayload(raw, needId);
    return { ...payload, selectedId: null, record: null };
  }
  const { list, record } = recordOf(raw, needId);
  return { ...list, selectedId: record.person.id, record };
}
