/* Test harness of the found store. Each test file makes its OWN scratch database, app_found_scratch_<process id>_<n>, on the local
   Postgres and drops it at the end, the way the CRM copy's tests do (server/app/crm-copy/tests/scratch-db.mjs): the maintenance
   database "postgres" is connected only to create and to drop it by its exact name. No other database is opened, read or changed, so
   migrations.test.mjs and seed.test.mjs never see these tables. The schema comes from the REAL statements: the app's start statement for
   app_state and the CRM copy (crm-copy/schema.mjs STATE_SQL, CRM_COPY_SQL) and this module's ensureFoundSchema.
   The server: the one DATABASE_URL names (server/app/db/test-server.mjs). Invented people only. */

/** @import { Database } from "../db/database.mjs" */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import pg from "pg";
import { STATE_SQL, CRM_COPY_SQL } from "../crm-copy/schema.mjs";
import { ensureFoundSchema } from "./schema.mjs";
import { TEST_HOST } from "../db/test-server.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const BACKFILL = join(HERE, "backfill.mjs");
export const HOST = TEST_HOST;
let made = 0;

export function runNode(
  /** @type {string} */ file,
  /** @type {string[]} */ args,
  /** @type {string} */ url,
  /** @type {{ [name: string]: string }} */ extraEnv = {}
) {
  /** @type {{ [name: string]: string | undefined }} */
  const env = { ...process.env, DATABASE_URL: url, ...extraEnv };
  if (!("APP_BACKFILL_ALLOW_REMOTE" in extraEnv)) delete env.APP_BACKFILL_ALLOW_REMOTE;
  const r = spawnSync(process.execPath, [file, ...args], { env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.trim().split("\n") };
}

/** A scratch database: { url, db (a pg.Client), name, drop() }. opts.app: app_state and the CRM copy (default true);
    opts.found: the found store's tables by ensureFoundSchema (default true). */
export async function scratch(/** @type {string} */ _tag, /** @type {{ app?: boolean, found?: boolean }} */ opts = {}) {
  made += 1;
  const name = `app_found_scratch_${process.pid}_${made}`;
  if (!/^app_found_scratch_[0-9]+_[0-9]+$/.test(name)) throw new Error("bad scratch name");
  const admin = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  const url = `postgres://${HOST}/${name}`;
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  if (opts.app !== false) {
    await db.query(STATE_SQL);
    await db.query(CRM_COPY_SQL);
  }
  if (opts.found !== false) await ensureFoundSchema(db);
  return {
    url,
    db,
    name,
    async drop() {
      await db.end();
      const a = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
      await a.connect();
      try {
        await a.query(`drop database if exists ${name} with (force)`);
      } finally {
        await a.end();
      }
    }
  };
}

/** Every row of the two tables, as text, in order (to compare a state before and after). */
export async function storeSnapshot(/** @type {Database} */ db) {
  const a = await db.query(
    `select to_jsonb(f) - 'search_text' as r, search_text::text as t from found_person f order by key`
  );
  const b = await db.query("select to_jsonb(s) as r from found_person_source s order by person_key, run_id");
  return JSON.stringify([a.rows, b.rows]);
}

/** A db wrapper that counts the statements sent. */
export function counting(/** @type {Database} */ db) {
  const w = {
    n: 0,
    query: (/** @type {Parameters<Database["query"]>} */ ...a) => {
      w.n += 1;
      return db.query(...a);
    }
  };
  return w;
}

/* ---- invented vendor records (no real person) ---- */
export const PIC = "https://media.licdn.example/dms/image/zz-invented-picture.jpg";
/** A People Data Labs record holding a gender, a birth date, a birth year and a picture address. */
export const pdlRecord = (/** @type {number} */ n, o = {}) => ({
  id: `pdlid-${n}`,
  full_name: `zorvan quillet${n}`,
  first_name: "zorvan",
  last_name: `quillet${n}`,
  job_title: "data platform engineer",
  job_company_name: "invented works",
  linkedin_url: `linkedin.com/in/zorvan-quillet-${n}`,
  skills: ["kafka", "dbt"],
  summary: "Builds invented pipelines.",
  experience: [
    {
      title: { name: "data engineer" },
      company: { name: "invented works" },
      start_date: "2019-01",
      end_date: null,
      summary: "Invented work."
    }
  ],
  sex: "female",
  birth_year: 1987,
  birth_date: "1987-03-14",
  profile_pic_url: PIC,
  work_email: `zq${n}@invented.example`,
  location_name: "ghent, flanders, belgium",
  ...o
});
/** A renidly search row (lite). */
export const renidlyRow = (/** @type {number} */ n, o = {}) => ({
  id: `rn-${n}`,
  handle: `Vellis-Ardon-${n}`,
  first_name: "Vellis",
  last_name: `Ardon${n}`,
  headline: "Invented cloud architect",
  summary: "Designs invented clouds.",
  geo: { full: "Leuven, Belgium", city: "Leuven", country: "Belgium", countryCode: "be" },
  profile_pictures: { small: PIC },
  languages: [{ name: "Dutch", proficiency: "native" }],
  ...o
});
/** A renidly full record. */
export const renidlyFull = (/** @type {number} */ n, o = {}) => ({
  ...renidlyRow(n),
  full_positions: [
    {
      title: "Cloud architect",
      organization_name: "Invented Cloud",
      organization_logo: PIC,
      is_current: true,
      start: { year: 2020, month: 2 },
      description: "Invented migrations."
    }
  ],
  education: [{ school_name: "Invented School", degree: "MSc" }],
  skills: [{ name: "terraform" }],
  ...o
});
