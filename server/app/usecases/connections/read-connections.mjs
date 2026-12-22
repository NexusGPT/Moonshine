/* Screen `connections` (My accounts): the member's own accounts in ONE statement.
   In: the member id, Unipile's configuration. Computation: the member's connection rows, each with its
   latest test and latest stop, the messages it sent today, and the firm's CRM record count.
   When Unipile is not configured only sample rows are read, unless the messaging connector signs the member in itself (`own`,
   request-sign-in.mjs signsInItself): its rows are real. Out: the `connections` payload. */

import { connectionsPayloadSchema } from "../../../../src/contracts/screens/api-connections.mjs";
import { PRODUCTS } from "../../../../src/contracts/index.mjs";
import { LINE_OF, LINE_ORDER, NEEDS_SIGN_IN, SALES_NAVIGATOR } from "./constants.mjs";
import { unipileStatus } from "./config.mjs";

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Connection } from "../../../../src/contracts/types.ts" */
/** One connection row with its latest test and stop (CONNECTIONS_SQL).
    @typedef {Pick<Connection, "id" | "product" | "state" | "lastSyncAt" | "lastTestAt" | "recruiterContract" | "inmailCreditsLeft" | "sample"> & {
      testKind: string | null, testAt: string | null, testReason: string | null, testDetail: string | null,
      stopAt: string | null, stopReason: string | null, sentToday: number }} ConnectionRow */

export const CONNECTIONS_SQL = `
select l.*, (select count(*)::int from crm_record) as crm_records, me.name as member_name
from member me
left join (
  select c.id, c.product, c.state, c.last_sync_at, c.last_test_at, c.recruiter_contract, c.inmail_credits_left, c.sample,
         t.kind as test_kind, t.at as test_at, t.reason as test_reason, t.detail as test_detail,
         s.at as stop_at, s.reason as stop_reason,
         (select count(*)::int from message m
           where m.connection_id = c.id and m.direction = 'out' and m.at >= date_trunc('day', now())) as sent_today
  from connection c
  left join lateral (select e.kind, e.at, e.reason, e.detail from connection_event e
    where e.connection_id = c.id and e.kind in ('test passed', 'test failed') order by e.at desc, e.id desc limit 1) t on true
  left join lateral (select e.at, e.reason from connection_event e
    where e.connection_id = c.id and e.kind = 'stopped' order by e.at desc, e.id desc limit 1) s on true
  where c.member_id = $1 and ($2::boolean or c.sample)
) l on true
where me.id = $1
order by l.id`;

/** One drawn line from a connection row (or none). */
/** @param {string} product @param {Partial<ConnectionRow> | undefined} row @param {string} memberName */
export function lineOf(product, row, memberName) {
  const meta = LINE_OF[product];
  const live = row && row.state !== "not connected";
  const waiting = row && NEEDS_SIGN_IN.includes(row.state ?? "");
  return {
    key: meta.key,
    product,
    label: meta.label,
    partOf: null,
    connectionId: row?.id ?? null,
    state: row?.state ?? "not connected",
    connectedAs: live ? memberName : null,
    lastSyncAt: row?.lastSyncAt ?? null,
    lastTestAt: row?.lastTestAt ?? null,
    lastTest: row?.testKind
      ? { kind: row.testKind, at: row.testAt, reason: row.testReason ?? null, detail: row.testDetail }
      : null,
    stoppedAt: waiting ? (row.stopAt ?? null) : null,
    stopReason: waiting ? (row.stopReason ?? null) : null,
    recruiterContract: row?.recruiterContract ?? null,
    inmailCreditsLeft: row?.inmailCreditsLeft ?? null,
    messagesSentToday: row?.sentToday ?? 0,
    sample: row?.sample ?? false
  };
}

/**
 * @param {Database} db
 * @param {{ memberId: string, env?: NodeJS.Dict<string>, own?: boolean }} input
 */
export async function readConnections(db, { memberId, env = process.env, own = false }) {
  const unipile = unipileStatus(env);
  /** @type {Rows<Partial<ConnectionRow> & { crmRecords: number, memberName: string }>} */
  const { rows } = await db.query(CONNECTIONS_SQL, [memberId, unipile.ok || own]);
  const head = rows[0] ?? { memberName: memberId, crmRecords: 0 };
  const byProduct = new Map();
  for (const r of rows) if (r.id && !byProduct.has(r.product)) byProduct.set(r.product, r);
  const accounts = Object.fromEntries(PRODUCTS.map(p => [p, lineOf(p, byProduct.get(p), head.memberName)]));
  const lines = LINE_ORDER.map(p =>
    p === "SN"
      ? {
          ...accounts.LinkedIn,
          key: SALES_NAVIGATOR.key,
          label: SALES_NAVIGATOR.label,
          partOf: SALES_NAVIGATOR.partOf,
          messagesSentToday: 0
        }
      : accounts[p]
  );
  const three = PRODUCTS.map(p => accounts[p]);
  const testTimes = three
    .map(l => l.lastTest?.at)
    .filter(Boolean)
    .sort();
  return connectionsPayloadSchema.parse({
    memberId,
    unipile,
    summary: {
      connected: three.filter(l => l.state === "connected").length,
      total: three.length,
      needSignIn: three.filter(l => NEEDS_SIGN_IN.includes(l.state)).length,
      lastTestAt: testTimes.at(-1) ?? null,
      allTestsPassed: three.every(l => l.lastTest?.kind === "test passed")
    },
    lines,
    crm: { label: "CRM", records: head.crmRecords ?? 0, sample: true }
  });
}
