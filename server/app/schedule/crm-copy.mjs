/* The crm-copy job: the CRM copy's own tick (crm-copy/run.mjs tick({ nightly: true })): it resumes a run whose
   heartbeat stopped and starts the nightly run when none started in the last 20 hours. In sample mode, or with
   no CRM call wired in this server, it copies nothing and says so. */

import { crmMode, wiredCrmExecute } from "../../../src/contracts/crm-connector.mjs";
import { createSyncEngine } from "../crm-copy/run.mjs";

export const SAMPLE_NOTE = "the CRM is in sample mode: nothing is copied";
export const NOT_WIRED_NOTE = "the CRM is not connected on this server: nothing is copied";
const engines = new WeakMap(); /* database -> { execute, engine } */

/** @param {{ db: import("../db/database.mjs").Database, crm?: { mode?: string, execute?: import("../crm-copy/call.mjs").Execute | null } }} given */
export async function runCrmCopy({ db, crm = {} }) {
  const mode = crm.mode ?? crmMode();
  if (mode !== "real") return { ok: true, note: SAMPLE_NOTE };
  const execute = crm.execute ?? wiredCrmExecute();
  if (typeof execute !== "function") return { ok: true, note: NOT_WIRED_NOTE };
  let held = engines.get(db);
  if (!held || held.execute !== execute) {
    held = { execute, engine: createSyncEngine({ db, execute }) };
    engines.set(db, held);
  }
  const out = await held.engine.tick({ nightly: true });
  return {
    ok: true,
    note: out.resumed ? `run ${out.resumed} resumed` : out.started ? `nightly run ${out.started} started` : "no run due"
  };
}
