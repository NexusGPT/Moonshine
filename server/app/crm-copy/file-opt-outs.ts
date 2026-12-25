/* The opt-outs of e-mail that an imported file told of people who were already here: one row of file_opt_out for each name the person is
   known by (0011_file_opt_out.up.sql says which). A copy of the CRM never writes there, so the mark outlives it; the undo of the import
   takes it away (usecases/import/undo.ts). */

import { FILE_SOURCE } from "./sources.ts";

export const copyKey = (id: string) => `copy:${id}`;
export const appKey = (id: string) => `app:${id}`;
export const mailKey = (mail: string) => `mail:${mail}`;
/** The two ways an address writes one name: as it is, and encoded. */
export const linkKeys = (handle: string) => [
  ...new Set([`link:${handle}`, `link:${encodeURIComponent(handle).toLowerCase()}`])
];

/** Whether a file says it of this line of crm_person. */
export const optedOutInFile = (line: string) =>
  `exists (select 1 from file_opt_out f where f.key = 'copy:' || ${line}.id)`;
/** The two columns of a line that say who told it: a file only, or the CRM too. */
export const OPT_OUT_COLUMNS = (line: string) =>
  `${optedOutInFile(line)} as in_file, coalesce(${line}.raw_list ->> 'connector' = '${FILE_SOURCE}', false) as from_file`;
export type OptOutRow = { noEmail: boolean | null; inFile: boolean; fromFile: boolean };
/** Whether they opted out, and whether an imported file alone says so. */
export function optOutOf({ noEmail, inFile, fromFile }: OptOutRow): { noEmail: boolean; optOutFile: boolean } {
  const crm = noEmail === true && !fromFile;
  return { noEmail: noEmail === true || inFile, optOutFile: !crm && (noEmail === true || inFile) };
}
