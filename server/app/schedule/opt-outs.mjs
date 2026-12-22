/* The opt-outs job: each "said no" of the do-not-contact outbox (usecases/outreach/opt-out-outbox.mjs) reaches the team's own
   do-not-contact list at the messaging service, for a messaging connector that offers optOut() (server/connectors/contracts/messaging.mjs);
   with any other connector it has nothing to do. The list is the agency's own: the service keeps one per customer team, by the key,
   never another company's and never shared.
   1. Capture. A "no" is recorded in the outbox where it is set (a conversation closed as said no, a firm rule of contact on a person).
      Each tick also adds every "no" it reads now, so none is missed: a thread closed as refused, a firm rule of contact on the person (a
      team's own rule stays the team's), and the CRM's "Do not contact" mark with a real CRM (crm-copy.mjs reads the same mode; the copy
      changes only at its sync, so a mark is read before it can change again). Never a sample row, never a person with no LinkedIn
      profile address. Entries are only ever added.
   2. Delivery, from the outbox alone, whatever happened to the record since: the entries waiting whose time has come, oldest first, at
      most PER_TICK. The key is tested first (connect.test, no credits): a key refused or missing stops the tick before anyone is asked,
      so no person's refusals are counted for it. Each answer is written on its entry at once. An outage, a rate limit or a missing key
      stops the tick: the rest wait for the next one. A refusal of one person (the service refused their address) stops nobody else: that
      entry is asked again after BACKOFF_MS, doubled each time, and parked with its reason after PARK_AFTER refusals.
   3. The list. Each entry sent keeps the list it went to: the list its own send answered (the key that send used), else the connector's
      listOf() at the tick's start (a fingerprint of the key, never the key). When the
      key changes (test to live, another team), the list is another one: each person sent is sent again to the new list, once (the
      service keeps an entry already there as it is, and asks no credits for it). A parked entry stays parked.
   Nothing is ever taken off the list, neither here nor at the service. */

/** @import { Queryable, Rows } from "../db/database.mjs" */
/** @import { MessagingConnector } from "../../connectors/contracts/messaging.mjs" */
/** @import { Entry } from "../usecases/outreach/opt-out-outbox.mjs" */
import { faultOf } from "../db/database.mjs";
import { handleOfValue } from "../found/identity.mjs";
import { crmMode } from "../../../src/contracts/crm-connector.mjs";
import { JOB_WRITER } from "./docs.mjs";
import { recordSaidNo, readOutbox, setEntry } from "../usecases/outreach/opt-out-outbox.mjs";

/** The most people asked a tick. */
export const PER_TICK = 25;
/** The refusals of one address before it is parked, and the first wait after a refusal (doubled after each). */
export const PARK_AFTER = 3;
export const BACKOFF_MS = 3600e3;
const LOG = "[app:schedule] opt-outs:";
const SAID_NO_SQL = (
  /** @type {boolean} */ crm
) => `select p.profile_url as url, case when exists (select 1 from thread t where t.person_id = p.id and t.status = 'refused' and not t.sample)
      then 'said no in a conversation' else 'a rule of contact for the whole firm' end as why
  from person p
  where not p.sample and p.profile_url is not null
    and (exists (select 1 from thread t where t.person_id = p.id and t.status = 'refused' and not t.sample)
      or exists (select 1 from rule_of_contact r where not r.sample and r.scope = 'firm' and r.target->>'kind' = 'person' and r.target->>'personId' = p.id))
  ${crm ? "union select b.linkedin_url, 'marked Do not contact in the CRM' from crm_person b where b.do_not_contact and b.linkedin_url is not null" : ""}
  order by 1`;
/* the errors that stop the tick: nothing about the person; the same entry is asked at the next tick */
/** @type {Record<string, string>} */
const STOPS = {
  unavailable: "the messaging service did not answer",
  "rate-limited": "the messaging service asks to wait",
  busy: "the messaging service is busy",
  "not-connected": "the messaging connection has no key"
};
const KEY_REFUSED = "the messaging connection's key was refused or is missing";
const REFUSED = (/** @type {number} */ n) => `the messaging service refused their address ${n} times`;

