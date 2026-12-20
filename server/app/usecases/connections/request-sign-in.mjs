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
   the callback does. That watch is `watched` of the answer: it never throws. */

import { randomUUID } from "node:crypto";
import { LINE_OF, LOG, NOTIFY_PATH, PUBLIC_URL_VAR } from "./constants.mjs";
import { callbackUnreachable, firstMissingForSignIn } from "./config.mjs";
import { ConnectionsError } from "./errors.mjs";
import { signToken } from "./notify-token.mjs";
import { applyStateReport } from "./apply-state-report.mjs";

/** Whether the messaging connector signs a member's LinkedIn account in with its own link. */
export const signsInItself = (c) => typeof c?.signInLink === "function" && typeof c.readSignInLink === "function";
/** How often a sign-in link of the messaging connector is read while the member signs in. */
export const POLL_MS = 5000;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms).unref());

const OWN_ROWS_SQL = "select * from connection where member_id = $1 order by id";
const INSERT_SQL = `insert into connection (id, member_id, provider, product, provider_account_id, state, last_sync_at, last_test_at,
  recruiter_contract, inmail_credits_left, sample) values ($1, $2, $3, $4, null, 'not connected', null, null, null, null, false)
  returning *`;

/**
 * @param {{ query: Function, transaction: Function }} db
 * @param {{ memberId: string, product: string, origin: string, now?: Date, env?: object }} input
 * @param {{ unipile: { requestSignInLink: Function }, publish: Function, messaging?: () => Promise<object|null>, wait?: Function }} ports
 */
export async function requestSignIn(db, { memberId, product, origin, now = new Date(), env = process.env }, { unipile, publish, messaging = null, wait = sleep }) {
  const connector = product === "LinkedIn" && messaging ? await messaging() : null;
  const hosted = signsInItself(connector) ? connector : null;
  const missing = hosted ? null : firstMissingForSignIn(env);
  if (missing) throw new ConnectionsError("unavailable", `Unipile is not configured: the environment variable ${missing} is not set`);
  if (!hosted && callbackUnreachable(origin, env)) {
    throw new ConnectionsError("unavailable", `The sign-in cannot report back to this app: set ${PUBLIC_URL_VAR} to an address the messaging service reaches`, "origin");
  }
  const meta = LINE_OF[product];
  if (!meta) throw new ConnectionsError("invalid", `Unknown product ${product}`, "product");

  const { accounts, row, created } = await db.transaction(async (tx) => {
    const own = (await tx.query(OWN_ROWS_SQL, [memberId])).rows;
    const hit = own.find((r) => r.product === product);
    if (hit) return { accounts: own, row: hit, created: false };
    const made = (await tx.query(INSERT_SQL, [`conn-${randomUUID()}`, memberId, meta.provider, product])).rows[0];
    return { accounts: [...own, made], row: made, created: true };
  });
  if (created) publish(memberId, { event: "connection.changed", payload: { connectionId: row.id, state: row.state } });

  if (hosted) {
    const kind = row.messagingAccountId ? "reconnect" : "create";
    const link = await hosted.signInLink({ member: memberId, ...(row.messagingAccountId ? { accountId: row.messagingAccountId } : {}) });
    const watched = watchLink(db, { hosted, link, row, now, wait }, publish)
      .catch((err) => { console.error(`${LOG} sign-in link connection=${row.id}: ${err?.code ?? err?.name ?? "error"}`); return null; });
    return { connectionId: row.id, created, link: { url: link.url, expiresAt: link.expiresAt, kind, product }, watched };
  }

  const token = signToken("notify", row.id, env);
  const link = await unipile.requestSignInLink({
    memberId, accounts, product,
    reconnectConnectionId: row.messagingAccountId ? row.id : null,
    notifyUrl: `${origin}${NOTIFY_PATH}?c=${encodeURIComponent(row.id)}&t=${token}`,
    successUrl: `${origin}/#/a/connections`,
    failureUrl: `${origin}/#/a/connect-signin`,
    now,
  }, env);
  return { connectionId: row.id, created, link };
}

/** Reads the link until it is used (the row takes its account and is connected) or expires; a read that fails is tried again. */
async function watchLink(db, { hosted, link, row, now, wait }, publish) {
  const tries = Math.max(1, Math.ceil((Date.parse(link.expiresAt) - now.getTime()) / POLL_MS) + 1 || 1);
  for (let i = 0; i < tries; i++) {
    await wait(POLL_MS);
    let read;
    try { read = await hosted.readSignInLink({ id: link.id }); } catch (err) {
      if (err?.code === "not-found") return null;
      continue;
    }
    if (read.state === "expired") return null;
    if (read.state !== "used" || !read.accountId) continue;
    const at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    return applyStateReport(db, { connectionId: row.id, storeAccountId: read.accountId, state: "connected", reason: null, at, expectMemberId: row.memberId }, { publish });
  }
  return null;
}
