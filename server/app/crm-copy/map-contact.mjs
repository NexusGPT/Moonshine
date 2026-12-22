/* A CRM contact at a client to its row of crm_contact. */

import { attrsOf, idOf, text, int, isoTs, relId } from "./common.mjs";

/** @param {unknown} row a record of the CRM */
export function mapContactList(row) {
  const a = attrsOf(row);
  return {
    crm_id: idOf(row),
    company_id: relId(row, "company"),
    first_name: text(a.firstName),
    last_name: text(a.lastName),
    role: text(a.function),
    department: text(a.department),
    email: text(a.email1),
    phone: text(a.phone1),
    state: int(a.state),
    town: text(a.town),
    country: text(a.country),
    main_manager_id: relId(row, "mainManager"),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate),
    raw: row
  };
}
