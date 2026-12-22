/* A CRM positioning (a person proposed to a need) to its row of crm_positioning. The list's shape was not captured: the person is read
   from `dependsOn` (else `candidate` or `resource`), the need from `opportunity`. */

import { attrsOf, idOf, text, int, isoTs, isoDay, relId, relType, isObject } from "./common.mjs";

/** @param {unknown} row */
function personOf(row) {
  for (const rel of ["dependsOn", "candidate", "resource"]) {
    const id = relId(row, rel);
    if (!id) continue;
    const type = rel === "dependsOn" ? relType(row, rel) : rel;
    if (type === "candidate" || type === "resource") return `${type}:${id}`;
  }
  return null;
}

/** The reason: CRM sends { typeOf, detail }; typeOf is 0 with no reason and 1 to 4 for the two declines (its label is in POSITIONING_REASON), detail is nearly always empty.
    Stored as text: the number when it is over 0, else the detail when filled, else null. A bare value (not an object) is kept as text. */
/** @param {unknown} r */
function reasonOf(r) {
  if (isObject(r)) {
    const n = int(r.typeOf);
    return n !== null && n > 0 ? String(n) : text(r.detail);
  }
  return text(r);
}

/** @param {unknown} row a record of the CRM */
export function mapPositioningList(row) {
  const a = attrsOf(row);
  return {
    crm_id: idOf(row),
    person_id: personOf(row),
    opportunity_id: relId(row, "opportunity"),
    state: int(a.state),
    state_reason: reasonOf(a.stateReason),
    start_date: isoDay(a.startDate),
    end_date: isoDay(a.endDate),
    comments: text(a.informationComments) ?? text(a.comments),
    created_by: relId(row, "createdBy"),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate) ?? isoTs(a.creationDate),
    raw: row
  };
}
