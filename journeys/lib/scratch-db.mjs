/* A scratch database for one run: made empty, filled by the app's own migration runner, dropped at
   the end. The administrator connection (JOURNEYS_ADMIN_URL, else DATABASE_URL) is only used to
   issue CREATE DATABASE and DROP DATABASE; it must name a database on this machine.
   The prefix of the made name is JOURNEYS_DB_PREFIX (default "ms_journeys_"). No connection string
   is ever printed. */

import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { REPO } from "./repo-copy.mjs";

const require = createRequire(path.join(REPO, "package.json"));
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

export function pgModule() {
  return require("pg");
}

export function assertLocal(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("scratch-db: the connection string is not a valid URL (value not printed)");
  }
  if (!LOCAL_HOSTS.has(url.hostname)) throw new Error(`scratch-db: the host ${url.hostname} is not this machine`);
  return url;
}

/* Without a tag: <prefix><time>_<pid of this process> (the run's database). With a tag (a database a test makes,
   runner part L2): <prefix><time>_<pid of the runner, JOURNEYS_RUNNER_PID>_<tag>, so the runner can find and
   drop what a test left. */
export function scratchName(prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_", tag = "") {
  if (!/^[a-z][a-z0-9_]*$/.test(prefix)) throw new Error("scratch-db: the prefix must be lower-case letters, digits and underscores");
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(2, 14);
  const t = String(tag).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
  if (!t) return `${prefix}${stamp}_${process.pid}`.slice(0, 60);
  return `${prefix}${stamp}_${process.env.JOURNEYS_RUNNER_PID || process.pid}_${t}`.slice(0, 63);
}

function urlFor(adminUrl, name) {
  const u = assertLocal(adminUrl);
  u.pathname = `/${name}`;
  return u.toString();
}

/**
 * Makes the database and applies the migrations of `repoRoot` (the copy the app runs from).
 * @returns {Promise<{ name: string, url: string, drop: () => Promise<void>, applied: string[] }>}
 */
export async function createScratchDb({ repoRoot, adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL, prefix, tag = "" } = {}) {
  if (!adminUrl) throw new Error("scratch-db: set JOURNEYS_ADMIN_URL or DATABASE_URL (a database on this machine)");
  assertLocal(adminUrl);
  const name = scratchName(prefix, tag);
  const { Client } = pgModule();
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  const url = urlFor(adminUrl, name);
  let dropped = false;
  const drop = async () => {
    if (dropped) return;
    dropped = true;
    const c = new Client({ connectionString: adminUrl });
    await c.connect();
    try {
      await c.query(`drop database if exists ${name} with (force)`);
    } finally {
      await c.end();
    }
  };
  try {
    const runner = await import(pathToFileURL(path.join(repoRoot, "server/app/migrations/runner.mjs")).href);
    const applied = await runner.up({ connectionString: url, allowRemote: false });
    return { name, url, drop, applied };
  } catch (e) {
    await drop();
    throw e;
  }
}

/** Drops one scratch database by name; the name must start with the prefix. */
export async function dropScratch(name, { adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL, prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_" } = {}) {
  assertLocal(adminUrl);
  if (!name.startsWith(prefix) || !/^[a-z0-9_]+$/.test(name)) throw new Error(`scratch-db: ${name} is not a scratch database of the prefix ${prefix}`);
  const { Client } = pgModule();
  const c = new Client({ connectionString: adminUrl });
  await c.connect();
  try {
    await c.query(`drop database if exists ${name} with (force)`);
  } finally {
    await c.end();
  }
}

/** The names of the databases on the server that start with `prefix` (to show none is left). */
export async function listScratch({ adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL, prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_" } = {}) {
  assertLocal(adminUrl);
  const { Client } = pgModule();
  const c = new Client({ connectionString: adminUrl });
  await c.connect();
  try {
    const r = await c.query("select datname from pg_database where datname like $1 order by 1", [`${prefix.replace(/_/g, "\\_")}%`]);
    return r.rows.map((x) => x.datname);
  } finally {
    await c.end();
  }
}
