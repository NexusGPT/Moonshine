/* "Get full info" for the people who are ticked: one request, and at most 50 people in it. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { str, svcId } from "./base.ts";
import { APPSERVICE } from "../words.ts";
import {
  RN,
  STANDS,
  type Stand,
  changed,
  cost,
  failure,
  isWhole,
  noDot,
  outWords,
  post,
  priceOf,
  take
} from "./contact.ts";

/** at most this many people in one ask */
const BULK_MAX = 50;
/** the people of a tick who can be asked together, and the most it can cost */
export function bulkOf(people: Person[]) {
  const all = people.filter(p => isWhole(p) && p.runId),
    now = all.slice(0, BULK_MAX),
    lite = now.filter(p => p.lite).length;
  cost();
  const each = priceOf(false),
    record = RN.cost ? RN.cost.record : 1;
  return {
    n: all.length,
    now,
    price: `Email and phone from ${APPSERVICE.search}${all.length > BULK_MAX ? ", the first 50 now" : ""}: up to ${now.length * each + lite * record} credits (${each} a person${lite ? `, plus ${record} for ${lite === 1 ? "the 1 person" : `each of the ${lite} people`} whose full record is not read yet` : ""}; a person already asked costs nothing)`
  };
}
/** one request for all of them; those another request is asking are named busy */
export async function askBulk(K: App, now: Person[]) {
  const runId = now[0]?.runId,
    list = now.filter(p => p.runId === runId && STANDS.get(str(p.id))?.k !== "ask");
  if (!list.length) return;
  for (const p of list) STANDS.set(str(p.id), { k: "ask" });
  changed();
  const { status, j, msg } = await post("/api/v3/people-search/person", { runId, ids: list.map(svcId), contact: true });
  if (status !== 200 || !Array.isArray(j?.people)) {
    const s: Stand = status === 409 ? { k: "busy" } : failure(msg, j?.outOfCredits);
    for (const p of list) STANDS.set(str(p.id), s);
    K.toast(s.k === "out" ? outWords(msg) : `${APPSERVICE.searchCap} did not answer: ${noDot(msg)}`);
    return changed();
  }
  const got = new Map(j.people.map(x => [str(x?.id), x])),
    busy = new Set((j.busy || []).map(str));
  let mails = 0,
    phones = 0;
  for (const p of list) {
    const x = got.get(svcId(p)),
      id = str(p.id);
    if (busy.has(svcId(p))) STANDS.set(id, { k: "busy" });
    else if (!x)
      STANDS.set(id, failure(j.error || `${APPSERVICE.search} gave nothing for this person`, j.outOfCredits));
    else {
      take(K, p, x);
      STANDS.delete(id);
      if (str(p.contact?.workEmail)) mails++;
      if (p.contact?.phoneNumbers?.length) phones++;
    }
  }
  K.toast(
    `Full info read: ${mails} ${mails === 1 ? "email" : "emails"} and ${phones} ${phones === 1 ? "phone" : "phones"}${busy.size ? `; ${busy.size} ${busy.size === 1 ? "person is" : "people are"} being asked by another request` : ""}${j.error ? `. ${outWords(typeof j.error === "string" ? j.error : j.error.message)}` : ""}`
  );
  changed();
}
