/* Which CRM adapter the server uses: ONE setting, read where an adapter is made.
     CRM_MODE        "sample" (default) | "real". Any other value: sample, with one error line.
     CRM_WRITES "1" lets the real adapter write (createAction / deleteAction); anything else: reads only.
     CRM_UNITS  JSON { "<unit>": { "perimeterPoles": <id> } } (optional; see README.md).
   The real adapter's `execute` is wired once by the server with wireCrmExecute(fn) (fn(action, input)
   resolves to the CRM tool's result). Not wired: the server boots and the real adapter answers
   `unavailable` without a call. */

import type { Database } from "../../../../server/app/db/database.ts";
import { createCrmSampleAdapter } from "../../sample/lib/index.ts";
import { decodeRecordId as decodeSampleRecordId } from "../../sample/lib/record-id.ts";
import { createCrmAdapter } from "./index.ts";
import { decodeRealRecordId } from "./record-id.ts";

export const CRM_MODE_VAR = "CRM_MODE";
const warned = new Set();
let wiredExecute: import("./call.ts").Execute = null;

/** The server sets the CRM tool call once at boot (or never: then the real adapter is unavailable). */
export function wireCrmExecute(fn: import("./call.ts").Execute) {
  wiredExecute = typeof fn === "function" ? fn : null;
}

/** The CRM tool call the server wired, or null. */
export const wiredCrmExecute = () => wiredExecute;

/** "sample" | "real". */
export function crmMode(env: { [name: string]: string | undefined } = process.env) {
  const raw = String(env[CRM_MODE_VAR] ?? "")
    .trim()
    .toLowerCase();
  if (raw === "") return "sample";
  if (raw === "sample" || raw === "real") return raw;
  if (!warned.has(raw)) {
    warned.add(raw);
    console.error(
      `[crm] ${CRM_MODE_VAR} must be "sample" or "real"; it is something else, so the sample adapter is used`
    );
  }
  return "sample";
}

function unitsFrom(env: { [name: string]: string | undefined }) {
  const raw = env.CRM_UNITS;
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    console.error("[crm] CRM_UNITS is not JSON; no unit perimeter is used");
    return {};
  }
}

/** The CRM port for one request or job. */
export function createCrmPort({
  db,
  env = process.env,
  now,
  execute
}: {
  db?: Pick<Database, "query" | "transaction">;
  env?: Record<string, string | undefined>;
  now?: () => Date;
  execute?: import("./call.ts").Execute;
} = {}) {
  if (crmMode(env) === "real") {
    return createCrmAdapter({
      execute: execute === undefined ? wiredExecute : execute,
      now: now ?? (() => new Date()),
      writes: env.CRM_WRITES === "1",
      units: unitsFrom(env),
      findNeed: db
        ? async needId => (await db.query("select id from need where id = $1", [needId])).rows[0] ?? null
        : undefined
    });
  }
  return createCrmSampleAdapter({ db, now });
}

/** { id: the person key, at: recordedAt } of a sample or a real record id, or null. */
export function decodeCrmRecordId(recordId: string) {
  const real = decodeRealRecordId(recordId);
  if (real) return { id: real.id, at: real.at };
  const sample = decodeSampleRecordId(recordId);
  return sample ? { id: sample.id, at: sample.at } : null;
}
