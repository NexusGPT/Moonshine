/* The marks of the people a screen shows: "Do not contact", "No e-mail", "No calls". The pages keep a person as they were when they
   joined the app, so what the CRM said since is asked here, by their keys in the copy. */

import type { Rows } from "../../db/database.ts";
import type { PersonRow, Queryable } from "../schema.ts";
import { copyVersion } from "./kept.ts";

export type ContactMarks = { doNotContact: boolean; noEmail: boolean; noCalls: boolean };

/** Who of these has a mark, also when the CRM no longer lists them; nobody else is named. version changes with each copy that ends,
    and is null while one runs. */
export async function readMarks(
  db: Queryable,
  ids: string[]
): Promise<{ version: string | null; marks: { [id: string]: ContactMarks } }> {
  const { version, running } = await copyVersion(db);
  const { rows }: Rows<Pick<PersonRow, "id" | "doNotContact" | "noEmail" | "noCalls">> = await db.query(
    "select id, do_not_contact, no_email, no_calls from crm_person where id = any($1::text[]) and (do_not_contact or no_email or no_calls)",
    [ids]
  );
  return {
    version: running ? null : version,
    marks: Object.fromEntries(
      rows.map(r => [r.id, { doNotContact: r.doNotContact, noEmail: r.noEmail === true, noCalls: r.noCalls === true }])
    )
  };
}
