/* The opt-outs job: each person this app holds as said no reaches the team's own do-not-contact list at the messaging service, for
   a messaging connector that offers optOut() (server/connectors/contracts/messaging.mjs); with any other connector it has nothing to do.
   The list is the agency's own: the service keeps one per customer team, by the key, never another company's and never shared.
   Said no, read from the rows at each tick, so no place that writes a "no" can be missed:
     - a thread of the person closed as refused (usecases/inbox/close-thread.mjs: a recruiter's "said no", and an opt-out reply);
     - a rule of contact on the person for the whole firm (rule_of_contact, target person, scope firm); a team's own rule stays the
       team's, since the list is the whole agency's;
     - the CRM's "Do not contact" mark (crm_person.do_not_contact), only with a real CRM (crm-copy.mjs reads the same mode).
   Never a sample row, never a person with no LinkedIn profile address; one person once, by their LinkedIn handle (found/identity.mjs).
   The outbox: the app_state row LEDGER_KEY { sent: { <handle>: at }, refused: { <handle>: at }, failed: { <handle>: at } }. Each tick asks
   the handles neither sent nor refused, at most PER_TICK, those that failed before last, and writes the row after each answer. An
   outage, a rate limit, a missing key or a refusal of the service stops the tick with nothing written for that person: the rest go
   at the next tick. An address the connector itself refuses (invalid) is kept as refused and not asked again. Nothing is ever taken
   off the list, neither here nor at the service, whatever happens to the "no" in this app. */

import { readDoc, JOB_WRITER } from "./docs.mjs";
import { handleOfValue } from "../found/identity.mjs";
import { crmMode } from "../../../src/contracts/crm-connector.mjs";

export const LEDGER_KEY = "@server/opt-outs";
/** The most people asked a tick. */
export const PER_TICK = 25;
const LOG = "[app:schedule] opt-outs:";
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const SAID_NO_SQL = (crm) => `select p.profile_url as url from person p
  where not p.sample and p.profile_url is not null
    and (exists (select 1 from thread t where t.person_id = p.id and t.status = 'refused' and not t.sample)
      or exists (select 1 from rule_of_contact r where not r.sample and r.scope = 'firm' and r.target->>'kind' = 'person' and r.target->>'personId' = p.id))
  ${crm ? "union select b.linkedin_url from crm_person b where b.do_not_contact and b.linkedin_url is not null" : ""}
  order by 1`;
const STOPPED = { unavailable: "the messaging service did not answer", "rate-limited": "the messaging service asks to wait", busy: "the messaging service is busy",
  "not-connected": "the messaging connection has no key", refused: "the messaging service refused one of them" };

/**
 * @param {{ db: object, messaging: object, crm?: { mode?: string }, now?: Date }} o
 * @returns {Promise<{ ok: boolean, note: string }>}
 */
export async function runOptOuts({ db, messaging, crm = {}, now = new Date() }) {
  if (typeof messaging?.optOut !== "function") return { ok: true, note: "the messaging connector keeps no do-not-contact list" };
  const kept = (await readDoc(db, LEDGER_KEY))?.value ?? {};
  const book = (k) => ({ ...(kept[k] && typeof kept[k] === "object" ? kept[k] : {}) });
  const ledger = { sent: book("sent"), refused: book("refused"), failed: book("failed") };
  const withCrm = (crm.mode ?? crmMode()) === "real" && (await db.query("select to_regclass('public.crm_person') is not null as crm")).rows[0]?.crm === true;
  const handles = [...new Set((await db.query(SAID_NO_SQL(withCrm))).rows.map((r) => handleOfValue(r.url)).filter(Boolean))]
    .filter((h) => !Object.hasOwn(ledger.sent, h) && !Object.hasOwn(ledger.refused, h))
    .sort((a, b) => Number(Object.hasOwn(ledger.failed, a)) - Number(Object.hasOwn(ledger.failed, b)));
  const at = now.toISOString();
  let added = 0, refused = 0, stop = null;
  for (const h of handles.slice(0, PER_TICK)) {
    try {
      await messaging.optOut({ person: `https://www.linkedin.com/in/${h}` });
      ledger.sent[h] = at; delete ledger.failed[h]; added++;
    } catch (e) {
      if (e?.name !== "ConnectorError") throw e;
      if (e.code === "invalid") { ledger.refused[h] = at; delete ledger.failed[h]; refused++; console.log(`${LOG} the address of ${h} is not one the list takes`); }
      else { ledger.failed[h] = at; stop = e.code; }
    }
    await db.query(PUT, [LEDGER_KEY, JSON.stringify(ledger), JOB_WRITER]);
    if (stop) break;
  }
  const waiting = handles.length - added - refused;
  return { ok: true, note: `${added} people added to your team's do-not-contact list at the messaging service${refused ? `; ${refused} addresses it does not take` : ""}${waiting ? `; ${waiting} wait for the next tick${stop ? ` (${STOPPED[stop] ?? "the messaging service could not take them now"})` : ""}` : ""}` };
}
