/* The crm-copy job: the tick of the same engine the "Copy now" button uses (crm-copy/engine.ts). It goes on with a run a restart
   left behind, and with a paused one whose time came. The built-in copy also starts its nightly run here, when none started in the
   last 20 hours; the copy of a connector is only gone on with. A sample CRM, or one without its key, is left alone. */

import type { Execute } from "../crm-copy/call.ts";
import { engineFor, source } from "../crm-copy/engine.ts";
import type { Database } from "../db/database.ts";

export const SAMPLE_NOTE = "the CRM is in sample mode: nothing is copied";
export const NOT_WIRED_NOTE = "the CRM is not connected on this server: nothing is copied";

export async function runCrmCopy({
  db,
  crm = {},
  now
}: {
  db: Database;
  crm?: { mode?: string; execute?: Execute | null };
  now: Date;
}) {
  if ((crm.mode ?? "real") !== "real") return { ok: true, note: SAMPLE_NOTE };
  const s = crm.execute ? { execute: crm.execute, crm: undefined, stop: undefined } : await source();
  if (s.stop) return { ok: true, note: NOT_WIRED_NOTE };
  if (s.crm) {
    if ((await s.crm.connector())?.sample === true) return { ok: true, note: SAMPLE_NOTE };
    if (await s.crm.refused?.()) return { ok: true, note: NOT_WIRED_NOTE };
  }
  const out = await engineFor(db, s).tick({ nightly: true, at: now.getTime() });
  return {
    ok: true,
    note: out.resumed ? `run ${out.resumed} resumed` : out.started ? `nightly run ${out.started} started` : "no run due"
  };
}
