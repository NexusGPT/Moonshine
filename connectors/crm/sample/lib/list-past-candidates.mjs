/* listPastCandidates({ text }): people CRM holds as past candidates whose name holds every word
   of `text`, accents and case ignored ("matheo" finds "Mathéo D’Hondtsche"). An empty text gives
   every past candidate. Latest interview first. One statement; the words are matched in code
   because the local Postgres has no unaccent extension and the sample set is small. */

import { COLUMNS, toPerson } from "./rows.mjs";
import { storeFailure, CrmAdapterError } from "./errors.mjs";
import { matchesAllWords } from "./fold.mjs";

/** @param {{ db: { query: Function } }} deps @param {{ text: string }} args */
export async function listPastCandidates({ db }, args) {
  const text = args?.text;
  if (typeof text !== "string")
    throw new CrmAdapterError("invalid", "text must be a text (empty for every past candidate).", { field: "text" });
  try {
    const { rows } = await db.query(
      `select ${COLUMNS} from crm_record where kind = 'past candidate' order by last_interview desc nulls last, name, id`
    );
    return rows
      .filter((/** @type {Record<string, unknown>} */ r) => matchesAllWords(text, String(r.name)))
      .map(toPerson);
  } catch (e) {
    throw storeFailure("listPastCandidates", e);
  }
}
