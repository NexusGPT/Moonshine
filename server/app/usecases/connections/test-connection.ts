/* Use case `test-connection`: one read per product on the member's OWN account, then one test line.
   In: the member id, a connection id, the time. Computation: (1) `unavailable` naming the variable when
   Unipile is not configured (no read, no line); (2) the member's rows in one statement; a colleague's
   row is `forbidden` (signed choice 10), an unknown one `not-found`, a never-connected one `refused`;
   (3) exactly ONE read: LinkedIn = the account itself (own profile), Recruiter = one search,
   Outlook = the 5 newest mails; a read that throws is a failed read with its reason;
   (4) one transaction: a `connection_event` of kind test passed/failed with the read as detail,
   and the row's last test time (and last sync when passed); (5) `connection.changed` to the member.
   Out: `{ connectionId, memberId, kind, at, eventId, lastTestBefore, detail }`. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { Connection } from "../../../../src/contracts/types.ts";
import type { Publish } from "../types.ts";
/** The three reads of the messaging service this use case makes (adapters/providers, injected by the route). */
export type UnipilePort = {
  readAccountStates: (
    input: { memberId: string; accounts: Connection[] },
    env: NodeJS.Dict<string>
  ) => Promise<{ state: string; reason?: string | null }[]>;
  recruiterSearch: (
    input: { memberId: string; accounts: Connection[]; keywords: string },
    env: NodeJS.Dict<string>
  ) => Promise<{ hits: unknown[] }>;
  listEmails: (
    input: { memberId: string; accounts: Connection[]; threadId: string },
    env: NodeJS.Dict<string>
  ) => Promise<{ messages: unknown[] }>;
};
import { randomUUID } from "node:crypto";
import { TEST_MAILS, TEST_READS, TEST_SEARCH_WORDS, TEST_THREAD_ID, LOG } from "./constants.ts";
import { unipileStatus } from "./config.ts";
import { ConnectionsError } from "./errors.ts";
import { productName } from "../../../settings/load.ts";

const ROWS_SQL = "select * from connection where member_id = $1 or id = $2 order by id";
const EVENT_SQL = `insert into connection_event (id, connection_id, kind, reason, detail, at, sample)
  values ($1, $2, $3, $4, $5, $6, false)`;
const UPDATE_SQL = `update connection set last_test_at = $2,
  last_sync_at = case when $3 then $2::timestamptz else last_sync_at end where id = $1`;

/** The one read of a product: `{ what, ok, note }`. */
async function readOnce(
  unipile: UnipilePort,
  memberId: string,
  accounts: Connection[],
  row: Connection,
  env: NodeJS.Dict<string>
) {
  const what = TEST_READS[row.product];
  try {
    if (row.product === "LinkedIn") {
      const [state] = await unipile.readAccountStates({ memberId, accounts: [row] }, env);
      return { what, ok: state.state === "connected", note: state.state === "connected" ? null : state.reason };
    }
    if (row.product === "LinkedIn Recruiter") {
      const { hits } = await unipile.recruiterSearch({ memberId, accounts, keywords: TEST_SEARCH_WORDS }, env);
      return { what, ok: true, note: `${hits.length} people found` };
    }
    const { messages } = await unipile.listEmails({ memberId, accounts, threadId: TEST_THREAD_ID }, env);
    return { what, ok: true, note: `${Math.min(messages.length, TEST_MAILS)} mails read` };
  } catch (err) {
    console.error(
      `${LOG} test read failed connection=${row.id} product=${row.product}: ${err instanceof Error ? err.message : err}`
    );
    return {
      what,
      ok: false,
      note: (typeof err === "object" && err !== null && "message" in err ? err.message : undefined) ?? "the read failed"
    };
  }
}

export async function testConnection(
  db: Database,
  {
    memberId,
    connectionId,
    now = new Date(),
    env = process.env
  }: { memberId: string; connectionId: string; now?: Date; env?: NodeJS.Dict<string> },
  { unipile, publish }: { unipile: UnipilePort; publish: Publish }
) {
  const config = unipileStatus(env);
  if (!config.ok)
    throw new ConnectionsError(
      "unavailable",
      `Unipile is not configured: the environment variable ${config.missing[0]} is not set`
    );
  const found: Rows<Connection> = await db.query(ROWS_SQL, [memberId, connectionId]);
  const rows = found.rows;
  const row = rows.find(r => r.id === connectionId);
  if (!row) throw new ConnectionsError("not-found", "This account does not exist", "connectionId");
  if (row.memberId !== memberId)
    throw new ConnectionsError(
      "forbidden",
      `This account belongs to another member; ${productName()} uses only your own accounts`,
      "connectionId"
    );
  if (!row.messagingAccountId)
    throw new ConnectionsError(
      "refused",
      `Your ${row.product} account is not connected: sign in first`,
      "connectionId"
    );

  const own = rows.filter(r => r.memberId === memberId);
  const read = await readOnce(unipile, memberId, own, row, env);
  const kind = read.ok ? "test passed" : "test failed";
  const at = new Date(now).toISOString().replace(/\.\d{3}Z$/, "Z");
  const eventId = `cev-${randomUUID()}`;
  const detail = { reads: [read] };
  await db.transaction(async (tx: Queryable) => {
    await tx.query(EVENT_SQL, [eventId, row.id, kind, read.ok ? null : read.note, JSON.stringify(detail), at]);
    await tx.query(UPDATE_SQL, [row.id, at, read.ok]);
  });
  publish(memberId, { event: "connection.changed", payload: { connectionId: row.id, state: row.state } });
  return { connectionId: row.id, memberId, kind, at, eventId, lastTestBefore: row.lastTestAt ?? null, detail };
}
