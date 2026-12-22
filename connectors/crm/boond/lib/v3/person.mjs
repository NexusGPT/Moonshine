/* One person (GET /api/v3/crm/person?id=): getCandidateInformation + getCandidateTechnicalData, or the
   resource twins; 2 calls, kept 5 minutes in this process. The only answer that holds an email and a phone. */

import { callCrm } from "../call.mjs";
import { detailCache } from "./cache.mjs";
import { personKey } from "./ids.mjs";
import { toPerson } from "./map-person.mjs";

const ACTIONS = {
  candidate: ["getCandidateInformation", "getCandidateTechnicalData"],
  resource: ["getResourceInformation", "getResourceTechnicalData"]
};

/** @param {{ execute: import("../call.mjs").Execute, now: () => Date }} deps @param {string} id */
export async function readPerson(deps, id) {
  const { kind, crmId } = personKey(id);
  const at = deps.now().getTime();
  const cacheKey = `${kind}:${crmId}`;
  const kept = detailCache.person.get(cacheKey, at);
  if (kept) return kept;
  const [infoAction, techAction] = ACTIONS[kind];
  const info = await callCrm(deps, infoAction, { id: crmId });
  const tech = await callCrm(deps, techAction, { id: crmId });
  const person = toPerson(info.data, tech.data, kind, info.included, at);
  detailCache.person.set(cacheKey, person, at);
  return person;
}
