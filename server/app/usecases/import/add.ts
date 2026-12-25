/* Adds the people of a file to the copy of the CRM's people, each as a line whose connector is FILE_SOURCE, so no copy of a CRM
   touches them. Everybody or nobody: one statement, in one transaction, and two imports wait for each other. The file is read and
   compared again here: when the people to add are not as many as the button said, nobody is added and the new figures come back.
   About someone already here the file is believed on one point: "No e-mail". That mark is kept apart from their line (file_opt_out), so
   the next copy of their CRM leaves it. Nothing else about them changes, and the answer counts nobody as changed. The file itself is never
   kept; its name is, for the day in which the import can be undone (undo.ts). */

import { randomBytes } from "node:crypto";
import type { ImportCheck, ImportDone, ImportField } from "../../../../src/contracts/import.ts";
import { plain } from "../../crm-copy/common.ts";
import { forgetKept } from "../../crm-copy/read/kept.ts";
import type { Database } from "../../crm-copy/schema.ts";
import { FILE_SOURCE } from "../../crm-copy/sources.ts";
import { searchSql } from "../../crm-copy/upsert.ts";
import { forgetIndex } from "../../match/store.ts";
import { type FilePerson, checkFile, linkOf } from "./check.ts";
import { lockImports, readImports, writeImports } from "./imports.ts";

const COLUMNS = `id, kind, crm_id, first_name, last_name, title, town, country, emails, phones, linkedin_url, skills, no_email, raw_list,
  name_search`;
const ADD_SQL = `insert into crm_person (${COLUMNS}, search)
  select ${COLUMNS}, ${searchSql({
    first: "x.first_name",
    last: "x.last_name",
    title: "x.title",
    skills: "x.skills",
    tools: "'[]'::jsonb",
    town: "x.town",
    summary: "null"
  })} from jsonb_populate_recordset(null::crm_person, $1::jsonb) x`;

function rowOf(p: FilePerson, id: string) {
  const crm_id = `file-${id}-${p.line}`;
  return {
    id: `candidate:${crm_id}`,
    kind: "candidate",
    crm_id,
    first_name: p.first,
    last_name: p.last,
    title: p.title,
    town: p.town,
    country: p.country,
    emails: p.emails,
    phones: p.phone ? [p.phone] : [],
    linkedin_url: p.handle ? linkOf(p.handle) : null,
    skills: p.skills,
    no_email: p.noEmail,
    raw_list: {
      connector: FILE_SOURCE,
      import: id,
      line: p.line,
      name: p.name,
      positions: p.title || p.company ? [{ title: p.title ?? "", company: p.company, from: null, to: null }] : [],
      history: []
    },
    name_search: plain(p.name)
  };
}

/** Adds them, or answers the new figures when they are not `expect`. */
export async function addPeople(
  db: Database,
  {
    text,
    columns,
    expect,
    file,
    by,
    now = new Date()
  }: { text: string; columns: (ImportField | null)[]; expect: number; file: string; by: string; now?: Date }
): Promise<{ done: ImportDone; check: ImportCheck } | { changed: ImportCheck }> {
  const said = await db.transaction(async tx => {
    await lockImports(tx);
    const { answer, people, optOuts } = await checkFile(tx, { text, columns });
    if (people.length !== expect || !(people.length || answer.optOuts)) return { changed: answer };
    const id = randomBytes(4).toString("hex");
    await tx.query(ADD_SQL, [JSON.stringify(people.map(p => rowOf(p, id)))]);
    await tx.query("insert into file_opt_out (import_id, key) select $1, k from unnest($2::text[]) k", [id, optOuts]);
    const brought = { added: people.length, optOuts: answer.optOuts };
    await writeImports(tx, { ...(await readImports(tx, now)), [id]: { file, by, at: now.toISOString(), ...brought } });
    return { done: { id, ...brought }, check: answer };
  });
  if ("done" in said) {
    /* the kept counts and the match index follow the runs of a copy, and an import is none */
    forgetKept(db);
    forgetIndex();
  }
  return said;
}
