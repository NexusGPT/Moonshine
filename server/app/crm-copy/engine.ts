/* Which engine copies the CRM: the one place that decides it, one engine per database.

   With CRM_MODE "real" and a CRM call wired in this server, the built-in copy (run.ts); else the copy through the contract of the CRM
   connector the settings name (contract-copy.ts); with neither, no copy, and source() answers why. Nothing is read and no table is
   made by choosing. */

import { crmMode, wiredCrmExecute } from "../../../src/contracts/crm-connector.ts";
import type { CopyState } from "../../../src/contracts/setup.ts";
import type { CrmConnector } from "../../connectors/contracts/crm.ts";
import type { ConnectorError } from "../../connectors/errors.ts";
import { currentConnectors } from "../../connectors/registry.ts";
import { loadSettings } from "../../settings/load.ts";
import { createContractCopy, type WholeRun } from "./contract-copy.ts";
import { readChoices } from "../usecases/connections/connector-choice.ts";
import { groupIn, readDoc } from "../usecases/connections/connector-keys.ts";
import { now as serverNow } from "../test-hooks/hooks.ts";
import { BUILT_IN, copyStateOf, sinceTest } from "./copy-state.ts";
import { isLate } from "./due.ts";
import { holdOf } from "./hold.ts";
import { linesOfCrm } from "./read/status.ts";
import { createSyncEngine } from "./run.ts";
import { consoleLog, makeLog } from "./log.ts";
import { type Database, ensureCrmCopy, type Queryable } from "./schema.ts";
import { leaveFormer, SAMPLE_CONNECTOR } from "./sources.ts";
import { clearSampleIn } from "../usecases/setup/clear-sample.ts";
import { lastWhole } from "./whole-copy.ts";
import { copiesDaily } from "../schedule/daily.ts";

/** The CRM connector the copy reads, with its name. */
export type CrmSource = {
  name: string;
  /** the connector now; null once another CRM took its place */
  connector: () => Promise<CrmConnector | null>;
  /** why the connector may not answer now, or null (server/connectors/gate.ts) */
  refused?: () => Promise<ConnectorError | null>;
};
export const REASONS = Object.freeze({
  noCrm: "no CRM is connected"
});
const engines = new WeakMap(); /* database -> { execute, engine } */
/** The engine's clock, as a test gives it. */
export type Clock = { now: () => number; sleep: (ms: number) => Promise<unknown> };
/** The clock of the import engines: null in the server (the real clock); a test gives a virtualClock so the pace waits no real time. */
let syncClock: Clock | null = null;
export const setSyncClockForTests = (clock: Clock | null) => {
  syncClock = clock;
};

/** The CRM connector the settings name, as the registry loaded it (a key typed on Connections reaches it there): { name, connector, refused }. */
const fromSettings = async () => {
  const now = async () => (await currentConnectors(loadSettings())).crm;
  const { name } = await now();
  return {
    name,
    /* never the connector of another CRM under this name: one may be picked between two calls */
    connector: async () => {
      const crm = await now();
      return crm.name === name ? crm.connector : null;
    },
    refused: async () => (await (await now()).refused?.()) ?? null
  };
};
let settingsCrm: () => Promise<CrmSource | null> = fromSettings;
/** Tests: the CRM connector of the copy (a function answering { name, connector } or null); no argument puts back the settings'. */
export const wireCrmSyncConnector = (fn: (() => Promise<CrmSource | null>) | null | undefined) => {
  settingsCrm = typeof fn === "function" ? fn : fromSettings;
};

/** The engine to use: the older built-in wiring when CRM_MODE is "real" and a CRM call is wired ({ mode: "real", execute }); else the
    CRM connector the settings name, read through the contract ({ mode: "connector", crm }); else { stop: the not-available answer }. */
export async function source() {
  const mode = crmMode();
  const execute = mode === "real" ? wiredCrmExecute() : null;
  if (execute) return { mode, execute };
  let crm = null;
  try {
    crm = await settingsCrm();
  } catch {
    console.log(`[crm-copy] run: not-wired`);
  }
  if (crm?.name) return { mode: "connector", crm };
  return { stop: { available: false, reason: REASONS.noCrm } };
}

