/* Use case: "I take it" on an application (J13.2). One statement decides the taker: the update
   succeeds only while `taken` is null, so two people at once give exactly one taker. The other gets
   `conflict` with the taker's name. Taking it again as the taker changes nothing. A take-over of an
   application a colleague took is refused here: it needs that colleague's approval (signed choice 6),
   whose record does not exist yet (handoff question 1). After the write: `application.taken` to the taker. */
import type { Rows, Queryable } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import { InboxError } from "./receive-message.ts";
import { TAKEN_BY_COLLEAGUE } from "./constants.ts";

type TakenRow = { taken: { by: string } | null; takerName: string | null };

export async function takeApplication(
  { db, publish }: { db: Queryable; publish: Publish },
  { memberId, applicationId, now }: { memberId: string; applicationId: string; now: string }
) {
  const { rows }: Rows<{ won: number } & TakenRow> = await db.query(
    `with won as (
       update application set taken = jsonb_build_object('by', $2::text, 'at', $3::text)
        where id = $1 and taken is null returning id)
     select (select count(*)::int from won) as won, a.taken, b.name as taker_name
       from application a left join member b on b.id = coalesce((select $2::text from won), a.taken ->> 'by')
      where a.id = $1`,
    [applicationId, memberId, now]
  );
  if (rows.length === 0) throw new InboxError("not-found", `no application ${applicationId}`, "applicationId");
  const r = rows[0];
  if (r.won === 1) {
    publish(memberId, { event: "application.taken", payload: { applicationId, by: memberId } });
    return {
      changes: [
        { record: "application", id: applicationId, field: "taken", before: null, after: { by: memberId, at: now } }
      ]
    };
  }
  let taken = r.taken;
  let takerName = r.takerName;
  if (!taken) {
    // Lost a race: the statement's snapshot predates the winner's commit. Read the winner now.
    const again: Rows<TakenRow> = await db.query(
      "select a.taken, b.name as taker_name from application a left join member b on b.id = a.taken ->> 'by' where a.id = $1",
      [applicationId]
    );
    taken = again.rows[0]?.taken ?? null;
    takerName = again.rows[0]?.takerName ?? null;
  }
  if (taken?.by === memberId) return { changes: [] };
  throw new InboxError(
    "conflict",
    `${TAKEN_BY_COLLEAGUE} Taken by ${takerName ?? taken?.by}. A take-over needs their approval.`,
    "applicationId"
  );
}
