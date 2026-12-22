/* Action `create-need` { clientText, clientId }: the caller becomes the owner; status open; unit = the client's unit.
   Refused: an unknown clientId (`not-found`, field clientId); the same text already open or paused for the same
   client in the caller's own needs (`conflict`, field clientText, the drawing's words). */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { NeedArgs, ActionInput } from "../types.ts" */
import { randomUUID } from "node:crypto";
import { NeedActionError } from "./need-access.mjs";
import { actionDone, change, isoNow } from "./action-result.mjs";

export const DUPLICATE_MESSAGE = "This need already exists. Open it.";

const CHECK_SQL = `select (select c.unit from client c where c.id = $2) as unit, (select count(*)::int from client c where c.id = $2) as clients,
  (select n.id from need n where n.owner_member_id = $1 and n.status in ('open', 'paused') and btrim(n.client_text) = btrim($3)
     and n.client_id is not distinct from $2 order by n.created_at desc limit 1) as duplicate`;
const INSERT_SQL = `insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample)
  values ($1, $2, $3, $4, $5, null, 'open', null, $6, false)`;

/** @param {NeedArgs<ActionInput<"create-need">>} args */
export async function createNeed({ db, memberId, input, publish, now }) {
  const clientId = input.clientId ?? null;
  /** @type {Rows<{ unit: string | null, clients: number, duplicate: string | null }>} */
  const { rows } = await db.query(CHECK_SQL, [memberId, clientId, input.clientText]);
  const check = rows[0];
  if (clientId !== null && check.clients === 0)
    throw new NeedActionError("not-found", `no client has the id "${clientId}"`, "clientId");
  if (check.duplicate) throw new NeedActionError("conflict", DUPLICATE_MESSAGE, "clientText");
  const id = `need-${randomUUID()}`;
  const at = isoNow(now);
  await db.transaction((/** @type {Queryable} */ tx) =>
    tx.query(INSERT_SQL, [id, input.clientText, clientId, check.unit ?? null, memberId, at])
  );
  return actionDone({
    action: "create-need",
    at,
    record: "need",
    id,
    memberId,
    publish,
    changes: [change("need", id, "clientText", null, input.clientText), change("need", id, "clientId", null, clientId)]
  });
}
