/* Undoes an import: for a day, by the person who made it or an administrator. It deletes people, so it takes no chance:

     who goes     the lines this import wrote, and no other: their connector is the file's and they name this import
     who stays    whoever is in a need, a conversation or a sequence (crm-copy/in-use.ts, the one place that says so). When it cannot
                  tell, it throws, and nobody is removed
     what else    the opt-outs the file told of people who were already here, and what a page kept of who goes: someone whose profile was
                  opened is in two of its documents, and no recruiter's work hangs on that

   One transaction: all of it or nothing. The lines are locked before the documents, as erase.ts and clear-sample.ts take them, and the
   documents by their key; no page can put somebody in a need between the question and the removal. */

import { z } from "zod";
import type { ImportUndone, LastImport } from "../../../../src/contracts/import.ts";
import { inUse } from "../../crm-copy/in-use.ts";
import { forgetKept } from "../../crm-copy/read/kept.ts";
import { FILE_SOURCE } from "../../crm-copy/sources.ts";
import type { Database, Queryable, Rows } from "../../db/database.ts";
import { forgetIndex } from "../../match/store.ts";
import { type Imports, lockImports, readImports, writeImports } from "./imports.ts";

/** Why an import is not undone. */
export class UndoRefusal extends Error {
  code: "not-found" | "forbidden";
  constructor(code: UndoRefusal["code"], message: string) {
    super(message);
    this.code = code;
  }
}

type Asks = { by: string; admin: boolean; now?: Date };
const mayUndo = ({ by }: Imports[string], who: Asks) => who.admin || by === who.by;

/** The last import this person may still undo: their own, or anybody's for an administrator. */
export async function lastImport(db: Queryable, who: Asks): Promise<LastImport | null> {
  const [last] = Object.entries(await readImports(db, who.now ?? new Date()))
    .filter(([, x]) => mayUndo(x, who))
    .sort(([, a], [, b]) => Date.parse(b.at) - Date.parse(a.at));
  if (!last) return null;
  const [id, { file, added, optOuts }] = last;
  return { id, file, added, optOuts };
}

/** The people a page keeps, by the document and the field that hold them. */
const HELD = { "data": "people", "ui.people": "added" } as const;
const list = z.array(z.looseObject({ id: z.unknown(), bo: z.looseObject({ id: z.unknown() }).nullish() }).nullable());
const doc = z.looseObject({});

/** Takes who goes out of what the pages kept of them. Someone found elsewhere and made one with a line that goes stays, without it.
    Answers the keys it met. */
async function leavePages(tx: Queryable, gone: Set<string>): Promise<Set<string>> {
  const met = new Set<string>();
  const { rows }: Rows<{ key: string; value: unknown }> = await tx.query(
    "select key, value from app_state where key = any($1::text[]) order by key",
    [Object.keys(HELD)]
  );
  for (const [key, field] of Object.entries(HELD)) {
    const value = doc.safeParse(rows.find(r => r.key === key)?.value).data,
      inner = value && "d" in value ? doc.safeParse(value.d).data : value,
      people = list.safeParse(inner?.[field]).data;
    if (!value || !inner || !people) continue;
    let changed = false;
    const left = people.flatMap(p => {
      const line = String(p?.bo?.id ?? p?.id);
      if (!p || !gone.has(line)) return [p];
      met.add(line);
      changed = true;
      if (p.bo?.id == null || p.id == null || String(p.id) === line) return [];
      const { bo: _line, ...own } = p;
      return [own];
    });
    if (!changed) continue;
    const next = { ...inner, [field]: left };
    await tx.query(
      "update app_state set value = $2::jsonb, updated_at = now(), updated_by = 'import-undo' where key = $1",
      [key, JSON.stringify("d" in value ? { ...value, d: next } : next)]
    );
  }
  return met;
}

export async function undoImport(
  db: Pick<Database, "transaction">,
  { id, ...who }: Asks & { id: string }
): Promise<ImportUndone> {
  const said = await db.transaction(async (tx): Promise<ImportUndone> => {
    await lockImports(tx);
    const { [id]: one, ...others } = await readImports(tx, who.now ?? new Date());
    if (!one) throw new UndoRefusal("not-found", "this import can no longer be undone");
    if (!mayUndo(one, who))
      throw new UndoRefusal("forbidden", "only who made this import, or an administrator, undoes it");

    const { rows }: Rows<{ id: string }> = await tx.query(
      `select id from crm_person where raw_list ->> 'connector' = $1 and raw_list ->> 'import' = $2 order by id for update`,
      [FILE_SOURCE, id]
    );
    await tx.query("select 1 from app_state where key = any($1::text[]) order by key for update", [Object.keys(HELD)]);
    const { people: used } = await inUse(tx, { lock: true });
    const go = rows.map(r => r.id).filter(line => !used.has(line)),
      gone = new Set(go);

    await tx.query(
      `delete from crm_person where id = any($1::text[]) and raw_list ->> 'connector' = $2 and raw_list ->> 'import' = $3`,
      [go, FILE_SOURCE, id]
    );
    await tx.query("delete from file_opt_out where import_id = $1", [id]);
    /* the links and the waiting pairs of the search for duplicates (crm-copy/doubles.ts); a recruiter's answer on a pair stays */
    await tx.query(
      `delete from app_state where left(key, 22) in ('@server/crm-doubles.l.', '@server/crm-doubles.p.')
         and value ->> 'copy' = any($1::text[])`,
      [go]
    );
    const left = await leavePages(tx, gone);
    await writeImports(tx, others);
    return { removed: go.length, stay: rows.length - go.length, left: [...left] };
  });
  /* no run of a copy tells these that its lines changed */
  forgetKept(db);
  forgetIndex();
  return said;
}
