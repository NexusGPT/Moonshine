/* SQL fragments of the two checks on one person, used inside the reply's statement so it stays ONE statement.
   `p` is the person alias; `team` and `sixMonths` are the placeholders of the calling statement.
   - rule: the newest rule of contact on the person (firm, or the caller's team), or on the client
     the person works for now (an experience with no end date whose company is the client's name).
   - saidNo: the last message moment of a thread of the person closed as refused, when it is on or
     after `sixMonths`; else null. */

import { ISO } from "./constants.ts";

export const ruleSql = (p: string, team: string) => `(select json_build_object('reason', r.reason, 'scope', r.scope)
  from rule_of_contact r
  where (r.scope = 'firm' or r.team_id = ${team})
    and ((r.target->>'kind' = 'person' and r.target->>'personId' = ${p}.id)
      or (r.target->>'kind' = 'client' and exists (
        select 1 from client c, jsonb_array_elements(${p}.experiences) e
        where c.id = r.target->>'clientId' and e->>'endDate' is null and lower(e->>'company') = lower(c.name))))
  order by r.at desc, r.id limit 1)`;

export const saidNoSql = (p: string, sixMonths: string) => `(select ${ISO("max(m.at)")}
  from thread t join message m on m.thread_id = t.id
  where t.person_id = ${p}.id and t.status = 'refused'
  having max(m.at) >= ${sixMonths})`;

/** The newest rule of contact on a person (ruleSql). */
export type RuleOfContact = { reason: string; scope: string };

/** The block of one person, from the row's `rule` and `said_no` values: the reason a draft is refused, or null. */
export function blockOf(rule: RuleOfContact | null, saidNoAt: string | null, say: typeof import("./constants.ts").SAY) {
  if (rule) return { kind: "rule of contact", label: say.doNotContact(rule.reason) };
  if (saidNoAt) return { kind: "said no", label: say.saidNo(saidNoAt.slice(0, 10)) };
  return null;
}
