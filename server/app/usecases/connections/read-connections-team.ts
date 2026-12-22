/* Screen `connections-team`: one line per member and account of the caller's team, in ONE statement.
   In: the caller's member id and team id. Computation: every member whose membership in force (latest
   effective_from on or before today) is that team, their three accounts (a missing row reads
   "not connected"), the latest stop and test of each, and the tests of today. Never a password:
   the connection table holds none. Real rows are read when Unipile is configured or the messaging connector signs members in
   itself (`own`, as read-connections.ts), else the sample rows only. Out: the `connections-team` payload. */

import type { Database, Rows } from "../../db/database.ts";
import type { ConnectionRow } from "./read-connections.ts";
import { connectionsTeamPayloadSchema } from "../../../../src/contracts/screens/api-connections.ts";
import { PRODUCTS } from "../../../../src/contracts/index.ts";
import { NEEDS_SIGN_IN } from "./constants.ts";
import { unipileStatus } from "./config.ts";

export const TEAM_SQL = `
with members as (
  select distinct on (m.member_id) m.member_id, m.team_id from membership m
  where m.effective_from <= current_date order by m.member_id, m.effective_from desc, m.id desc
)
select b.id as member_id, b.name as member_name, tm.name as team_name,
       c.id, c.product, c.state, c.last_sync_at, c.last_test_at, c.inmail_credits_left, c.sample,
       s.at as stop_at, s.reason as stop_reason, t.kind as test_kind,
       (select count(*)::int from connection_event e where e.connection_id = c.id
          and e.kind in ('test passed', 'test failed') and e.at >= date_trunc('day', now())) as tests_today,
       (select count(*)::int from connection_event e where e.connection_id = c.id
          and e.kind = 'test passed' and e.at >= date_trunc('day', now())) as passed_today
from members mb
join member b on b.id = mb.member_id
left join team tm on tm.id = mb.team_id
left join connection c on c.member_id = b.id and ($3::boolean or c.sample)
left join lateral (select e.at, e.reason from connection_event e
  where e.connection_id = c.id and e.kind = 'stopped' order by e.at desc, e.id desc limit 1) s on true
left join lateral (select e.kind from connection_event e
  where e.connection_id = c.id and e.kind in ('test passed', 'test failed') order by e.at desc, e.id desc limit 1) t on true
where mb.team_id = $2 or (b.id = $1 and $2::text is null)
order by b.name, b.id, c.product, c.id`;

export async function readConnectionsTeam(
  db: Database,
  {
    memberId,
    teamId,
    env = process.env,
    own = false
  }: { memberId: string; teamId: string | null; env?: NodeJS.Dict<string>; own?: boolean }
) {
  const {
    rows
  }: Rows<
    Partial<
      Pick<
        ConnectionRow,
        | "id"
        | "product"
        | "state"
        | "lastSyncAt"
        | "lastTestAt"
        | "inmailCreditsLeft"
        | "sample"
        | "testKind"
        | "stopAt"
        | "stopReason"
      >
    > & { memberId: string; memberName: string; teamName: string | null; testsToday: number; passedToday: number }
  > = await db.query(TEAM_SQL, [memberId, teamId, unipileStatus(env).ok || own]);
  const people: Map<string, { name: string; rows: Map<string, (typeof rows)[number]> }> = new Map();
  for (const r of rows) {
    const person = people.get(r.memberId) ?? { name: r.memberName, rows: new Map() };
    people.set(r.memberId, person);
    if (r.id && r.product && !person.rows.has(r.product)) person.rows.set(r.product, r);
  }
  const lines: {
    memberId: string;
    memberName: string;
    you: boolean;
    product: string;
    connectionId: string | null;
    state: string;
    needsSignIn: boolean;
    lastSyncAt: string | null;
    lastTestAt: string | null;
    lastTestKind: string | null;
    since: string | null;
    reason: string | null;
    inmailCreditsLeft: number | null;
    sample: boolean;
    _tests: number;
    _passed: number;
  }[] = [];
  for (const [id, person] of people) {
    for (const product of PRODUCTS) {
      const r = person.rows.get(product);
      const state = r?.state ?? "not connected";
      const waiting = NEEDS_SIGN_IN.includes(state);
      lines.push({
        memberId: id,
        memberName: person.name,
        you: id === memberId,
        product,
        connectionId: r?.id ?? null,
        state,
        needsSignIn: waiting,
        lastSyncAt: r?.lastSyncAt ?? null,
        lastTestAt: r?.lastTestAt ?? null,
        lastTestKind: r?.testKind ?? null,
        since: waiting ? (r?.stopAt ?? null) : null,
        reason: waiting ? (r?.stopReason ?? null) : null,
        inmailCreditsLeft: r?.inmailCreditsLeft ?? null,
        sample: r?.sample ?? false,
        _tests: r?.testsToday ?? 0,
        _passed: r?.passedToday ?? 0
      });
    }
  }
  const stops = lines
    .filter(l => l.since)
    .map(l => l.since)
    .sort();
  const summary = {
    connected: lines.filter(l => l.state === "connected").length,
    total: lines.length,
    members: people.size,
    needSignIn: lines.filter(l => l.needsSignIn).length,
    testsToday: lines.reduce((n, l) => n + l._tests, 0),
    passedToday: lines.reduce((n, l) => n + l._passed, 0),
    longestStopSince: stops[0] ?? null
  };
  return connectionsTeamPayloadSchema.parse({
    teamId: teamId ?? null,
    teamName: rows.find(r => r.teamName)?.teamName ?? null,
    summary,
    lines: lines.map(({ _tests, _passed, ...l }) => l)
  });
}
