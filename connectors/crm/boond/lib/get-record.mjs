/* getRecord(personId): the CRM record of one person, or null.
   - personId not of the form candidate:<id> / resource:<id> (an Moonshine id): null, no call.
   - getCandidate / getResource { id }: a 404 gives null.
   - getCandidateActions / getResourceActions { id }: the latest interview action gives interviewNotes
     (its text), recordedAt (its startDate) and lastInterview (that day). */

import { filled } from "../../sample/lib/rows.mjs";
import { callCrm, getOrNull } from "./call.mjs";
import { parseKey, toPerson, toRecord, latestInterview } from "./map.mjs";

const GET = { candidate: "getCandidate", resource: "getResource" };
export const ACTIONS_OF = { candidate: "getCandidateActions", resource: "getResourceActions" };

/** @param {{ execute: import("./call.mjs").Execute }} deps @param {string} personId */
export async function getRecord(deps, personId) {
  const id = filled(personId, "personId");
  const key = parseKey(id);
  if (!key) return null;
  const got = await getOrNull(deps, GET[key.kind], { id: key.crmId });
  if (!got || got.data === null) return null;
  const person = toPerson(got.data, key.kind, got.included);
  const acts = await callCrm(deps, ACTIONS_OF[key.kind], { id: key.crmId });
  return toRecord(person, latestInterview(acts.data, key.kind));
}
