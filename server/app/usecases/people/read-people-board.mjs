/* Use case: the People of one need as board columns (screen `people-board`).

   In: db, { memberId, needId, group: 'status' | 'stage' }.
   Computation: the People list (read-people.mjs), then one column per status ("To review", "Kept",
   "Skipped") or per stage (the seven stages in board order, then "No stage"), each with its rows in the
   list's order and its count. A column with no row is kept (count 0), so the board has a fixed shape.
   Out: { need, group, columns, counts, views }. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { PeopleArgs } from "./read-statement.mjs" */
import { readPeopleData } from "./read-statement.mjs";
import { listPayload } from "./read-people.mjs";
import { PEOPLE_STATUSES, PEOPLE_STAGES } from "../../../../src/contracts/screens/api-people.mjs";

const NO_STAGE = "No stage";

/** @param {ReturnType<typeof listPayload>["payload"]["rows"]} rows @param {"status" | "stage"} group */
export function columnsOf(rows, group) {
  const keys = group === "status" ? [...PEOPLE_STATUSES] : [...PEOPLE_STAGES, NO_STAGE];
  const keyOf = (/** @type {ReturnType<typeof listPayload>["payload"]["rows"][number]} */ r) =>
    group === "status" ? r.status : (r.stage ?? NO_STAGE);
  return keys.map(key => {
    const inCol = rows.filter(r => keyOf(r) === key);
    return { key, title: key, count: inCol.length, rows: inCol };
  });
}

/** @param {Database} db @param {PeopleArgs & { group: "status" | "stage" }} args */
export async function readPeopleBoard(db, { memberId, needId, group }) {
  const raw = await readPeopleData(db, { memberId, needId });
  const { payload } = listPayload(raw, needId);
  return {
    need: payload.need,
    group,
    columns: columnsOf(payload.rows, group),
    counts: payload.counts,
    views: payload.views
  };
}
