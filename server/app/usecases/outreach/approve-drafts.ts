/* Use case: approve drafts (action approve-message-draft).
   In: { draftIds }, the caller, now.
   ONE read: each draft on an open need the caller owns, with its person's block.
   Refused as a whole (nothing written) when a draft is not the caller's (not-found), was sent
   (conflict), or its person is under a rule of contact or said no in the last 6 months (refused,
   signed choice 7). A colleague's message this month never blocks (signed choice 5).
   ONE statement writes status approved. Out: { changes }. */

import type { Database, Rows } from "../../db/database.ts";
import type { RuleOfContact } from "./block-sql.ts";
import { SAY, SAID_NO_MONTHS } from "./constants.ts";
import { ruleSql, saidNoSql, blockOf } from "./block-sql.ts";
import { monthsBefore } from "./language.ts";
import { OutreachError } from "./errors.ts";

const SQL = `select d.id, d.status, p.first_name, p.last_name,
    ${ruleSql("p", "$3")} as rule, ${saidNoSql("p", "$4")} as said_no
  from message_draft d join need n on n.id = d.need_id and n.owner_member_id = $1 and n.status = 'open'
  join person p on p.id = d.person_id
  where d.id = any($2::text[])`;

export async function approveDrafts(
  db: Database,
  { draftIds }: { draftIds: string[] },
  { memberId, teamId, now }: { memberId: string; teamId: string | null; now: Date }
) {
  const ids = [...new Set(draftIds)];
  const {
    rows
  }: Rows<{
    id: string;
    status: string;
    firstName: string;
    lastName: string;
    rule: RuleOfContact | null;
    saidNo: string | null;
  }> = await db.query(SQL, [memberId, ids, teamId, monthsBefore(now, SAID_NO_MONTHS)]);
  const missing = ids.find(id => !rows.some(r => r.id === id));
  if (missing) throw new OutreachError("not-found", `${SAY.noDraft}: ${missing}`, "draftIds");
  for (const r of rows) {
    const block = blockOf(r.rule, r.saidNo, SAY);
    if (block) throw new OutreachError("refused", `${r.firstName} ${r.lastName}: ${block.label}`, "draftIds");
    if (r.status === "sent")
      throw new OutreachError("conflict", `${r.firstName} ${r.lastName}: ${SAY.alreadySent}`, "draftIds");
  }
  const open = rows.filter(r => r.status !== "approved");
  if (open.length)
    await db.query("update message_draft set status = 'approved' where id = any($1::text[])", [open.map(r => r.id)]);
  return {
    changes: open.map(r => ({
      record: "message-draft",
      id: r.id,
      field: "status",
      before: r.status,
      after: "approved"
    }))
  };
}
