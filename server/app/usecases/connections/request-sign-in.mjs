/* Use case `connect-connection`: one hosted sign-in link for one of the member's own accounts.
   In: the member id, a product, Moonshine's public origin. Computation: (1) refuse `unavailable`, naming
   the first unset variable, before any write or request, and (field origin) when no public address is set and the
   request came to this machine or a private network, where the callback can never arrive; (2) in one transaction, the member's row of
   that product, created "not connected" when absent; (3) the link from the Unipile adapter: a sign
   in again (`reconnect`) when Unipile knows the account, else a first sign-in; its callback address
   carries the connection id and a signed token. Out: the row id, whether it was created, the link.
   The link goes back to the browser only: it is never stored and never logged.
   A LinkedIn account when the messaging connector offers signInLink and readSignInLink (server/connectors/contracts/
   messaging.mjs): no variable of Unipile and no public address are needed, as no address is called back. The link is the connector's, named
   with the member (and the row's account, to sign it in again); after the answer it is read every POLL_MS until it is
   used or expires, and a used link stores its account on the row and marks it connected (apply-state-report.mjs), as
   the callback does. That watch is `watched` of the answer: it never throws.
   The watch lives in memory only, so the link's id is also kept on the server until it is used or expires (PENDING_KEY:
   { <link id>: { connectionId, memberId, expiresAt } }, no URL). A sign-in finished while the server restarted is still
   applied: by the messaging events job, which reads each kept link once a run (resumeSignIns) and applies an account event
   that names its link (linkUsed); and by the next press of Connect, which reads the row's kept links first, so a used one
   gives the row its account and the new link signs that account in again instead of making a second one. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Connection } from "../../../../src/contracts/types.ts" */
/** @import { Publish } from "../types.ts" */
/** @import { UnipilePort } from "./test-connection.mjs" */
/** A messaging connector that signs the member in with its own link.
    @typedef {{ signInLink: (input: { member: string, accountId?: string }) => Promise<Link>,
      readSignInLink: (input: { id: string }) => Promise<{ state: string, accountId?: string | null }> }} Hosted
    @typedef {{ id: string, url: string, expiresAt: string }} Link
    The sign-in links kept on the server until used or expired.
    @typedef {{ connectionId: string, memberId: string, expiresAt: string }} Pending */
import { randomUUID } from "node:crypto";
import { LINE_OF, LOG, NOTIFY_PATH, PUBLIC_URL_VAR } from "./constants.mjs";
import { callbackUnreachable, firstMissingForSignIn } from "./config.mjs";
import { ConnectionsError } from "./errors.mjs";
import { codeOf } from "../../../connectors/errors.mjs";
import { signToken } from "./notify-token.mjs";
import { applyStateReport } from "./apply-state-report.mjs";

/** Whether the messaging connector signs a member's LinkedIn account in with its own link. */
/** @param {unknown} c @returns {c is Hosted} */
export const signsInItself = c =>
  typeof c === "object" &&
  c !== null &&
  "signInLink" in c &&
  typeof c.signInLink === "function" &&
  "readSignInLink" in c &&
  typeof c.readSignInLink === "function";
/** How often a sign-in link of the messaging connector is read while the member signs in. */
export const POLL_MS = 5000;
const sleep = (/** @type {number} */ ms) => new Promise(done => setTimeout(done, ms).unref());

const OWN_ROWS_SQL = "select * from connection where member_id = $1 order by id";
const ROW_SQL = "select * from connection where id = $1";
export const PENDING_KEY = "@server/sign-in-links";
const PENDING_READ = "select value, updated_at::text as at from app_state where key = $1";
const PENDING_ADD = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'sign-in')
  on conflict (key) do update set value = app_state.value || excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const PENDING_DROP = "update app_state set value = value - $2::text, updated_at = now() where key = $1";
