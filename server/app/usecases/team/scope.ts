/* The scope of a partner's team edits: a partner changes only the members whose membership in force is in
   the partner's own team. The scope always comes from the authenticated person (`me`), never from the request body. */

import type { Queryable, Rows } from "../../db/database.ts";
import { refuse } from "./write.ts";
import { PENDING_KIND, REMOVED_KIND } from "../../identity/invitations.ts";
import { productName } from "../../../settings/load.ts";

export const OWN_TEAM_ONLY = "A partner changes only their own team.";

const IN_FORCE_SQL = `
select b.id, b.name, b.unit, m.team_id, m.role
  from member b
  left join lateral (select mm.team_id, mm.role from membership mm
                      where mm.member_id = b.id and mm.effective_from <= current_date
                      order by mm.effective_from desc, mm.id desc limit 1) m on true
 where b.id = $1`;

/** The member `memberId` with its team in force, refused unless it is in the caller's team. */
export async function memberOfMyTeam(
  tx: Queryable,
  me: { team: { id: string } },
  memberId: string
): Promise<{ id: string; name: string; unit: string | null; teamId: string; role: string }> {
  const { rows }: Rows<{ id: string; name: string; unit: string | null; teamId: string; role: string }> =
    await tx.query(IN_FORCE_SQL, [memberId]);
  const b = rows[0];
  if (!b) throw refuse("not-found", `This member is not in ${productName()}.`, "memberId");
  if (b.teamId !== me.team.id) throw refuse("forbidden", OWN_TEAM_ONLY, "memberId");
  return b;
}

const LAST_LEAD = "A team needs at least one team lead: make someone else team lead first.";
/* The other team leads of a team who can sign in (the membership in force is the latest on or before today): a person invited who
   has not signed up leads nobody yet. */
const OTHER_LEADS_SQL = `
select count(*)::int as n from (
  select distinct on (m.member_id) m.member_id, m.team_id, m.role
    from membership m
   where m.effective_from <= current_date
     and not exists (select 1 from member x where x.id = m.member_id and x.identity_kind in ($3, $4))
   order by m.member_id, m.effective_from desc, m.id desc) i
 where i.team_id = $1 and i.role = 'partner' and i.member_id <> $2`;

/** Refuses a change that takes this member from the leads of their team when no other lead of it can sign in. */
export async function keepsLead(tx: Queryable, b: { id: string; teamId: string; role: string }, field: string) {
  if (b.role !== "partner") return;
  const { rows }: Rows<{ n: number }> = await tx.query(OTHER_LEADS_SQL, [b.teamId, b.id, PENDING_KIND, REMOVED_KIND]);
  if (!rows[0].n) throw refuse("conflict", LAST_LEAD, field);
}
