/* A CRM need (opportunity) to its row of crm_opportunity. The full record (getOpportunityInformation) adds the description. */

import { attrsOf, idOf, text, int, isoTs, isoDay, relId, arr } from "./common.mjs";

/** @param {unknown} row a record of the CRM */
export function mapOpportunityList(row) {
  const a = attrsOf(row);
  return {
    crm_id: idOf(row),
    reference: text(a.reference),
    title: text(a.title) ?? "",
    state: int(a.state),
    type_of: int(a.typeOf),
    company_id: relId(row, "company"),
    contact_id: relId(row, "contact"),
    main_manager_id: relId(row, "mainManager"),
    place: text(a.place),
    start_date: isoDay(a.startDate),
    end_date: isoDay(a.endDate),
    duration: text(a.duration),
    answer_date: isoDay(a.answerDate),
    closing_date: isoDay(a.closingDate),
    expertise_area: text(a.expertiseArea),
    activity_areas: arr(a.activityAreas),
    tools: arr(a.tools),
    active_positionings: int(a.numberOfActivePositionings),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate),
    raw: row
  };
}

/** @param {unknown} info the full record */
export function mapOpportunityDetail(info) {
  const a = attrsOf(info);
  return {
    crm_id: idOf(info),
    reference: text(a.reference),
    title: text(a.title),
    state: int(a.state),
    type_of: int(a.typeOf),
    place: text(a.place),
    start_date: isoDay(a.startDate),
    end_date: isoDay(a.endDate),
    duration: text(a.duration),
    answer_date: isoDay(a.answerDate),
    closing_date: isoDay(a.closingDate),
    expertise_area: text(a.expertiseArea),
    activity_areas: Array.isArray(a.activityAreas) ? a.activityAreas : null,
    tools: Array.isArray(a.tools) ? a.tools : null,
    active_positionings: int(a.numberOfActivePositionings),
    description: text(a.description),
    information: info
  };
}
