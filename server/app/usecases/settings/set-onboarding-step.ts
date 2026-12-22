/* Action set-onboarding-step (J17.2 to J17.4): a person marks one of their own first sign-in steps done,
   skipped or open again.

   In: db, the caller's member id, the parsed input { step: 1..3, status }.
   Computation, ONE transaction: lock the person's row of that step (a missing row reads `open`), insert it
   or update its status. The unique key (member_id, step) keeps one row per step.
   Out: { id, changes }: one change on `status` when it changed, else none. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { ActionInput } from "../types.ts";
import type { Change } from "../../../../src/contracts/types.ts";
export async function setOnboardingStep(
  db: Database,
  { memberId, input }: { memberId: string; input: ActionInput<"set-onboarding-step"> }
) {
  return db.transaction(async (tx: Queryable) => {
    const id = `onb-${memberId}-${input.step}`;
    const { rows }: Rows<{ id: string; status: string }> = await tx.query(
      "select id, status from onboarding_step where member_id = $1 and step = $2 for update",
      [memberId, input.step]
    );
    const before = rows[0]?.status ?? "open";
    const rowId = rows[0]?.id ?? id;
    await tx.query(
      `insert into onboarding_step (id, member_id, step, status, sample) values ($1, $2, $3, $4, false)
       on conflict (member_id, step) do update set status = excluded.status`,
      [rowId, memberId, input.step, input.status]
    );
    const changes: Change[] =
      before === input.status
        ? []
        : [{ record: "onboarding-step", id: rowId, field: "status", before, after: input.status }];
    return { id: rowId, changes };
  });
}
