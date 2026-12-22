/* Use case: write a note on a person, a client or a thread (action `add-note`), in ONE transaction with
   one alert per mentioned person.

   In: tx, { memberId (the author: the signed-in person), input { subject { kind, id }, text, mentions }, now }.
   Computation:
     1. the subject must exist (person, client or thread row), else not-found field subject;
     2. every mention must be a member id, else invalid field mentions; a repeated id counts once;
     3. one `note` row: author = caller, text trimmed, mentions, at = now;
     4.
   Out: { noteId, changes, outbox }. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { ActionInput, Publish } from "../types.ts";
import type { Change } from "../../../../src/contracts/types.ts";
import { randomUUID } from "node:crypto";
import { raiseAlert } from "../settings/index.ts";
import { PeopleRefusal } from "../people/refusal.ts";
import { PEOPLE_TIME_ZONE } from "../../../../src/contracts/screens/api-people.ts";
import { productName } from "../../../settings/load.ts";

const SUBJECT_SQL: Record<"person" | "client" | "thread", string> = {
  person: "select id, sample from person where id = $1",
  client: "select id, sample from client where id = $1",
  thread: "select id, sample from thread where id = $1"
};
const MEMBERS_SQL = "select id from member where id = any($1::text[])";
const INSERT_SQL =
  "insert into note (id, subject, author_id, text, mentions, at, sample) values ($1, $2, $3, $4, $5, $6, $7)";

export async function addNote(
  tx: Queryable,
  { memberId, input, now }: { memberId: string; input: ActionInput<"add-note">; now: string }
) {
  const subjects: Rows<{ id: string; sample: boolean }> = await tx.query(SUBJECT_SQL[input.subject.kind], [
    input.subject.id
  ]);
  const subject = subjects.rows[0];
  if (!subject)
    throw new PeopleRefusal("not-found", `No ${input.subject.kind} has the id ${input.subject.id}`, "subject");
  const mentions = [...new Set(input.mentions)];
  const members: Rows<{ id: string }> = await tx.query(MEMBERS_SQL, [mentions]);
  const known = new Set(members.rows.map(r => r.id));
  const unknown = mentions.filter(m => !known.has(m));
  if (unknown.length)
    throw new PeopleRefusal("invalid", `Nobody in ${productName()} has the id ${unknown.join(", ")}`, "mentions");

  const noteId = `note-${randomUUID()}`;
  const text = input.text.trim();
  await tx.query(INSERT_SQL, [
    noteId,
    JSON.stringify(input.subject),
    memberId,
    text,
    JSON.stringify(mentions),
    now,
    false
  ]);
  const changes: Change[] = [{ record: "note", id: noteId, field: "text", before: null, after: text }];

  const outbox: { to: string; event: Parameters<Publish>[1] }[] = [];
  const inTx: Pick<Database, "transaction"> = { transaction: fn => fn(tx) };
  const queue = (to: string, event: Parameters<Publish>[1]) => {
    outbox.push({ to, event });
  };
  for (const m of mentions) {
    const { alert } = await raiseAlert(
      inTx,
      { memberId: m, kind: "mention", target: { record: "note", id: noteId }, at: now, sample: false },
      { publish: queue, timeZone: PEOPLE_TIME_ZONE }
    );
    changes.push({ record: "alert", id: alert.id, field: "memberId", before: null, after: m });
  }
  return { noteId, changes, outbox };
}
