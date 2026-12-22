/* Action `add-criterion` { needId, text, priority }: a member types a criterion. Origin `added`, factor null, no quote,
   not confirmed by the client (docs/CONTRACT.md "Words"). The text was checked non-empty by the contract schema. */

import type { Queryable } from "../../db/database.ts";
import type { NeedArgs, ActionInput } from "../types.ts";
import { randomUUID } from "node:crypto";
import { writableNeed } from "./need-access.ts";
import { actionDone, change, isoNow } from "./action-result.ts";

const INSERT_SQL = `insert into criterion (id, need_id, text, priority, factor, origin, quote, confirmed_by_client, sample)
  values ($1, $2, $3, $4, null, 'added', null, false, false)`;

export async function addCriterion({ db, memberId, input, publish, now }: NeedArgs<ActionInput<"add-criterion">>) {
  const need = await writableNeed(db, memberId, input.needId);
  const id = `crit-${randomUUID()}`;
  const text = input.text.trim();
  await db.transaction((tx: Queryable) => tx.query(INSERT_SQL, [id, need.id, text, input.priority]));
  return actionDone({
    action: "add-criterion",
    at: isoNow(now),
    record: "criterion",
    id,
    memberId,
    publish,
    changes: [change("criterion", id, "text", null, text), change("criterion", id, "priority", null, input.priority)]
  });
}