const stamp = (/** @type {Date} */ d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const INSERT_SQL = `insert into connection (id, member_id, provider, product, provider_account_id, state, last_sync_at, last_test_at,
  recruiter_contract, inmail_credits_left, sample) values ($1, $2, $3, $4, null, 'not connected', null, null, null, null, false)
  returning *`;

/**
 * @param {Database} db
 * @param {{ memberId: string, product: "LinkedIn" | "LinkedIn Recruiter" | "Outlook", origin: string, now?: Date, env?: NodeJS.Dict<string> }} input
 * @param {{ unipile: Pick<UnipilePort, never> & { requestSignInLink: (input: Parameters<typeof import("../../../../connectors/messaging/unipile/lib/hosted-link.mjs").requestSignInLink>[0], env: NodeJS.Dict<string>) => Promise<{ url: string, expiresAt: string, product: string, kind: "create" | "reconnect" }> }, publish: Publish, messaging?: (() => Promise<unknown>) | null, wait?: (ms: number) => Promise<unknown> }} ports
 */
export async function requestSignIn(
  db,
  { memberId, product, origin, now = new Date(), env = process.env },
  { unipile, publish, messaging = null, wait = sleep }
) {
  const connector = product === "LinkedIn" && messaging ? await messaging() : null;
  const hosted = signsInItself(connector) ? connector : null;
  const missing = hosted ? null : firstMissingForSignIn(env);
  if (missing)
    throw new ConnectionsError(
      "unavailable",
      `Unipile is not configured: the environment variable ${missing} is not set`
    );
  if (!hosted && callbackUnreachable(origin, env)) {
    throw new ConnectionsError(
      "unavailable",
      `The sign-in cannot report back to this app: set ${PUBLIC_URL_VAR} to an address the messaging service reaches`,
      "origin"
    );
  }
  const meta = LINE_OF[product];
  if (!meta) throw new ConnectionsError("invalid", `Unknown product ${product}`, "product");

  const { accounts, row, created } = await db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<Connection>} */
    const owned = await tx.query(OWN_ROWS_SQL, [memberId]);
    const own = owned.rows;
    const hit = own.find(r => r.product === product);
    if (hit) return { accounts: own, row: hit, created: false };
    /** @type {Rows<Connection>} */
    const inserted = await tx.query(INSERT_SQL, [`conn-${randomUUID()}`, memberId, meta.provider, product]);
    const made = inserted.rows[0];
    return { accounts: [...own, made], row: made, created: true };
  });
  if (created) publish(memberId, { event: "connection.changed", payload: { connectionId: row.id, state: row.state } });

  if (hosted) {
    /* a link of this row used while no watch ran (a restart): its account first, so this link signs it in again */
    await resumeSignIns(db, hosted, { publish, now, connectionId: row.id });
    /** @type {Rows<Connection>} */
    const curRows = await db.query(ROW_SQL, [row.id]);
    const cur = curRows.rows[0] ?? row;
    const kind = cur.messagingAccountId ? "reconnect" : "create";
    const link = await hosted.signInLink({
      member: memberId,
      ...(cur.messagingAccountId ? { accountId: cur.messagingAccountId } : {})
    });
    await db.query(PENDING_ADD, [
      PENDING_KEY,
      JSON.stringify({ [link.id]: { connectionId: row.id, memberId, expiresAt: link.expiresAt } })
    ]);
    const watched = watchLink(db, { hosted, link, row, now, wait }, publish).catch(err => {
      console.error(
        `${LOG} sign-in link connection=${row.id}: ${codeOf(err) ?? (typeof err === "object" && err !== null && "name" in err ? err.name : undefined) ?? "error"}`
      );
      return null;
    });
    return {
      connectionId: row.id,
      created,
      link: { url: link.url, expiresAt: link.expiresAt, kind, product },
      watched
    };
  }

  const token = signToken("notify", row.id, env);
  const link = await unipile.requestSignInLink(
    {
      memberId,
      accounts,
      product,
      reconnectConnectionId: row.messagingAccountId ? row.id : null,
      notifyUrl: `${origin}${NOTIFY_PATH}?c=${encodeURIComponent(row.id)}&t=${token}`,
      successUrl: `${origin}/#/a/connections`,
      failureUrl: `${origin}/#/a/connect-signin`,
      now
    },
    env
  );
  return { connectionId: row.id, created, link };
}

