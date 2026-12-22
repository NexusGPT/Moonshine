/* Use case: the People list of one need (screen `people`).

   In: db, { memberId, needId (null: the caller's latest open need) }.
   Computation: the one statement (read-statement.mjs), then shape-list.mjs (domain order, rule words).
   A need asked by id that the caller may not see (or that does not exist) -> not-found.
   Out: the `people` payload: need, needs, rows, ruledOut, crm, counts, views, timeZone. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { PeopleArgs, ListRaw, RecordRaw, RawPerson } from "./read-statement.mjs" */
import { readPeopleData } from "./read-statement.mjs";
import { shapeList } from "./shape-list.mjs";
import { PeopleRefusal } from "./refusal.mjs";
import { PEOPLE_TIME_ZONE } from "../../../../src/contracts/screens/api-people.mjs";

/** @param {ListRaw} raw @param {string | null} needId */
export function listPayload(raw, needId) {
  if (needId && !raw.need) throw new PeopleRefusal("not-found", "No need with this id that you may see", "needId");
  const list = shapeList({ need: raw.need, people: raw.people, crm: raw.crm });
  return {
    payload: {
      need: raw.need,
      needs: raw.needs,
      rows: list.rows,
      ruledOut: list.ruledOut,
      crm: list.crm,
      counts: list.counts,
      views: raw.views,
      timeZone: PEOPLE_TIME_ZONE
    },
    extras: list.extras
  };
}

/** @param {Database} db @param {PeopleArgs} args */
export async function readPeople(db, { memberId, needId }) {
  const raw = await readPeopleData(db, { memberId, needId });
  return listPayload(raw, needId).payload;
}
