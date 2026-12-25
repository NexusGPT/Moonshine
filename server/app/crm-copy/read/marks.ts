/* The marks of the people a screen shows: "Do not contact", "No e-mail", "No calls". The pages keep a person as they were when they
   joined the app, so what the CRM said since is asked here, by their keys in the copy. */

import type { Rows } from "../../db/database.ts";
import { OPT_OUT_COLUMNS, type OptOutRow, optedOutInFile, optOutOf } from "../file-opt-outs.ts";
import type { PersonRow, Queryable } from "../schema.ts";
import { copyVersion } from "./kept.ts";

/** optOutFile: only an imported file says the opt-out, not the CRM. */
export type ContactMarks = { doNotContact: boolean; noEmail: boolean; noCalls: boolean; optOutFile: boolean };

/** Who of these has a mark, also when the CRM no longer lists them; nobody else is named. inFile: the people a page holds, by its own
    id, of whom an imported file says it, those in no CRM too. version changes with each copy that ends, and is null while one runs. */
export async function readMarks(
  db: Queryable,
  ids: string[]
): Promise<{ version: string | null; marks: { [id: string]: ContactMarks }; inFile: string[] }> {
  const { version, running } = await copyVersion(db);
  const { rows }: Rows<Pick<PersonRow, "id" | "doNotContact" | "noCalls"> & OptOutRow> = await db.query(
    `select p.id, p.do_not_contact, p.no_email, p.no_calls, ${OPT_OUT_COLUMNS("p")} from crm_person p
     where p.id = any($1::text[]) and (p.do_not_contact or p.no_email or p.no_calls or ${optedOutInFile("p")})`,
    [ids]
  );
  const { rows: told }: Rows<{ id: string }> = await db.query(
    "select distinct substr(key, 5) as id from file_opt_out where left(key, 4) = 'app:' order by 1"
  );
  return {
    version: running ? null : version,
    marks: Object.fromEntries(
      rows.map(r => [r.id, { doNotContact: r.doNotContact, ...optOutOf(r), noCalls: r.noCalls === true }])
    ),
    inFile: told.map(r => r.id)
  };
}
