/* A scratch database for one run: made empty, filled by the app's own migration runner, dropped at
   the end. The administrator connection (JOURNEYS_ADMIN_URL, else DATABASE_URL) is only used to
   issue CREATE DATABASE and DROP DATABASE; it must name a database on this machine.
   The prefix of the made name is JOURNEYS_DB_PREFIX (default "ms_journeys_"). No connection string
   is ever printed.
   Each database made here carries a mark, a comment on the database: "scratch-mark" and the maker's process id,
   host name and start time. A runner that is stopped (SIGINT, SIGTERM, an uncaught error once stopOnCrash() is
   called) drops the databases it made before it exits (atStop). reapOrphans drops the databases of one prefix
   whose mark names a process that no longer runs on this host; an unmarked database, another prefix or a
   running maker is kept. */

import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { REPO } from "./repo-copy.ts";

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
  if (!/^[a-z][a-z0-9_]*$/.test(prefix))
    throw new Error("scratch-db: the prefix must be lower-case letters, digits and underscores");
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(2, 14);
  const t = String(tag)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
  if (!t) return `${prefix}${stamp}_${process.pid}`.slice(0, 60);
  return `${prefix}${stamp}_${process.env.JOURNEYS_RUNNER_PID || process.pid}_${t}`.slice(0, 63);
}

const MARK_WORD = "scratch-mark";
const STARTED = new Date(Date.now() - process.uptime() * 1000).toISOString();

/** The mark of a database this process makes: its process id, the host name and the start time of this process. */
export function scratchMark() {
  return `${MARK_WORD} ${JSON.stringify({ pid: process.pid, host: os.hostname(), started: STARTED })}`;
}

/** The maker a comment names ({ pid, host, started }), or null when the comment is not a mark. */
export function readMark(comment) {
  if (typeof comment !== "string" || !comment.startsWith(`${MARK_WORD} `)) return null;
  try {
    const m = JSON.parse(comment.slice(MARK_WORD.length + 1));
    return Number.isInteger(m?.pid) && m.pid > 0 && typeof m.host === "string" ? m : null;
  } catch {
    return null;
  }
}

