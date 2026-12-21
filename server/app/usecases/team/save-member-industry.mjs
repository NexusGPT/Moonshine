/* Action save-member-industry (J12.2): a partner adds an industry to a member of their team, or changes the
   focus of an industry the member already has (same word, case folded). Out: the changes. */

import { memberOfMyTeam } from "./scope.mjs";
import { insertRecord, newId, change } from "./write.mjs";

export async function saveMemberIndustry({ tx, me, input }) {
  const b = await memberOfMyTeam(tx, me, input.memberId);
  const industry = input.industry.trim();
  const { rows } = await tx.query(
    "select id, focus from member_industry where member_id = $1 and lower(industry) = lower($2) order by id limit 1 for update",
    [b.id, industry]
  );
  if (rows[0]) {
    const before = rows[0].focus;
    await tx.query("update member_industry set focus = $2 where id = $1", [rows[0].id, input.focus]);
    return {
      changes: [change("member-industry", rows[0].id, "focus", before, input.focus)],
      undoId: null,
      touched: [b.id]
    };
  }
  const row = await insertRecord(tx, "member-industry", {
    id: newId("ind"),
    memberId: b.id,
    industry,
    focus: input.focus,
    sample: false
  });
  return {
    changes: [change("member-industry", row.id, "industry", null, row.industry)],
    undoId: null,
    touched: [b.id]
  };
}