/**
 * @param {{ db: Queryable, messaging: Partial<Pick<MessagingConnector, "connect" | "optOut" | "listOf">>, crm?: { mode?: string }, now?: Date }} o
 * @returns {Promise<{ ok: boolean, note: string }>}
 */
export async function runOptOuts({ db, messaging, crm = {}, now = new Date() }) {
  if (typeof messaging?.optOut !== "function")
    return { ok: true, note: "the messaging connector keeps no do-not-contact list" };
  const withCrm =
    (crm.mode ?? crmMode()) === "real" &&
    (await db.query("select to_regclass('public.crm_person') is not null as crm")).rows[0]?.crm === true;
  let entries = await readOutbox(db);
  let captured = 0;
  /** @type {Rows<{ url: string, why: string }>} */
  const said = await db.query(SAID_NO_SQL(withCrm));
  for (const r of said.rows) {
    const h = handleOfValue(r.url);
    if (
      h &&
      !Object.hasOwn(entries, h) &&
      (await recordSaidNo(db, { url: r.url, why: r.why, at: now, by: JOB_WRITER }))
    )
      captured++;
  }
  if (captured) entries = await readOutbox(db);

  const at = now.toISOString(),
    t = now.getTime();
  /* the list the entries go to now; a connector that names none keeps one list */
  /** @type {string | null} */
  let list = null;
  /** @type {string | null} */
  let stop = null;
  if (typeof messaging.listOf === "function") {
    try {
      list = (await messaging.listOf({}))?.id ?? null;
    } catch (err) {
      if (faultOf(err).name !== "ConnectorError") throw err;
      stop = "key";
    }
  }
  const again = (/** @type {Entry} */ e) => e.state === "sent" && list != null && e.list !== list;
  const due = Object.entries(entries)
    .filter(([, e]) => e && ((e.state === "waiting" && !(Date.parse(String(e.nextAt)) > t)) || again(e)))
    .sort(([, a], [, b]) => String(a.at).localeCompare(String(b.at)));
  const parkedAll = () => Object.values(entries).filter(e => e?.state === "parked").length;
  let added = 0,
    parked = 0,
    refused = 0;
  if (
    !stop &&
    due.length &&
    typeof messaging.connect?.test === "function" &&
    (await messaging.connect.test({}))?.state !== "connected"
  )
    stop = "key";
  for (const [h, e] of stop ? [] : due.slice(0, PER_TICK)) {
    try {
      const sent = await messaging.optOut({ person: `https://www.linkedin.com/in/${h}` });
      /* the list this very send went to (the key it used), else the one named at the tick's start */
      const went = typeof sent?.list === "string" && sent.list ? sent.list : list;
      entries[h] = { ...e, state: "sent", sentAt: at, nextAt: null, ...(went != null ? { list: went } : {}) };
      added++;
    } catch (err) {
      const { name, code = "" } = faultOf(err);
      if (name !== "ConnectorError") throw err;
      if (Object.hasOwn(STOPS, code)) {
        stop = code;
        break;
      }
      const tries = (e.state === "sent" ? 0 : Number(e.tries) || 0) + 1;
      entries[h] =
        tries >= PARK_AFTER
          ? { ...e, tries, state: "parked", parkedAt: at, nextAt: null, reason: REFUSED(tries) }
          : {
              ...e,
              tries,
              state: "waiting",
              nextAt: new Date(t + BACKOFF_MS * 2 ** (tries - 1)).toISOString(),
              reason: REFUSED(tries)
            };
      if (tries >= PARK_AFTER) {
        parked++;
        console.log(`${LOG} ${h} parked: ${REFUSED(tries)}`);
      } else refused++;
    }
    await setEntry(db, h, entries[h], JOB_WRITER);
  }
  const waiting = due.length - added - parked - refused,
    held = parkedAll();
  return {
    ok: true,
    note:
      `${added} people added to your team's do-not-contact list at the messaging service` +
      `${refused ? `; ${refused} refused, asked again later` : ""}` +
      `${waiting ? `; ${waiting} wait for the next tick${stop ? ` (${stop === "key" ? KEY_REFUSED : STOPS[stop]})` : ""}` : ""}` +
      `${held ? `; ${held} parked: ${REFUSED(PARK_AFTER)}` : ""}`
  };
}
