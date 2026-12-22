/* Use case: the view boxes of the People table (screen `people-views`): sort, group, fields, save as a view.

   In: db, { memberId, needId }.
   Computation: the one statement; the fields are the fixed columns of the table, then one column per
   criterion of the need (its text, must-have or nice-to-have). The caller's own saved views.
   Out: { need, views, fields, sortFields, groupFields, statuses, stages, defaultList }. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { PeopleArgs } from "./read-statement.mjs" */
import { readPeopleData } from "./read-statement.mjs";
import { listPayload } from "./read-people.mjs";
import { PEOPLE_STATUSES, PEOPLE_STAGES } from "../../../../src/contracts/screens/api-people.mjs";

export const FACT_FIELDS = [
  ["name", "Name"],
  ["score", "Match"],
  ["status", "Status"],
  ["stage", "Stage"],
  ["source", "Source"],
  ["lastContact", "Last contact"],
  ["location", "Location"],
  ["headline", "Role"],
  ["experience", "Years"]
];
export const SORT_FIELDS = ["score", "name", "status", "stage", "lastContact", "experience"];
export const GROUP_FIELDS = ["status", "stage", "source"];
export const DEFAULT_LIST = {
  filters: [],
  sort: [{ field: "score", dir: "desc" }],
  group: null,
  fields: ["name", "score", "status", "source", "lastContact"],
  selection: []
};

/** @param {Database} db @param {PeopleArgs} args */
export async function readPeopleViews(db, { memberId, needId }) {
  const raw = await readPeopleData(db, { memberId, needId });
  const { payload } = listPayload(raw, needId);
  const criteria = payload.need ? payload.need.criteria : [];
  return {
    need: payload.need,
    views: payload.views,
    fields: [
      ...FACT_FIELDS.map(([key, label]) => ({ key, label, kind: "fact", priority: null })),
      ...criteria.map(c => ({ key: `criterion:${c.id}`, label: c.text, kind: "criterion", priority: c.priority }))
    ],
    sortFields: SORT_FIELDS,
    groupFields: GROUP_FIELDS,
    statuses: [...PEOPLE_STATUSES],
    stages: [...PEOPLE_STAGES],
    defaultList: DEFAULT_LIST
  };
}
