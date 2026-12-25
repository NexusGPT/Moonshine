/* The crm-copy job: the tick of the same engine the "Copy now" button uses (crm-copy/engine.ts). It starts the copy of the night, and
   goes on with a run a restart left behind and with a paused one whose time came. The copy of a connector is due from 05:00 of the
   agency's time (contract-copy.ts nightDue); the built-in one when none started in the last 20 hours. A sample CRM, or one without its
   key, is left alone.

   After it, whatever became of the copy and with no CRM at all, one batch of those the CRM stopped listing 30 days ago is erased
   (crm-copy/erase.ts). */

import type { Execute } from "../crm-copy/call.ts";
import { engineFor, source } from "../crm-copy/engine.ts";
import { eraseGone } from "../crm-copy/erase.ts";
import type { Database } from "../db/database.ts";

const LOG = "[app:schedule] crm-copy:";
export const SAMPLE_NOTE = "the CRM is in sample mode: nothing is copied";
export const NOT_WIRED_NOTE = "the CRM is not connected on this server: nothing is copied";

type Job = { db: Database; crm?: { mode?: string; execute?: Execute | null }; now: Date };
export async function runCrmCopy(job: Job) {
  try {
    return await copy(job);
  } finally {
    await erase(job);
  }
}

/** Never throws: what it could not erase now, the next tick takes. */
async function erase({ db, now }: Job) {
  try {
    const { people, clients } = await eraseGone(db, now);
    if (people || clients) console.log(`${LOG} erased people=${people} clients=${clients}`);
  } catch (e) {
    console.error(`${LOG} nobody was erased: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`);
  }
}

async function copy({ db, crm = {}, now }: Job) {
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
