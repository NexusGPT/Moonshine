/* The crm-copy job: the CRM copy's own tick({ nightly: true }), of whichever engine copies the CRM in use (crm-copy/engine.ts):
   it resumes a run whose heartbeat stopped, and starts the nightly run when none started in the last 20 hours. With the sample
   CRM, or one that waits for its key, it copies nothing and says so. */

import { SAMPLE_CONNECTOR } from "../crm-copy/contract-copy.ts";
import { copySource, engineFor } from "../crm-copy/engine.ts";

export async function runCrmCopy({ db }: { db: import("../db/database.ts").Database }) {
  const s = await copySource();
  if (s.stop) return { ok: true, note: `${s.stop.reason}: nothing is copied` };
  if (s.crm?.name === SAMPLE_CONNECTOR) return { ok: true, note: "the CRM is in sample mode: nothing is copied" };
  if (await s.crm?.refused?.()) return { ok: true, note: "the CRM waits for its key: nothing is copied" };
  const out = await engineFor(db, s).tick({ nightly: true });
  return {
    ok: true,
    note: out.resumed ? `run ${out.resumed} resumed` : out.started ? `nightly run ${out.started} started` : "no run due"
  };
}
