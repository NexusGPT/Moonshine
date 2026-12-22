/* A CRM action (a note, an interview) to its row of crm_action. The list's shape was not captured: the record it is about is read from
   `dependsOn` ({ id, type }); a type outside candidate, resource, company, contact, opportunity is "other". about_id is the CRM number of
   that record (a person's key is about_kind + ":" + about_id). */

import { attrsOf, idOf, text, int, isoTs, relId, relType } from "./common.mjs";

const KINDS = new Set(["candidate", "resource", "company", "contact", "opportunity"]);

/** @param {unknown} row a record of the CRM */
export function mapActionList(row) {
  const a = attrsOf(row);
  const type = relType(row, "dependsOn");
  const kind = type !== null && KINDS.has(type) ? type : "other";
  const aboutId = relId(row, "dependsOn");
  return {
    crm_id: idOf(row),
    type_of: int(a.typeOf),
    about_kind: kind,
    about_id: aboutId,
    company_id: kind === "company" ? aboutId : relId(row, "company"),
    body: text(a.text),
    action_date: isoTs(a.startDate),
    created_by: relId(row, "createdBy"),
    main_manager_id: relId(row, "mainManager"),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate) ?? isoTs(a.creationDate),
    raw: row
  };
}