/** What follows a whole copy of a CRM, whatever it holds: the sample leaves when an administrator started the copy (kind "first",
    routes/v3/crm-sync.ts) after reading that it would. No other copy deletes anything of it. Then the former CRM's lines leave, each
    kind only when this CRM lists some of it: an empty list of people, of clients or of requests is a permission or a filter more often
    than an agency that has none. */
export const wholeCopyOf = (name: string) => async (tx: Queryable, run: WholeRun) => {
  const said = makeLog(consoleLog);
  if (run.kind === "first" && name !== SAMPLE_CONNECTOR) {
    /* a document that cannot be read keeps the sample, never the copy of the CRM */
    await tx.query("savepoint sample");
    try {
      said("run", "sample-cleared", { documents: await clearSampleIn(tx, run.by) });
      await tx.query("release savepoint sample");
    } catch {
      await tx.query("rollback to savepoint sample");
      said("run", "sample-kept");
    }
  }
  const lines = await leaveFormer(tx, name, run.wrote);
  if (lines) said("run", "former-left", { lines });
};

/** The engine of this server's database (one a process; made again only if the wired CRM call or the connector's name changed). */
export function engineFor(
  db: Database,
  s:
    | { execute: NonNullable<Parameters<typeof createSyncEngine>[0]["execute"]>; crm?: undefined }
    | { execute?: undefined; crm: CrmSource }
) {
  const held = engines.get(db),
    with_ = s.execute ?? `connector:${s.crm.name}`;
  if (held?.with === with_) return held.engine;
  const engine = s.execute
    ? createSyncEngine({
        db,
        execute: s.execute,
        env: process.env,
        ...(syncClock ? { now: syncClock.now, sleep: syncClock.sleep } : {})
      })
    : createContractCopy({
        db,
        name: s.crm.name,
        connector: s.crm.connector,
        now: () => serverNow().getTime(),
        onWhole: wholeCopyOf(s.crm.name),
        group: async () => groupIn(await readDoc(db), "crm", s.crm.name),
        keyTypedAt: async () => (await readDoc(db))[`crm/${s.crm.name}`]?.at ?? null,
        connectedAt: async () => {
          const pick = (await readChoices(db)).crm;
          const typed = (await readDoc(db))[`crm/${s.crm.name}`]?.at;
          return (
            [typed, pick?.name === s.crm.name ? pick.at : undefined]
              .flatMap(at => at ?? [])
              .sort()
              .at(-1) ?? null
          );
        },
        passedAt: () => passedAt(db, s),
        zone: loadSettings().sending_hours.time_zone,
        ...syncClock
      });
  engines.set(db, { with: with_, engine });
  return engine;
}

type Wired = Parameters<typeof engineFor>[1];
/** When the key of this CRM last passed a test; null when its last test failed, or there was none. */
async function passedAt(db: Database, s: Wired) {
  const name = s.crm?.name ?? (await settingsCrm())?.name;
  const test = (await readDoc(db))[`crm/${name}`]?.test;
  return test?.state === "connected" ? (test.at ?? null) : null;
}
/** What the engine says of its runs, and how the copy stands. */
export async function statusOf(db: Database, s: Wired) {
  /* housekeeping on a GET: create-if-not-exists of the copy's tables; no row, no sync, no call */
  await ensureCrmCopy(db);
  const { run, last, counts } = await engineFor(db, s).status();
  const name = s.crm?.name ?? BUILT_IN;
  let copy = copyStateOf({ run, last }, name, new Date());
  if (copy.state === "refused") copy = sinceTest(copy, await passedAt(db, s));
  const whole = await lastWhole(db, name);
  if (whole) copy = { ...copy, whole };
  if (copy.state === "whole") {
    const daily = copiesDaily(serverNow()) && name !== SAMPLE_CONNECTOR && !(await s.crm?.refused?.());
    copy = { ...copy, lines: await linesOfCrm(db, name), ...(daily ? { daily } : {}) };
  }
  if (isLate(whole, copy.state === "copying", serverNow())) copy = { ...copy, late: true };
  return { copy: s.crm ? { ...copy, ...(await holdOf(db, s.crm.name)) } : copy, run, last, counts };
}
/** How the copy of the CRM in use stands now, for a route that answers it among other things; null when no CRM can be copied. */
export async function copyNow(db: Database): Promise<CopyState | null> {
  const s = await source();
  return s.stop ? null : (await statusOf(db, s)).copy;
}
