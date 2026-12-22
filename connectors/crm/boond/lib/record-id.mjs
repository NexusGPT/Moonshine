/* The record id of an interview written to CRM: `bra1.` + base64url of { a, p, at }.
   - a: the CRM action id (what undoRecord deletes),
   - p: the person key the write used (`candidate:<id>` or `resource:<id>`),
   - at: the recordedAt of the write.
   The pipeline undo reads { id: p, at } from it the same way it reads the sample id. The undo itself never
   trusts `at` or `p`: it reads the action back from CRM (undo-record.mjs). */

const PREFIX = "bra1.";

/** @param {{ a: string, p: string, at: string }} parts */
export const encodeRealRecordId = parts => PREFIX + Buffer.from(JSON.stringify(parts), "utf8").toString("base64url");

/** @returns {{ actionId: string, id: string, at: string } | null} */
/** @param {unknown} recordId */
export function decodeRealRecordId(recordId) {
  if (typeof recordId !== "string" || !recordId.startsWith(PREFIX)) return null;
  let p;
  try {
    p = JSON.parse(Buffer.from(recordId.slice(PREFIX.length), "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !p ||
    typeof p.a !== "string" ||
    !p.a ||
    typeof p.p !== "string" ||
    !p.p ||
    typeof p.at !== "string" ||
    Number.isNaN(Date.parse(p.at))
  )
    return null;
  return { actionId: p.a, id: p.p, at: p.at };
}
