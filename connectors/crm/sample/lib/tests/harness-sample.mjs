/* The harness that runs tests/contract.test.mjs against the SAMPLE adapter.
   It makes a scratch database `zz_crm_<pid>_<hex>` on the local Postgres named by DATABASE_URL,
   applies the six creation scripts, loads seed state 'base' (4 bench consultants, 3 past
   candidates, all sample) and adds one invented Moonshine person and one invented need. `close`
   drops the database. Nothing is written to app_test or app_dev themselves.

   A harness exports `openHarness()` → { adapter, advance(ms), reset(), close(), expectSample, known }.
   The real adapter's harness supplies the same keys with the values of its CRM test account. */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../../../../server/app/db/index.mjs";
import { loadState } from "../../../../../server/app/seed/index.mjs";
import { createCrmSampleAdapter } from "../index.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATE = join(HERE, "../../../../../server/app/migrations/run.mjs");
const START = Date.parse("2026-12-03T10:00:00Z");

export const SCRATCH_PREFIX = "zz_crm_";

// Invented values only (docs/DIGEST.md "Every test value is invented").
const NEW_PERSON = { id: "person-contract-noor", first: "Noor", last: "Vandeplasse" };
const NEED = { id: "need-contract-1", unit: "Projects unit" };

async function admin(adminUrl, sql) {
  const c = new pg.Client({ connectionString: adminUrl });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

export async function openHarness() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: the sample harness needs the local Postgres");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("the sample harness runs on the local Postgres only");
  const name = `${SCRATCH_PREFIX}${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const url = u.toString();
  await admin(adminUrl, `create database "${name}"`);
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8"
  });
  if (m.status !== 0) {
    await admin(adminUrl, `drop database if exists "${name}" with (force)`);
    throw new Error(`migrations failed: ${m.stderr}`);
  }
  const db = createDatabase({ connectionString: url, applicationName: "app-crm-contract" });
  let clock = START;
  const adapter = createCrmSampleAdapter({ db, now: () => new Date(clock) });

  const reset = async () => {
    clock = START;
    await loadState("base", { db, now: new Date(START), env: { APP_TWIN: "1" } });
    await db.query(
      `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
       values ($1, $2, $3, null, null, null, '[]', '[]', '[]', null, $4, true)`,
      [NEW_PERSON.id, NEW_PERSON.first, NEW_PERSON.last, new Date(START).toISOString()]
    );
    await db.query(
      `insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample)
       values ($1, 'Invented need text for the CRM contract test.', null, $2, 'member-contract', null, 'open', null, $3, true)`,
      [NEED.id, NEED.unit, new Date(START).toISOString()]
    );
  };

  return {
    adapter,
    expectSample: true,
    advance: ms => {
      clock += ms;
    },
    reset,
    async close() {
      await db.close();
      await admin(adminUrl, `drop database if exists "${name}" with (force)`);
    },
    known: {
      benchByUnit: {
        "Projects unit": ["crm-b01", "crm-b02"],
        "Finance unit": ["crm-b03"],
        "Life Sciences": ["crm-b04"]
      },
      pastIds: ["crm-c01", "crm-c02", "crm-c03"],
      pastSearch: { text: "MATHEO hondtsche", ids: ["crm-c02"] },
      crmPersonId: "crm-c02",
      newPerson: { id: NEW_PERSON.id, name: `${NEW_PERSON.first} ${NEW_PERSON.last}` },
      needId: NEED.id,
      unknownId: "crm-zz-unknown"
    }
  };
}
