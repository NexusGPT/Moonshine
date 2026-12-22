/* Action change-role: a team lead (role partner) makes a member of their own team a team lead ("partner") or a recruiter
   ("member"). The membership in force keeps the history: a membership that starts today has its role changed; an older
   one stays as it was, and a new membership of the same team with the new role starts today (the latest one on or before
   today is the one in force, identity/person-query.mjs). The last team lead of a team keeps the role (409, in words).
   A recruiter is refused by the action's own role check; a team lead of another team by memberOfMyTeam (403). */

/** @import { TeamArgs, TeamLaneInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
import { memberOfMyTeam } from "./scope.mjs";
import { insertRecord, newId, change, refuse } from "./write.mjs";

export const LAST_LEAD = "A team needs at least one team lead: make someone else team lead first.";
export const SAME_ROLE = "This person already has this role.";

/* The memberships in force of a team (the latest on or before today per member, removed members left out). */
const LEADS_SQL = `
select count(*)::int as n from (
  select distinct on (m.member_id) m.member_id, m.team_id, m.role
    from membership m
   where m.effective_from <= current_date
     and not exists (select 1 from member x where x.id = m.member_id and x.identity_kind = 'local-removed')
   order by m.member_id, m.effective_from desc, m.id desc) i
 where i.team_id = $1 and i.role = 'partner'`;

/** @param {TeamArgs<TeamLaneInput<"change-role">>} args */
export async function changeRole({ tx, me, input }) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  if (b.role === input.role) throw refuse("conflict", SAME_ROLE, "role");
  if (b.role === "partner") {
    /** @type {Rows<{ n: number }>} */
    const leads = await tx.query(LEADS_SQL, [b.teamId]);
    if (leads.rows[0].n <= 1) throw refuse("conflict", LAST_LEAD, "role");
  }
  /** @type {Rows<{ d: string }>} */
  const day = await tx.query("select to_char(current_date, 'YYYY-MM-DD') as d");
  const today = day.rows[0].d;
  /** @type {Rows<{ id: string, fromDay: string }>} */
  const found = await tx.query(
    `select id, effective_from::text as from_day from membership where member_id = $1 and effective_from <= current_date
      order by effective_from desc, id desc limit 1 for update`,
    [b.id]
  );
  const current = found.rows[0];
  let id;
  if (current && current.fromDay === today) {
    await tx.query("update membership set role = $1 where id = $2", [input.role, current.id]);
    id = current.id;
  } else {
    const row = await insertRecord(tx, "membership", {
      id: newId("mem"),
      memberId: b.id,
      teamId: b.teamId,
      role: input.role,
      effectiveFrom: today,
      sample: false
    });
    id = row.id;
  }
  return { changes: [change("membership", id, "role", b.role, input.role)], undoId: null, touched: [b.id] };
}
