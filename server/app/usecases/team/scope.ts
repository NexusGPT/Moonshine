/* The scope of a partner's team edits: a partner changes only the members whose membership in force is in
   the partner's own team, and only the client list of the partner's own unit. The scope always comes
   from the authenticated person (`me`), never from the request body. */

import type { Queryable, Rows } from "../../db/database.ts";
import { refuse } from "./write.ts";
import { productName } from "../../../settings/load.ts";

export const OWN_TEAM_ONLY = "A partner changes only their own team.";
export const OWN_UNIT_ONLY = "A partner keeps only the client list of their own unit.";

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

/** The caller's unit (member.unit); refused when the caller has none. */
export function myUnit(me: { member: { unit: string | null } }) {
  if (!me.member.unit) throw refuse("refused", "Your unit is not set, so you keep no client list.", null);
  return me.member.unit;
}

/** A client of the caller's unit, refused otherwise. */
export async function clientOfMyUnit(tx: Queryable, me: { member: { unit: string | null } }, clientId: string) {
  const { rows }: Rows<{ id: string; name: string; unit: string; decider: string | null; ownClient: boolean }> =
    await tx.query("select id, name, unit, decider, own_client from client where id = $1 for update", [clientId]);
  const c = rows[0];
  if (!c) throw refuse("not-found", "This client is not on the list.", "clientId");
  if (c.unit !== myUnit(me)) throw refuse("forbidden", OWN_UNIT_ONLY, "clientId");
  return c;
}
