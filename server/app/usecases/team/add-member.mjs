/* Action add-member (J12.5; outside the shared ACTIONS list, see the handoff): a partner adds a member to their
   own team. Writes member, membership (role member, in force from today) and one member-industry per industry.
   The member is pending until the first sign-in (no preference row, no first sign-in step done).
   Input: exactly one of
     - nexusIdentity: a copy hosted on Nexus; the member row is keyed by that identity (kind IDENTITY_KIND);
     - email: a local installation; the member row IS the pending invitation: identity = the lower-cased e-mail,
       identity_kind PENDING_KIND (server/app/identity/invitations.mjs). The sign-in connector lets that e-mail sign up
       with the invitation code (hardening, 9 December 2026), and the first sign-in binds the row to the account.
       The code is made here (identity/invitations.mjs issueInvitationCode), kept only hashed, and answered ONCE, in
       once.code of this action's answer (routes/team/_action.mjs). The same e-mail added again by the same team: the code is replaced (before: 409
       "This e-mail is already invited."); a pending invitation of another team stays 409.
       The undo of an invitation (undoId = the pending member id; before: null): POST /api/actions/withdraw-invitation
       { memberId: undoId }, after which the code no longer works. Without an e-mail, undoId stays null as before. */

import { insertRecord, newId, change, refuse } from "./write.mjs";
import { OWN_TEAM_ONLY } from "./scope.mjs";
import { PENDING_KIND, CODE_DAYS, issueInvitationCode } from "../../identity/invitations.mjs";
import { productName } from "../../../settings/load.mjs";

export const ALREADY_INVITED = "This e-mail is already invited.";

async function insertPendingMember(tx, { email, name, unit }) {
  const id = newId("member");
  await tx.query("insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, $3, $4, $5, false)", [id, email, PENDING_KIND, name, unit]);
  return { id, name };
}

export async function addMember({ tx, me, input }) {
  if (input.teamId !== me.team.id) throw refuse("forbidden", OWN_TEAM_ONLY, "teamId");
  let member;
  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase();
    const taken = await tx.query(
      `select b.id, (select mm.team_id from membership mm where mm.member_id = b.id order by mm.effective_from desc, mm.id desc limit 1) as team_id
         from member b where b.identity_kind = $1 and b.identity = $2 for update`, [PENDING_KIND, email]);
    if (taken.rows.length) {
      if (taken.rows[0].teamId !== me.team.id) throw refuse("conflict", ALREADY_INVITED, "email");
      const code = await issueInvitationCode(tx, email);
      return { changes: [change("member", taken.rows[0].id, "invitation", null, "replaced")], undoId: taken.rows[0].id, touched: [taken.rows[0].id], created: { memberId: taken.rows[0].id }, once: { code, days: CODE_DAYS } };
    }
    member = await insertPendingMember(tx, { email, name: input.name, unit: me.member.unit });
    member.code = await issueInvitationCode(tx, email);
  } else {
    const taken = await tx.query("select id from member where identity = $1", [input.nexusIdentity]);
    if (taken.rows.length) throw refuse("conflict", `This Nexus identity is already in ${productName()}.`, "nexusIdentity");
    member = await insertRecord(tx, "member", { id: newId("member"), nexusIdentity: input.nexusIdentity, name: input.name, unit: me.member.unit, sample: false });
  }
  const today = (await tx.query("select to_char(current_date, 'YYYY-MM-DD') as d")).rows[0].d;
  const mem = await insertRecord(tx, "membership", { id: newId("mem"), memberId: member.id, teamId: me.team.id, role: input.role ?? "member", effectiveFrom: today, sample: false });
  const changes = [change("member", member.id, "name", null, member.name), change("membership", mem.id, "teamId", null, mem.teamId)];
  const seen = new Set();
  for (const word of input.industries) {
    const key = word.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const ind = await insertRecord(tx, "member-industry", { id: newId("ind"), memberId: member.id, industry: word.trim(), focus: null, sample: false });
    changes.push(change("member-industry", ind.id, "industry", null, ind.industry));
  }
  return { changes, undoId: member.code ? member.id : null, touched: [member.id], created: { memberId: member.id }, ...(member.code ? { once: { code: member.code, days: CODE_DAYS } } : {}) };
}
