/* Use case: the People list of one need (screen `people`).

   In: db, { memberId, needId (null: the caller's latest open need) }.
   Computation: the one statement (read-statement.ts), then shape-list.ts (domain order, rule words).
   A need asked by id that the caller may not see (or that does not exist) -> not-found.
   Out: the `people` payload: need, needs, rows, ruledOut, crm, counts, views, timeZone. */

import type { Database } from "../../db/database.ts";
import type { PeopleArgs, ListRaw } from "./read-statement.ts";
import { readPeopleData } from "./read-statement.ts";
import { shapeList } from "./shape-list.ts";
import { PeopleRefusal } from "./refusal.ts";
import { PEOPLE_TIME_ZONE } from "../../../../src/contracts/screens/api-people.ts";

export function listPayload(raw: ListRaw, needId: string | null) {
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

export async function readPeople(db: Database, { memberId, needId }: PeopleArgs) {
  const raw = await readPeopleData(db, { memberId, needId });
  return listPayload(raw, needId).payload;
}
