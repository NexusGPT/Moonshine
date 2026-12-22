/* Screen `connection-history`: every stop and every test of one account, in ONE statement.
   In: the caller's member id and team id, a connection id (or a product of the caller's own accounts;
   default LinkedIn Recruiter). Computation: the account if it is the caller's or a team member's,
   its events of the last HISTORY_DAYS days, newest first; "again" marks a connected event that
   follows a stop. Out: the payload, or null when the account is unknown or outside the team. */

import type { Database, Rows } from "../../db/database.ts";
import type { Connection } from "../../../../src/contracts/types.ts";
import { connectionHistoryPayloadSchema } from "../../../../src/contracts/screens/api-connections.ts";
import { HISTORY_DAYS } from "./constants.ts";

export const HISTORY_SQL = `
with members as (
  select distinct on (m.member_id) m.member_id, m.team_id from membership m
  where m.effective_from <= current_date order by m.member_id, m.effective_from desc, m.id desc
),
target as (
  select c.* from connection c
  where (($3::text is not null and c.id = $3) or ($3::text is null and c.member_id = $1 and c.product = $4))
    and (c.member_id = $1 or c.member_id in (select member_id from members where team_id = $2))
  order by c.id limit 1
)
select t.id, t.member_id, b.name as member_name, t.product, t.state, t.last_sync_at, t.last_test_at, t.sample,
       e.id as event_id, e.kind as event_kind, e.at as event_at, e.reason as event_reason,
       e.detail as event_detail, e.sample as event_sample
from target t
join member b on b.id = t.member_id
left join connection_event e on e.connection_id = t.id and e.at >= now() - make_interval(days => $5)
order by e.at desc nulls last, e.id desc`;

const dayStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime();

export async function readConnectionHistory(
  db: Database,
  {
    memberId,
    teamId,
    connectionId = null,
    product = "LinkedIn Recruiter",
    now = new Date()
  }: { memberId: string; teamId: string | null; connectionId?: string | null; product?: string; now?: Date }
) {
  const {
    rows
  }: Rows<
    Pick<Connection, "id" | "memberId" | "product" | "state" | "lastSyncAt" | "lastTestAt" | "sample"> & {
      memberName: string;
      eventId: string | null;
      eventKind: string | null;
      eventAt: string | null;
      eventReason: string | null;
      eventDetail: string | null;
      eventSample: boolean | null;
    }
  > = await db.query(HISTORY_SQL, [memberId, teamId ?? null, connectionId, product, HISTORY_DAYS]);
  if (rows.length === 0) return null;
  const head = rows[0];
  const ordered = rows.filter(r => r.eventId);
  // Oldest first to know whether a connection follows a stop, then back to newest first.
  let stoppedBefore = false;
  const events = [...ordered]
    .reverse()
    .map(r => {
      const again = r.eventKind === "connected" && stoppedBefore;
      if (r.eventKind === "stopped") stoppedBefore = true;
      return {
        id: r.eventId,
        kind: r.eventKind,
        at: r.eventAt,
        reason: r.eventReason ?? null,
        again,
        detail: r.eventDetail ?? null,
        sample: r.eventSample
      };
    })
    .reverse();
  const today = events.filter(e => new Date(e.at ?? 0).getTime() >= dayStart(now));
  return connectionHistoryPayloadSchema.parse({
    connectionId: head.id,
    memberId: head.memberId,
    memberName: head.memberName,
    you: head.memberId === memberId,
    product: head.product,
    state: head.state,
    connectedAs: head.state === "not connected" ? null : head.memberName,
    lastSyncAt: head.lastSyncAt ?? null,
    lastTestAt: head.lastTestAt ?? null,
    today: {
      tests: today.filter(e => e.kind === "test passed" || e.kind === "test failed").length,
      passed: today.filter(e => e.kind === "test passed").length,
      stops: today.filter(e => e.kind === "stopped").length
    },
    events,
    sample: head.sample
  });
}
