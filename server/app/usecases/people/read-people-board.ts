/* Use case: the People of one need as board columns (screen `people-board`).

   In: db, { memberId, needId, group: 'status' | 'stage' }.
   Computation: the People list (read-people.ts), then one column per status ("To review", "Kept",
   "Skipped") or per stage (the seven stages in board order, then "No stage"), each with its rows in the
   list's order and its count. A column with no row is kept (count 0), so the board has a fixed shape.
   Out: { need, group, columns, counts, views }. */

import type { Database } from "../../db/database.ts";
import type { PeopleArgs } from "./read-statement.ts";
import { readPeopleData } from "./read-statement.ts";
import { listPayload } from "./read-people.ts";
import { PEOPLE_STATUSES, PEOPLE_STAGES } from "../../../../src/contracts/screens/api-people.ts";

const NO_STAGE = "No stage";

export function columnsOf(rows: ReturnType<typeof listPayload>["payload"]["rows"], group: "status" | "stage") {
  const keys = group === "status" ? [...PEOPLE_STATUSES] : [...PEOPLE_STAGES, NO_STAGE];
  const keyOf = (r: ReturnType<typeof listPayload>["payload"]["rows"][number]) =>
    group === "status" ? r.status : (r.stage ?? NO_STAGE);
  return keys.map(key => {
    const inCol = rows.filter(r => keyOf(r) === key);
    return { key, title: key, count: inCol.length, rows: inCol };
  });
}

export async function readPeopleBoard(
  db: Database,
  { memberId, needId, group }: PeopleArgs & { group: "status" | "stage" }
) {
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
