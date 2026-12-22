/* NeedLine (docs/CRM-MAP.md "NeedLine") from a CRM opportunity row (searchOpportunities or
   getOpportunityInformation), and the need's text. */

import { OPPORTUNITY_STATE, OPEN_OPPORTUNITY_STATES, coded } from "./codes.mjs";
import { checked, text, isoDay, related, nameOf } from "./map-common.mjs";

const START_TEXT_MAX = 40;

/** The start CRM gives as a word ("immediate" on 49 of 50 needs read live): first letter upper case, at most 40
    characters; null when empty. Used only when the value is not an ISO day. */
/** @param {unknown} v */
export function startWord(v) {
  const t = text(v);
  if (!t) return null;
  const cut = t.slice(0, START_TEXT_MAX);
  return cut[0].toUpperCase() + cut.slice(1);
}

/** @param {unknown} raw @param {unknown} included */
export function toNeedLine(raw, included) {
  const row = checked(raw, "need");
  const a = row.attributes;
  const company = related(row, "company", included);
  const companyRef = row.relationships?.company?.data;
  const manager = related(row, "mainManager", included);
  const state = coded(OPPORTUNITY_STATE, a.state);
  return {
    id: `opportunity:${row.id}`,
    title: text(a.title),
    reference: text(a.reference),
    client:
      companyRef && companyRef.id !== undefined && companyRef.id !== null
        ? { id: `company:${companyRef.id}`, name: nameOf(company) }
        : null,
    place: text(a.place),
    start: isoDay(a.startDate),
    startText: isoDay(a.startDate) ? null : startWord(a.startDate),
    received: isoDay(a.creationDate),
    state,
    open: state !== null && OPEN_OPPORTUNITY_STATES.includes(state.code),
    manager: nameOf(manager) ? { name: nameOf(manager) } : null
  };
}

/** `description`, then `criteria` when filled, joined by a blank line; null when both are empty. */
/** @param {{ attributes?: { [name: string]: unknown } } | null | undefined} raw */
export function needText(raw) {
  const a = raw?.attributes ?? {};
  const parts = [text(a.description), text(a.criteria)].filter(Boolean);
  return parts.length ? parts.join("\n\n") : null;
}
