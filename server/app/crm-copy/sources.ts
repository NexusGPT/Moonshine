/* Whose a line of the CRM copy is. Every line names the connector it came from in its raw column; one that names none was written
   by the built-in copy (run.ts). */

/** The sample CRM connector's name in the settings (connectors/crm/sample). */
export const SAMPLE_CONNECTOR = "sample";

/** What a person of an imported file names in the connector's place (usecases/import/add.ts). No connector can have this name: a
    folder of connectors/ holds letters, digits, _ and - only. */
export const FILE_SOURCE = "@file";
/** The lines of crm_person that are not of a file: a copy of the CRM reads, counts and removes these only. */
export const NOT_OF_A_FILE = `raw_list ->> 'connector' is distinct from '${FILE_SOURCE}'`;

/** The tables that hold lines of a CRM, each with the column that says where a line came from. */
export const LINES: readonly { table: string; raw: string }[] = [
  { table: "crm_person", raw: "raw_list" },
  { table: "crm_company", raw: "raw" },
  { table: "crm_contact", raw: "raw" },
  { table: "crm_opportunity", raw: "raw" },
  { table: "crm_positioning", raw: "raw" },
  { table: "crm_action", raw: "raw" }
];
