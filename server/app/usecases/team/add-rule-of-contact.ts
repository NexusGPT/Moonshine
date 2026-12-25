/* Action add-rule-of-contact (J12.7, J16.5): a partner puts a person or a whole client on the list of who
   must never be contacted, with the reason. A firm rule names no team; a team rule names the partner's
   own team. The same target twice in the same scope is refused (state addperson-dup). A firm rule on a person who is not a sample is
   also recorded, in the same transaction, in the do-not-contact outbox (usecases/outreach/opt-out-outbox.ts), where it stays even if the
   rule is taken off; a team's own rule stays the team's. */

import type { RuleOfContact } from "../../../../src/contracts/types.ts";
import type { TeamArgs } from "../types.ts";
import type { Rows } from "../../db/database.ts";
import { insertRecord, newId, change, refuse } from "./write.ts";
import { OWN_TEAM_ONLY } from "./scope.ts";
import { productName } from "../../../settings/load.ts";
import { recordSaidNo } from "../outreach/opt-out-outbox.ts";

export async function addRuleOfContact({
  tx,
  me,
  input,
  at
}: TeamArgs<Pick<RuleOfContact, "target" | "reason" | "scope" | "teamId">>) {
  if ((input.scope === "team") !== (input.teamId !== null))
    throw refuse("invalid", "A team rule names its team; a firm rule names none.", "teamId");
  if (input.scope === "team" && input.teamId !== me.team.id) throw refuse("forbidden", OWN_TEAM_ONLY, "teamId");
  const t = input.target;
  const found: Rows<{ id: string; url?: string | null; sample?: boolean }> =
    t.kind === "person"
      ? await tx.query("select id, profile_url as url, sample from person where id = $1", [t.personId])
      : await tx.query("select id from client where id = $1", [t.clientId]);
  if (!found.rows.length)
    throw refuse(
      "not-found",
      t.kind === "person" ? `This person is not in ${productName()}.` : "This client is not on the list.",
      "target"
    );
  const targetId = t.kind === "person" ? t.personId : t.clientId;
  const idKey = t.kind === "person" ? "personId" : "clientId";
  const dup = await tx.query(
    `select id from rule_of_contact where target->>'kind' = $1 and target->>'${idKey}' = $2 and scope = $3 and team_id is not distinct from $4`,
    [t.kind, targetId, input.scope, input.teamId]
  );
  if (dup.rows.length) throw refuse("conflict", "Already on the list.", "target");
  const rule = await insertRecord(tx, "rule-of-contact", {
    id: newId("roc"),
    target: t,
    reason: input.reason,
    scope: input.scope,
    teamId: input.teamId,
    setBy: me.member.id,
    at,
    sample: false
  });
  if (t.kind === "person" && input.scope === "firm" && found.rows[0].sample === false)
    await recordSaidNo(tx, { url: found.rows[0].url, why: "a rule of contact for the whole firm", at });
  return { changes: [change("rule-of-contact", rule.id, "reason", null, rule.reason)], undoId: null, touched: [] };
}
