/* Whose a line of the CRM copy is. Every line names the connector it came from in its raw column; one that names none was written
   by the built-in copy (run.ts).

   Two CRMs may give the same number to two people, so each writes keys of its own: the first CRM of an installation the plain number
   ("candidate:51001"), a later one the number behind a mark ("candidate:s2-51001"). A CRM keeps its mark for good, because needs, notes
   and photos hang on the key. The sample's and a file's ids are words of our own, which no CRM's number meets: they count for no CRM. */

import { z } from "zod";
import type { Queryable, Rows } from "../db/database.ts";
import type { CopyObject } from "./contract-copy.ts";

/** The sample CRM connector's name in the settings (connectors/crm/sample). */
export const SAMPLE_CONNECTOR = "sample";

/** What a person of an imported file names in the connector's place (usecases/import/add.ts). No connector can have this name: a
    folder of connectors/ holds letters, digits, _ and - only. */
export const FILE_SOURCE = "@file";
/** The lines of crm_person that are not of a file: a copy of the CRM reads, counts and removes these only. */
export const NOT_OF_A_FILE = `raw_list ->> 'connector' is distinct from '${FILE_SOURCE}'`;

/** The people "Removed people" may list: no CRM stopped listing the sample's, whose lines another CRM's copy only hides. */
export const NOT_OF_THE_SAMPLE = `raw_list ->> 'connector' is distinct from '${SAMPLE_CONNECTOR}'`;

/** The tables that hold lines of a CRM, each with the column that says where a line came from. */
export const LINES: readonly { table: string; raw: string }[] = [
  { table: "crm_person", raw: "raw_list" },
  { table: "crm_company", raw: "raw" },
  { table: "crm_contact", raw: "raw" },
  { table: "crm_opportunity", raw: "raw" },
  { table: "crm_positioning", raw: "raw" },
  { table: "crm_action", raw: "raw" }
];

/** The mark of each CRM's keys, by the name of its connector: one row of app_state. */
const KEYS_ROW = "@server/crm-keys";
const marksSchema = z.record(z.string(), z.string().regex(/^(s[1-9]\d*-)?$/));
const LOCK_KEY = 726650104; /* one advisory lock: two processes never give one mark twice */

/** A line of any CRM: neither the sample's nor a file's. The sample's contacts name no connector (drop-sample.ts). */
export const ofACrm = ({ table, raw }: { table: string; raw: string }) =>
  `coalesce(${raw} ->> 'connector', '') not in ('${SAMPLE_CONNECTOR}', '${FILE_SOURCE}')${
    table === "crm_contact"
      ? ` and (${raw} ->> 'connector' is not null or ${raw} ->> 'sample' is distinct from 'true')`
      : ""
  }`;
/** A line of a CRM that is not $1. */
const others = (line: { table: string; raw: string }) =>
  `${line.raw} ->> 'connector' is distinct from $1 and ${ofACrm(line)}`;
const anyLine = (condition: (line: (typeof LINES)[number]) => string) =>
  LINES.map(l => `exists (select 1 from ${l.table} where ${condition(l)})`).join(" or ");

/** What goes before each number of this CRM in the keys of its lines: "" or "s2-". Settled at its first run, and never changed. */
export async function prefixOf(tx: Queryable, connector: string): Promise<string> {
  if (connector === SAMPLE_CONNECTOR) return "";
  await tx.query("select pg_advisory_xact_lock($1)", [LOCK_KEY]);
  const { rows }: Rows<{ value: unknown }> = await tx.query("select value from app_state where key = $1", [KEYS_ROW]);
  const marks = marksSchema.parse(rows[0]?.value ?? {});
  if (Object.hasOwn(marks, connector)) return marks[connector];
  const {
    rows: [here]
  }: Rows<{ own: boolean; other: boolean }> = await tx.query(
    `select ${anyLine(l => `${l.raw} ->> 'connector' = $1`)} as own, ${anyLine(others)} as other`,
    [connector]
  );
  const given = Object.values(marks);
  let n = 2;
  while (given.includes(`s${n}-`)) n++;
  const mark = here.own || !(here.other || given.length) ? "" : `s${n}-`;
  await tx.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'crm-copy')
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [KEYS_ROW, JSON.stringify({ ...marks, [connector]: mark })]
  );
  return mark;
}
/** The CRM's own number of a line, from its key's: "s2-51001" is record 51001. */
export const crmNumberOf = (id: string) => id.replace(/^s[1-9]\d*-/, "");

const [PEOPLE, CLIENTS, CONTACTS, REQUESTS, PROPOSALS, ACTIONS] = LINES;
/** What leaves with each list of a new CRM, in the order of LINES: an action goes with what it is about. */
const FORMER: readonly { list: CopyObject; line: (typeof LINES)[number]; about?: string }[] = [
  { list: "people", line: PEOPLE },
  { list: "clients", line: CLIENTS },
  { list: "clients", line: CONTACTS },
  { list: "needs", line: REQUESTS },
  { list: "people", line: PROPOSALS },
  { list: "people", line: ACTIONS, about: "coalesce(about_kind, '') not in ('company', 'contact', 'opportunity')" },
  { list: "clients", line: ACTIONS, about: "about_kind in ('company', 'contact')" },
  { list: "needs", line: ACTIONS, about: "about_kind = 'opportunity'" }
];

/**
 * The lines of every CRM but this one leave the lists, for a copy that read this one whole; `wrote` is how many lines of each list it
 * wrote. A list that brought none removes none of the others'. Nothing is deleted: whoever is in a need stays there, and a copy
 * of the former CRM brings its lines back under the same keys. The sample removes nobody of the agency's own.
 */
export async function leaveFormer(
  tx: Queryable,
  connector: string,
  wrote: Record<CopyObject, number>
): Promise<number> {
  let left = 0;
  if (connector === SAMPLE_CONNECTOR) return left;
  for (const { list, line, about = "true" } of FORMER) {
    if (!wrote[list]) continue;
    const { rowCount } = await tx.query(
      `update ${line.table} set removed_at = now() where removed_at is null and ${about} and ${others(line)}`,
      [connector]
    );
    left += rowCount;
  }
  return left;
}
/** The CRMs whose people or clients are in the lists now, the one with the most lines first; null for the built-in copy. */
export async function crmsHere(db: Queryable): Promise<(string | null)[]> {
  const { rows: made } = await db.query("select 1 as made where to_regclass('crm_person') is not null");
  if (!made.length) return [];
  const [people, clients] = LINES;
  /* the clients first, as ensureCrmCopy takes the tables: the other way round, the two can wait for each other */
  const { rows }: Rows<{ name: string | null }> = await db.query(
    `select name from (${[clients, people]
      .map(l => `select ${l.raw} ->> 'connector' as name from ${l.table} where removed_at is null and ${ofACrm(l)}`)
      .join(" union all ")}) l group by name order by count(*) desc, name`
  );
  return rows.map(r => r.name);
}