/** A used link: its row takes the account and is connected, and the link is no longer kept. */
/** @param {Database} db @param {{ linkId: string, connectionId: string, memberId: string, accountId: string, at: string }} used @param {Publish} publish */
async function connectRow(db, { linkId, connectionId, memberId, accountId, at }, publish) {
  const out = await applyStateReport(
    db,
    { connectionId, storeAccountId: accountId, state: "connected", reason: null, at, expectMemberId: memberId },
    { publish }
  );
  await db.query(PENDING_DROP, [PENDING_KEY, linkId]);
  return out;
}
/** @param {Database} db @returns {Promise<{ [linkId: string]: Pending }>} */
async function pendingLinks(db) {
  /** @type {Rows<{ value: { [linkId: string]: Pending } | Pending[] | null }>} */
  const found = await db.query(PENDING_READ, [PENDING_KEY]);
  const v = found.rows[0]?.value;
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

/** An account event that names the link it was signed in with: that link's row is connected. Null when no kept link has the id. */
/** @param {Database} db @param {{ linkId: string, accountId: string, at: string }} used @param {{ publish: Publish }} ports */
export async function linkUsed(db, { linkId, accountId, at }, { publish }) {
  const p = (await pendingLinks(db))[linkId];
  return p
    ? connectRow(db, { linkId, connectionId: p.connectionId, memberId: p.memberId, accountId, at }, publish)
    : null;
}

/** The kept links (of one row, when connectionId is given), each read once: a used one is applied, an expired or unknown one
    is let go, a pending one stays. A read that fails leaves it for the next time. Answers the rows connected; never throws. */
/** @param {Database} db @param {Hosted} hosted @param {{ publish: Publish, now?: Date, connectionId?: string | null }} args */
export async function resumeSignIns(db, hosted, { publish, now = new Date(), connectionId = null }) {
  let n = 0;
  try {
    for (const [linkId, p] of Object.entries(await pendingLinks(db))) {
      if (connectionId && p?.connectionId !== connectionId) continue;
      let read;
      try {
        read = await hosted.readSignInLink({ id: linkId });
      } catch (err) {
        if (codeOf(err) !== "not-found") continue;
        read = { state: "expired" };
      }
      if (read.state === "used" && read.accountId)
        n += (
          await connectRow(
            db,
            { linkId, connectionId: p.connectionId, memberId: p.memberId, accountId: read.accountId, at: stamp(now) },
            publish
          )
        ).changed.length;
      else if (read.state === "expired" || !(Date.parse(p?.expiresAt) > now.getTime()))
        await db.query(PENDING_DROP, [PENDING_KEY, linkId]);
    }
  } catch (err) {
    console.error(
      `${LOG} kept sign-in links: ${codeOf(err) ?? (typeof err === "object" && err !== null && "name" in err ? err.name : undefined) ?? "error"}`
    );
  }
  return n;
}

/** Reads the link until it is used (the row takes its account and is connected) or expires; a read that fails is tried again. */
/** @param {Database} db @param {{ hosted: Hosted, link: Link, row: Connection, now: Date, wait: (ms: number) => Promise<unknown> }} args @param {Publish} publish */
async function watchLink(db, { hosted, link, row, now, wait }, publish) {
  const tries = Math.max(1, Math.ceil((Date.parse(link.expiresAt) - now.getTime()) / POLL_MS) + 1 || 1);
  const done = () => db.query(PENDING_DROP, [PENDING_KEY, link.id]).then(() => null);
  for (let i = 0; i < tries; i++) {
    await wait(POLL_MS);
    let read;
    try {
      read = await hosted.readSignInLink({ id: link.id });
    } catch (err) {
      if (codeOf(err) === "not-found") return done();
      continue;
    }
    if (read.state === "expired") return done();
    if (read.state !== "used" || !read.accountId) continue;
    return connectRow(
      db,
      {
        linkId: link.id,
        connectionId: row.id,
        memberId: row.memberId,
        accountId: read.accountId,
        at: stamp(new Date())
      },
      publish
    );
  }
  return null;
}
