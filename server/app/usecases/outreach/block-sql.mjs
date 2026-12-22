/* SQL fragments of the three checks on one person, used inside the reads and the actions so each
   stays ONE statement. `p` is the person alias; `$me`, `$team`, `$month`, `$sixMonths` are the
   placeholders of the calling statement.
   - rule: the newest rule of contact on the person (firm, or the caller's team), or on the client
     the person works for now (an experience with no end date whose company is the client's name).
   - saidNo: the last message moment of a thread of the person closed as refused, when it is on or
     after `$sixMonths` (signed choice 7); else null.
   - colleague: the newest outgoing message to the person by another member since `$month` (signed choice 5). */

import { ISO } from "./constants.mjs";

export const ruleSql = (
  /** @type {string} */ p,
  /** @type {string} */ team
) => `(select json_build_object('reason', r.reason, 'scope', r.scope)
  from rule_of_contact r
  where (r.scope = 'firm' or r.team_id = ${team})
    and ((r.target->>'kind' = 'person' and r.target->>'personId' = ${p}.id)
      or (r.target->>'kind' = 'client' and exists (
        select 1 from client c, jsonb_array_elements(${p}.experiences) e
        where c.id = r.target->>'clientId' and e->>'endDate' is null and lower(e->>'company') = lower(c.name))))
  order by r.at desc, r.id limit 1)`;

export const saidNoSql = (/** @type {string} */ p, /** @type {string} */ sixMonths) => `(select ${ISO("max(m.at)")}
  from thread t join message m on m.thread_id = t.id
  where t.person_id = ${p}.id and t.status = 'refused'
  having max(m.at) >= ${sixMonths})`;

export const colleagueSql = (
  /** @type {string} */ p,
  /** @type {string} */ me,
  /** @type {string} */ month
) => `(select json_build_object('memberName', coalesce(b.name, 'a colleague'), 'at', ${ISO("m.at")})
  from message m join thread t on t.id = m.thread_id left join member b on b.id = t.owner_member_id
  where t.person_id = ${p}.id and m.direction = 'out' and t.owner_member_id is distinct from ${me} and m.at >= ${month}
  order by m.at desc, m.id limit 1)`;

/** The newest rule of contact on a person (ruleSql), and a colleague's message this month (colleagueSql).
    @typedef {{ reason: string, scope: string }} RuleOfContact
    @typedef {{ memberName: string, at: string }} Colleague */

/** The block of one person, from the row's `rule` and `said_no` values: the reason a draft is refused, or null.
    @param {RuleOfContact | null} rule @param {string | null} saidNoAt @param {typeof import("./constants.mjs").SAY} say */
export function blockOf(rule, saidNoAt, say) {
  if (rule) return { kind: "rule of contact", label: say.doNotContact(rule.reason) };
  if (saidNoAt) return { kind: "said no", label: say.saidNo(saidNoAt.slice(0, 10)) };
  return null;
}
