/* A CRM client (company) to its row of crm_company. The list line gives the columns; the full record (getCompanyInformation) adds
   `staff` and `parent_company_id`. The web domain comes later (domain.mjs). `raw` is the answer as received, minus the three fields. */

import { attrsOf, idOf, text, int, isoTs, relId, plain } from "./common.mjs";

/** @param {unknown} row a record of the CRM */
export function mapCompanyList(row) {
  const a = attrsOf(row);
  const name = text(a.name) ?? "";
  return {
    crm_id: idOf(row),
    name,
    state: int(a.state),
    town: text(a.town),
    country: text(a.country),
    website: text(a.website),
    expertise_area: text(a.expertiseArea),
    phone: text(a.phone1),
    main_manager_id: relId(row, "mainManager"),
    agency_id: relId(row, "agency"),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate),
    raw: row,
    name_search: plain(name)
  };
}

/** The columns the full record adds or refreshes, with the whole answer under `information`. @param {unknown} info */
export function mapCompanyDetail(info) {
  const a = attrsOf(info);
  return {
    crm_id: idOf(info),
    website: text(a.website),
    phone: text(a.phone1),
    expertise_area: text(a.expertiseArea),
    town: text(a.town),
    country: text(a.country),
    state: int(a.state),
    staff: text(a.staff),
    parent_company_id: relId(info, "parentCompany"),
    information: info
  };
}
