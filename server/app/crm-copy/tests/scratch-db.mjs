/* The scratch database of the tests: made on the local Postgres under the name app_crm_scratch_<process id>, dropped at the
   end. It is the ONLY database the tests use. The app's own database is never opened, read or changed: the maintenance database
   "postgres" is connected only to create and to drop the scratch one, by its exact name.

   The server: the one DATABASE_URL names (server/app/db/test-server.mjs). */

import pg from "pg";
import { createDatabase, faultOf } from "../../db/index.mjs";
import { TEST_HOST } from "../../db/test-server.mjs";

const HOST = TEST_HOST;

/** Console lines of a run, kept in memory. The statement lines of the database layer ("[sql] ...") are turned on, kept, and not printed. */
export function captureConsole() {
  process.env.MOONSHINE_SQL_LOG = "1";
  /** @type {string[]} */
  const lines = [];
  const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  /** @type {(kind: keyof typeof orig) => (...args: unknown[]) => void} */
  const grab =
    kind =>
    (...args) => {
      const line = args.map(a => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
      lines.push(line);
      if (!line.startsWith("[sql]")) orig[kind](...args);
    };
  console.log = grab("log");
  console.error = grab("error");
  console.warn = grab("warn");
  console.info = grab("info");
  return {
    lines,
    restore() {
      Object.assign(console, orig);
    }
  };
}

/** @typedef {Awaited<ReturnType<typeof makeScratch>>} Scratch */
export async function makeScratch() {
  const name = `app_crm_scratch_${process.pid}`;
  if (!/^app_crm_scratch_[0-9]+$/.test(name)) throw new Error("bad scratch name");
  /** @type {import("../../db/database.mjs").PgClient} */
  const admin = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  const db = createDatabase({ connectionString: `postgres://${HOST}/${name}`, applicationName: "crm-copy-test" });
  return {
    name,
    db,
    async drop() {
      await db.close();
      /** @type {import("../../db/database.mjs").PgClient} */
      const a = new pg.Client({ connectionString: `postgres://${HOST}/postgres` });
      await a.connect();
      try {
        await a.query(`drop database if exists ${name} with (force)`);
      } finally {
        await a.end();
      }
    },
    /** Empty every table of the copy (the tables stay). */
    async empty() {
      const { rows } = await db.query("select to_regclass('crm_sync_error') as t");
      if (rows[0].t === null) return; /* the tables are not made yet */
      await db.query(
        "truncate crm_sync_error, crm_sync_run, crm_action, crm_positioning, crm_person, crm_opportunity, crm_contact, crm_company"
      );
    }
  };
}

/** The module `rel` of the engine (relative to server/app/crm-copy/), or a stand-in that fails each use with the missing file's name. @param {string} rel */
export async function loadEngine(rel) {
  try {
    return await import(new URL(`../${rel}`, import.meta.url).href);
  } catch (e) {
    if (faultOf(e).code === "ERR_MODULE_NOT_FOUND" && String(faultOf(e).message).includes(rel)) {
      const boom = () => {
        throw new Error(`crm-copy/${rel} is missing (the code does not exist yet)`);
      };
      const standIn = new Proxy(function () {}, { get: boom, apply: boom, construct: boom });
      return new Proxy({}, { get: (_t, k) => (k === "then" || typeof k === "symbol" ? undefined : standIn) });
    }
    throw e;
  }
}
