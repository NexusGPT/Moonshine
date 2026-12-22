/* HistoryLine and ClientLine (docs/CRM-MAP.md). */

import { ACTION_TYPE, COMPANY_STATE, CLIENT_COMPANY_STATE, coded } from "./codes.mjs";
import { checked, text, isoDay } from "./map-common.mjs";

export const MAX_HISTORY = 50;
/** The label of an action type that is not in the code list of that kind of person (the code stays). */
export const OTHER_ACTION = "Other";

/** HistoryLine: { date, type: { code, label }, text, mine: false }. The label comes from the action list of the
    person's kind (candidate or resource); a code that list does not hold reads "Other". */
/** @param {unknown} raw @param {string} kind */
export function toHistoryLine(raw, kind) {
  const row = checked(raw, "action");
  const a = row.attributes;
  const type = coded(ACTION_TYPE[kind], a.typeOf);
  return {
    date: isoDay(a.startDate) ?? isoDay(a.creationDate),
    type: type && type.label === null ? { code: type.code, label: OTHER_ACTION } : type,
    text: text(a.text),
    mine: false
  };
}

/** The history of one person, newest first, at most 50 lines. */
export const historyOf = (/** @type {unknown[]} */ rows, /** @type {string} */ kind) =>
  rows
    .map(r => toHistoryLine(r, kind))
    .sort((x, y) => (y.date ?? "").localeCompare(x.date ?? ""))
    .slice(0, MAX_HISTORY);

/** ClientLine: { id, name, state, isClient, picture, area, town }. */
/** @param {unknown} raw */
export function toClientLine(raw) {
  const row = checked(raw, "company");
  const a = row.attributes;
  const state = coded(COMPANY_STATE, a.state);
  return {
    id: `company:${row.id}`,
    name: text(a.name),
    state,
    isClient: state !== null && state.code === CLIENT_COMPANY_STATE,
    picture: text(a.thumbnail),
    area: text(a.expertiseArea),
    town: text(a.town)
  };
}
