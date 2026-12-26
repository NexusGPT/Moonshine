/* The engine that copies the CRM in use, one a database: the routes (routes/v3/crm-sync.ts) and the timer's job
   (schedule/crm-copy.ts) take it here, so both work on the same run. */

import { crmMode, wiredCrmExecute } from "../../../src/contracts/crm-connector.ts";
import type { CrmConnector } from "../../connectors/contracts/crm.ts";
import type { ConnectorError } from "../../connectors/errors.ts";
import { currentConnectors } from "../../connectors/registry.ts";
import { loadSettings } from "../../settings/load.ts";
import type { Database } from "../db/database.ts";
import { idOf, readDoc } from "../usecases/connections/connector-keys.ts";
import { createContractCopy } from "./contract-copy.ts";
import { ensureState } from "./schema.ts";
import { createSyncEngine } from "./run.ts";

/** The CRM connector the copy reads, with its name. */
export type CrmSource = {
  name: string;
  connector: () => Promise<CrmConnector>;
  /** why the connector may not answer now, or null (server/connectors/gate.ts) */
  refused?: () => Promise<ConnectorError | null>;
};
/** The engine's clock, as a test gives it. */
export type Clock = { now: () => number; sleep: (ms: number) => Promise<unknown> };

export const REASONS = Object.freeze({
  noCrm: "no CRM is connected"
});
const engines = new WeakMap(); /* database -> { execute, engine } */
/** The clock of the import engines: null in the server (the real clock); a test gives a virtualClock so the pace waits no real time. */
let syncClock: Clock | null = null;
export const setSyncClockForTests = (clock: Clock | null) => {
  syncClock = clock;
};

/** The CRM connector the settings name, as the registry loaded it (a key typed on Connections reaches it there): { name, connector, refused }. */
const fromSettings = async () => {
  const crm = (await currentConnectors(loadSettings())).crm;
  return {
    name: crm.name,
    connector: async () => crm.connector,
    refused: async () => (await crm.refused?.()) ?? null
  };
};
let settingsCrm: () => Promise<CrmSource | null> = fromSettings;
/** The CRM connector in use, with its name, or null. */
export const crmInUse = () => settingsCrm();
/** Tests: the CRM connector of the copy (a function answering { name, connector } or null); no argument puts back the settings'. */
export const wireCrmSyncConnector = (fn: (() => Promise<CrmSource | null>) | null | undefined) => {
  settingsCrm = typeof fn === "function" ? fn : fromSettings;
};

/** The engine to use: the older built-in wiring when CRM_MODE is "real" and a CRM call is wired ({ mode: "real", execute }); else the
    CRM connector the settings name, read through the contract ({ mode: "connector", crm }); else { stop: the not-available answer }. */
export async function copySource() {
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
        /* asked at each page: a key typed since reaches it, and another CRM picked since is never read under this name */
        connector: async () => {
          const now = await settingsCrm();
          return now?.name === s.crm.name ? now.connector() : null;
        },
        keyedAt: async () => {
          await ensureState(db);
          return (await readDoc(db))[idOf("crm", s.crm.name)]?.at;
        },
        ...(syncClock ? { sleep: syncClock.sleep } : {})
      });
  engines.set(db, { with: with_, engine });
  return engine;
}

export type Wired = Parameters<typeof engineFor>[1];
