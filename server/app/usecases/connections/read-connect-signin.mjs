/* Screen `connect-signin`: the page where the member signs in at LinkedIn or Microsoft, in ONE statement.
   In: the member id and a product. Computation: the member's own row of that product and its latest stop.
   Out: whether it is a first sign-in (`create`) or a sign-in again (`reconnect`), and why it stopped.
   The sign-in link itself comes from the action `connect-connection`, never from a read. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { Connection } from "../../../../src/contracts/types.ts" */
import { connectSigninPayloadSchema } from "../../../../src/contracts/screens/api-connections.mjs";
import { LINE_OF, NEEDS_SIGN_IN } from "./constants.mjs";
import { unipileStatus } from "./config.mjs";

export const SIGNIN_SQL = `
select c.id, c.state, c.provider_account_id, c.sample, s.at as stop_at, s.reason as stop_reason
from connection c
left join lateral (select e.at, e.reason from connection_event e
  where e.connection_id = c.id and e.kind = 'stopped' order by e.at desc, e.id desc limit 1) s on true
where c.member_id = $1 and c.product = $2 and ($3::boolean or c.sample)
order by c.id limit 1`;

/* `own`: the messaging connector signs the member in with its own link (request-sign-in.mjs signsInItself), so the
   member's real row is read without the configuration of Unipile */
/** @param {Queryable} db @param {{ memberId: string, product: "LinkedIn" | "LinkedIn Recruiter" | "Outlook", env?: NodeJS.Dict<string>, own?: boolean }} args */
export async function readConnectSignin(db, { memberId, product, env = process.env, own = false }) {
  const unipile = unipileStatus(env);
  /** @type {Rows<Pick<Connection, "id" | "state" | "sample"> & { messagingAccountId: string | null, stopAt: string | null, stopReason: string | null }>} */
  const { rows } = await db.query(SIGNIN_SQL, [memberId, product, unipile.ok || own]);
  const row = rows[0] ?? null;
  const waiting = row && NEEDS_SIGN_IN.includes(row.state);
  return connectSigninPayloadSchema.parse({
    product,
    provider: LINE_OF[product].page,
    connectionId: row?.id ?? null,
    state: row?.state ?? "not connected",
    kind: row?.messagingAccountId ? "reconnect" : "create",
    stoppedAt: waiting ? (row.stopAt ?? null) : null,
    stopReason: waiting ? (row.stopReason ?? null) : null,
    unipile,
    sample: row?.sample ?? false
  });
}
