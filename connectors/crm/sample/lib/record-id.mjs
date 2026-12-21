/* The id of one interview record. The sample store keeps ONE `crm_record` row per person (other
   parts read that table directly), so an undo needs the row as it was before the write. The
   schema has no ledger table for it (finding for the migrations part, in the handoff); the id
   carries it instead: `bsr1.` + base64url of { id, at, created, prev }.
   - `id`: the row, `at`: the recordedAt of the write. An undo acts only while the row still holds
     that recordedAt, so an id can undo its own write only, never a later one.
   - `created`: the write made the row; undo deletes it.
   - `prev`: { lastInterview, interviewNotes, recordedAt } before the write; undo puts them back.
   A forged id can only set what a write may set anyway, to a member who may write. */

const PREFIX = "bsr1.";

/** @param {{ id: string, at: string, created: boolean, prev: { lastInterview: string|null, interviewNotes: string|null, recordedAt: string|null } | null }} parts */
export const encodeRecordId = parts => PREFIX + Buffer.from(JSON.stringify(parts), "utf8").toString("base64url");

/** @param {unknown} v */
const nullableText = v => v === null || typeof v === "string";

/**
 * @param {unknown} recordId
 * @returns {{ id: string, at: string, created: boolean, prev: { lastInterview: string|null, interviewNotes: string|null, recordedAt: string|null } | null } | null}
 */
export function decodeRecordId(recordId) {
  if (typeof recordId !== "string" || !recordId.startsWith(PREFIX)) return null;
  let parts;
  try {
    parts = JSON.parse(Buffer.from(recordId.slice(PREFIX.length), "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !parts ||
    typeof parts.id !== "string" ||
    parts.id === "" ||
    typeof parts.at !== "string" ||
    Number.isNaN(Date.parse(parts.at))
  )
    return null;
  if (typeof parts.created !== "boolean") return null;
  if (parts.created) return { id: parts.id, at: parts.at, created: true, prev: null };
  const p = parts.prev;
  if (!p || !nullableText(p.lastInterview) || !nullableText(p.interviewNotes) || !nullableText(p.recordedAt))
    return null;
  return {
    id: parts.id,
    at: parts.at,
    created: false,
    prev: { lastInterview: p.lastInterview, interviewNotes: p.interviewNotes, recordedAt: p.recordedAt }
  };
}