function processRuns(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

const SAFE_NAME = /^[a-z_][a-z0-9_]*$/;
const quote = text => `'${text.replace(/'/g, "''")}'`;

async function withAdmin(adminUrl, fn) {
  assertLocal(adminUrl);
  const { Client } = pgModule();
  const c = new Client({ connectionString: adminUrl });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

/* What runs when the process is stopped: the drops of the databases it made and what a runner adds (its app). */
const stops = new Set<() => Promise<void>>();
let signalsSet = false;
let stopping: Promise<void> | null = null;

function stopAll() {
  if (!stopping) {
    stopping = (async () => {
      for (const fn of [...stops].reverse()) {
        try {
          await fn();
        } catch (e) {
          console.error(`scratch-db: at stop: ${e.message}`);
        }
      }
    })();
  }
  return stopping;
}

function exitAfterStop(code) {
  const guard = setTimeout(() => process.exit(code), 15000);
  guard.unref();
  stopAll().then(() => process.exit(code));
}

/** Runs `fn` when the process gets SIGINT or SIGTERM (and on an uncaught error after stopOnCrash()); the last added runs
    first. Answers the function that takes it back. */
export function atStop(fn) {
  stops.add(fn);
  if (!signalsSet) {
    signalsSet = true;
    process.on("SIGINT", () => exitAfterStop(130));
    process.on("SIGTERM", () => exitAfterStop(143));
  }
  return () => stops.delete(fn);
}

let crashSet = false;
/** A runner's uncaught error also runs the stops before the process exits (exit 1). */
export function stopOnCrash() {
  if (crashSet) return;
  crashSet = true;
  const crash = e => {
    console.error(`scratch-db: uncaught: ${e?.stack || e}`);
    exitAfterStop(1);
  };
  process.on("uncaughtException", crash);
  process.on("unhandledRejection", crash);
}

/** Makes an empty database `name`, marks it and drops it when the process is stopped. Answers its drop (one drop, however
    often it is called). */
async function makeMarked(adminUrl, name) {
  if (!SAFE_NAME.test(name))
    throw new Error(`scratch-db: ${name} is not a database name of letters, digits and underscores`);
  await withAdmin(adminUrl, async c => {
    await c.query(`create database ${name}`);
    await c.query(`comment on database ${name} is ${quote(scratchMark())}`);
  });
  let dropping: Promise<void> | null = null;
  let untie = () => {};
  const drop = () => {
    if (!dropping) {
      dropping = withAdmin(adminUrl, c => c.query(`drop database if exists ${name} with (force)`)).then(() => {
        untie();
      });
    }
    return dropping;
  };
  untie = atStop(drop);
  return drop;
}

/**
 * Drops the databases of `prefix` whose mark names a process that no longer runs on this host. Keeps an unmarked
 * database, one marked on another host and one whose maker runs.
 * @returns the names dropped
 */
export async function reapOrphans({
  adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL,
  prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_"
} = {}): Promise<string[]> {
  if (!SAFE_NAME.test(prefix))
    throw new Error("scratch-db: the prefix must be lower-case letters, digits and underscores");
  const host = os.hostname();
  return withAdmin(adminUrl, async c => {
    const r = await c.query(
      "select datname, shobj_description(oid, 'pg_database') as mark from pg_database where datname like $1 order by 1",
      [`${prefix.replace(/_/g, "\\_")}%`]
    );
    const dropped: string[] = [];
    for (const { datname, mark } of r.rows) {
      const m = readMark(mark);
      if (!m || m.host !== host || m.pid === process.pid || processRuns(m.pid)) continue;
      if (!datname.startsWith(prefix) || !SAFE_NAME.test(datname)) continue;
      await c.query(`drop database if exists ${datname} with (force)`);
      dropped.push(datname);
    }
    return dropped;
  });
}

/**
 * A scratch database for a test file: <prefix><pid>_<hex>, empty, marked, dropped when the process is stopped.
 * SCRATCH_DB_PREFIX, when set, takes the place of `prefix`. The databases of the prefix left by a stopped process are
 * dropped first (reapOrphans).
 */
export async function testScratchDb({
  adminUrl = process.env.DATABASE_URL,
  prefix
}: {
  adminUrl?: string;
  prefix?: string;
} = {}): Promise<{ name: string; url: string; drop: () => Promise<void> }> {
  if (!adminUrl) throw new Error("scratch-db: set DATABASE_URL (a database on this machine)");
  const p = process.env.SCRATCH_DB_PREFIX || prefix;
  await reapOrphans({ adminUrl, prefix: p });
  const name = `${p}${process.pid}_${randomBytes(3).toString("hex")}`;
  const drop = await makeMarked(adminUrl, name);
  return { name, url: urlFor(adminUrl, name), drop };
}

function urlFor(adminUrl, name) {
  const u = assertLocal(adminUrl);
  u.pathname = `/${name}`;
  return u.toString();
}

/** Writes the sample agency into the new database `url`, with the script of `repoRoot` (the copy the app runs from). */
async function seedInto(repoRoot, url) {
  const { seedSample } = await import(pathToFileURL(path.join(repoRoot, "scripts/seed-sample.ts")).href);
  const { Client } = pgModule();
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const r = await seedSample(c);
    if (!r.wrote) throw new Error(`scratch-db: the sample agency was not written: ${r.why}`);
  } finally {
    await c.end();
  }
}

/** Makes the database and applies the migrations of `repoRoot` (the copy the app runs from). With `seed`, the sample agency is
    written into it too; without, it stays empty, as a new installation does. */
export async function createScratchDb({
  repoRoot,
  adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL,
  prefix,
  tag = "",
  seed = false
}: {
  repoRoot: string;
  adminUrl?: string;
  prefix?: string;
  tag?: string;
  seed?: boolean;
}): Promise<{ name: string; url: string; drop: () => Promise<void>; applied: string[] }> {
  if (!adminUrl) throw new Error("scratch-db: set JOURNEYS_ADMIN_URL or DATABASE_URL (a database on this machine)");
  assertLocal(adminUrl);
  const name = scratchName(prefix, tag);
  const drop = await makeMarked(adminUrl, name);
  const url = urlFor(adminUrl, name);
  try {
    const runner = await import(pathToFileURL(path.join(repoRoot, "server/app/migrations/runner.ts")).href);
    const applied = await runner.up({ connectionString: url, allowRemote: false });
    if (seed) await seedInto(repoRoot, url);
    return { name, url, drop, applied };
  } catch (e) {
    await drop();
    throw e;
  }
}

/** Drops one scratch database by name; the name must start with the prefix. */
export async function dropScratch(
  name,
  {
    adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL,
    prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_"
  } = {}
) {
  assertLocal(adminUrl);
  if (!name.startsWith(prefix) || !/^[a-z0-9_]+$/.test(name))
    throw new Error(`scratch-db: ${name} is not a scratch database of the prefix ${prefix}`);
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
export async function listScratch({
  adminUrl = process.env.JOURNEYS_ADMIN_URL || process.env.DATABASE_URL,
  prefix = process.env.JOURNEYS_DB_PREFIX || "ms_journeys_"
} = {}) {
  assertLocal(adminUrl);
  const { Client } = pgModule();
  const c = new Client({ connectionString: adminUrl });
  await c.connect();
  try {
    const r = await c.query("select datname from pg_database where datname like $1 order by 1", [
      `${prefix.replace(/_/g, "\\_")}%`
    ]);
    return r.rows.map(x => x.datname);
  } finally {
    await c.end();
  }
}
