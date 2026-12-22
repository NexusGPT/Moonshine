/* GET /api/v3/copy/request?id=opportunity:<n>: one request with its text, read from the copy only, so a need can be made from it without asking CRM.
   The line is the list's line (open-requests.mjs linesOf, with its contact), then text, expertise, activities and tools, then textFrom, startDate, endDate and closingDate.
   text: the stored description when not blank, else the second text field of the stored full record (raw information.attributes.criteria) when not blank, else null;
   textFrom says which ("description", "criteria", null). Only that one field of the stored record is read: never a date of birth, a civility or a picture.
   Not held (null): a removed request, a request of a removed client, a request whose client the copy does not hold, an id the copy does not know. */

import { at } from "../common.mjs";
import { params } from "./common.mjs";
import { text } from "../../../../src/contracts/crm-connector.mjs";
import { LINE_FROM, lineColumns, linesOf } from "./open-requests.mjs";

/** The texts of a stored list, in order, trimmed, no blank, no repeat. `key` reads an object item (a tool is { tool, level }); any other item is left out.
    @param {unknown} v @param {string | null} key */
const textsOf = (v, key) => [
  ...new Set(
    (Array.isArray(v) ? v : []).map(x => text(typeof x === "string" ? x : key ? at(x, key) : null)).filter(Boolean)
  )
];

/** { request } of a held request number, or null. @param {import("../schema.mjs").Queryable} db @param {string} number */
export async function readOneRequest(db, number) {
  const P = params();
  const sql = `select ${lineColumns(P)}, o.description, o.raw #>> '{information,attributes,criteria}' as criteria, o.expertise_area, o.activity_areas, o.tools
    ${LINE_FROM} where o.removed_at is null and o.crm_id = ${P.add(number)}`;
  /** @type {import("../../db/database.mjs").Rows<import("./open-requests.mjs").RequestRow & Pick<import("../schema.mjs").OpportunityRow, "description" | "expertiseArea" | "activityAreas" | "tools"> & { criteria: string | null }>} */
  const { rows } = await db.query(sql, P.list);
  if (!rows.length) return null;
  const [line] = await linesOf(db, rows);
  const r = rows[0];
  const description = typeof r.description === "string" && r.description.trim() ? r.description : null,
    criteria = text(r.criteria);
  return {
    request: {
      ...line,
      text: description ?? criteria,
      expertise: text(r.expertiseArea),
      activities: textsOf(r.activityAreas, null),
      tools: textsOf(r.tools, "tool"),
      textFrom: description ? "description" : criteria ? "criteria" : null,
      startDate: r.startDate ?? null,
      endDate: r.endDate ?? null,
      closingDate: r.closingDate ?? null
    }
  };
}
