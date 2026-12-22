/* The stop rule of scratch-db.mjs on the local Postgres: a run stopped with SIGTERM leaves no database; a run killed with
   SIGKILL leaves one, which the next start drops; a marked database of a running process and an unmarked database of the
   prefix are kept. The databases are named <JOURNEYS_DB_PREFIX, default ms_journeys_>kill_...
     DATABASE_URL=postgres://<role>@127.0.0.1:<port>/postgres node --test journeys/lib/scratch-db.test.mjs */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listScratch, reapOrphans, pgModule } from "./scratch-db.mjs";

const ADMIN = process.env.DATABASE_URL;
const PREFIX = `${process.env.JOURNEYS_DB_PREFIX || "ms_journeys_"}kill_`;
const HELPER = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "scratch-db.mjs")).href;
const skip = ADMIN ? false : "DATABASE_URL is not set";

/* A run that makes one marked database, prints its name and waits. */
async function startRun() {
  const code = `const m = await import(${JSON.stringify(HELPER)});
    const d = await m.testScratchDb({ prefix: ${JSON.stringify(PREFIX)} });
    console.log("made " + d.name);
    setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
    env: process.env,
    stdio: ["ignore", "pipe", "inherit"]
  });
  let out = "";
  child.stdout.on("data", d => {
    out += d;
  });
  while (!/made (\S+)/.test(out)) {
    if (child.exitCode !== null) throw new Error(`the run ended before it made its database (exit ${child.exitCode})`);
    await new Promise(r => setTimeout(r, 50));
  }
  const made = /made (\S+)/.exec(out);
  assert.ok(made);
  return { child, name: made[1] };
}

async function admin(sql) {
  const c = new (pgModule().Client)({ connectionString: ADMIN });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

const listed = () => listScratch({ adminUrl: ADMIN, prefix: PREFIX });

after(async () => {
  if (!ADMIN) return;
  for (const n of await listed()) await admin(`drop database if exists ${n} with (force)`);
});

test("a run stopped with SIGTERM leaves no database", { skip }, async () => {
  const { child, name } = await startRun();
  assert.ok((await listed()).includes(name));
  child.kill("SIGTERM");
  const [code] = await once(child, "exit");
  assert.equal(code, 143);
  assert.ok(!(await listed()).includes(name), `${name} is left`);
});

test("a run killed with SIGKILL leaves its database, and the next start drops it", { skip }, async () => {
  const { child, name } = await startRun();
  child.kill("SIGKILL");
  await once(child, "exit");
  assert.ok((await listed()).includes(name), "the killed run had no time to drop it");
  const next = await startRun();
  try {
    assert.ok(!(await listed()).includes(name), `${name} is left after the next start`);
    assert.ok((await listed()).includes(next.name));
  } finally {
    next.child.kill("SIGTERM");
    await once(next.child, "exit");
  }
});

test("a marked database of a running process is kept", { skip }, async () => {
  const { child, name } = await startRun();
  try {
    await reapOrphans({ adminUrl: ADMIN, prefix: PREFIX });
    assert.ok((await listed()).includes(name));
  } finally {
    child.kill("SIGTERM");
    await once(child, "exit");
  }
});

test("an unmarked database with the prefix is kept", { skip }, async () => {
  const name = `${PREFIX}unmarked_${process.pid}`;
  await admin(`create database ${name}`);
  await reapOrphans({ adminUrl: ADMIN, prefix: PREFIX });
  assert.ok((await listed()).includes(name));
  await admin(`drop database ${name}`);
});
