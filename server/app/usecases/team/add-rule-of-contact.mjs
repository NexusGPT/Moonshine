/* Action add-rule-of-contact (J12.7, J16.5): a partner puts a person or a whole client on the list of who
   must never be contacted, with the reason. A firm rule names no team; a team rule names the partner's
   own team. The same target twice in the same scope is refused (state addperson-dup). A firm rule on a person who is not a sample is
   also recorded, in the same transaction, in the do-not-contact outbox (usecases/outreach/opt-out-outbox.mjs), where it stays even if the
   rule is taken off; a team's own rule stays the team's. */

/** @import { TeamArgs, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
import { insertRecord, newId, change, refuse } from "./write.mjs";
import { OWN_TEAM_ONLY } from "./scope.mjs";
import { productName } from "../../../settings/load.mjs";
import { recordSaidNo } from "../outreach/opt-out-outbox.mjs";

/** @param {TeamArgs<ActionInput<"add-rule-of-contact">>} args */
export async function addRuleOfContact({ tx, me, input, at }) {
  if ((input.scope === "team") !== (input.teamId !== null))
    throw refuse("invalid", "A team rule names its team; a firm rule names none.", "teamId");
  if (input.scope === "team" && input.teamId !== me.team.id) throw refuse("forbidden", OWN_TEAM_ONLY, "teamId");
  const t = input.target;
  /** @type {Rows<{ id: string, url?: string | null, sample?: boolean }>} */
  const found =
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
