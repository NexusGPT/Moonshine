/* Action change-role: a team lead (role partner) makes a member of their own team a team lead ("partner") or a recruiter
   ("member"). The membership in force keeps the history: a membership that starts today has its role changed; an older
   one stays as it was, and a new membership of the same team with the new role starts today (the latest one on or before
   today is the one in force, identity/person-query.ts). The last team lead of a team who can sign in keeps the role (409, in words).
   A recruiter is refused by the action's own role check; a team lead of another team by memberOfMyTeam (403). */

import type { TeamArgs, TeamLaneInput } from "../types.ts";
import type { Rows } from "../../db/database.ts";
import { keepsLead, memberOfMyTeam } from "./scope.ts";
import { insertRecord, newId, change, refuse } from "./write.ts";

export const SAME_ROLE = "This person already has this role.";

export async function changeRole({ tx, me, input }: TeamArgs<TeamLaneInput<"change-role">>) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  if (b.role === input.role) throw refuse("conflict", SAME_ROLE, "role");
  await keepsLead(tx, b, "role");
  const day: Rows<{ d: string }> = await tx.query("select to_char(current_date, 'YYYY-MM-DD') as d");
  const today = day.rows[0].d;
  const found: Rows<{ id: string; fromDay: string }> = await tx.query(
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
