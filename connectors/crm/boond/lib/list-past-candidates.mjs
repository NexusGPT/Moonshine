/* listPastCandidates({ text }): CRM candidates whose full name holds the words of `text`.
   One call: searchCandidates { keywords: text, keywordsType: "fullName", returnMoreData: "previousAction",
   sort: "updateDate", order: "desc", page: 1, maxResults: 50 }. An empty text sends no keywords and gives
   the 50 candidates updated last (never the whole table). lastInterview = the previous action's day when
   that action is an interview type (assumption). Latest interview first. */

import { CrmAdapterError } from "../../sample/lib/errors.mjs";
import { callCrm } from "./call.mjs";
import { toPerson, byLastInterview } from "./map.mjs";
import { MAX_ROWS } from "./constants.mjs";

/** @param {{ execute: import("./call.mjs").Execute }} deps @param {{ text: string }} args */
export async function listPastCandidates(deps, args) {
  const text = args?.text;
  if (typeof text !== "string")
    throw new CrmAdapterError("invalid", "text must be a text (empty for the latest past candidates).", {
      field: "text"
    });
  /** @type {Record<string, unknown>} */
  const input = {
    keywordsType: "fullName",
    returnMoreData: "previousAction",
    sort: "updateDate",
    order: "desc",
    maxResults: MAX_ROWS
  };
  if (text.trim()) input.keywords = text.trim();
  const { data, included } = await callCrm(deps, "searchCandidates", input);
  return (Array.isArray(data) ? data : []).map(r => toPerson(r, "candidate", included)).sort(byLastInterview);
}
