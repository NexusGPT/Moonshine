#!/usr/bin/env node
/* node scripts/seed-sample.mjs [--database <name or postgres address>] [--report]
   Writes the invented sample of the agency (sample/state/*.json: every person, company, address and message is invented) into the
   table app_state, once, on an empty database: the need with its 4 criteria, its searches and found people, one sequence with
   enrolments, the Inbox's threads with replies and one application, notes, one duplicate pair and the Home figures.

   Once: the documents are written only when app_state holds no page document (no key that does not start with "@") and no mark
   "@server/sample-seeded"; then every document and that mark are written in one transaction. Any later run writes nothing, so a
   database a person has used is never changed, and a sample a person has emptied comes not back.
   A file of sample/state is { key, v, d } (a page document: the page reads the envelope { v, d }, public/app/ui/store.js get) or
   { key, value } (a server row, written as it is). A key "nameText" of a file is written as "name": a label that is not a person or a
   company (a search, a sequence, a language), which scripts/check-invented.mjs would read as one.

   --database: a name (on postgres://atlas@127.0.0.1:54329) or a whole postgres address; without it, the environment's DATABASE_URL.
   --report: after the write, the figures read back by one query: open needs, people of the need, replies waiting, sequences, duplicate pairs.
   Prints "seed-sample: wrote <n> documents" or "seed-sample: wrote nothing (...)". Never prints the address. Exit 0, or 1 on an error.
   Also used by the start: import { seedSample } from "./seed-sample.mjs"; await seedSample(db) with a pg Pool or Client. */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { STATE_SQL } from "../server/app/crm-copy/schema.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const STATE_DIR = path.join(ROOT, "sample", "state");
export const MARK = "@server/sample-seeded";
const BY = "seed-sample";
const LOCK = 7314260; /* one seeder at a time on a database */

const named = (v) => (Array.isArray(v) ? v.map(named) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === "nameText" ? "name" : k, named(x)])) : v);

/** The rows of the sample: [{ key, value }], in the order of the file names. */
export function sampleRows(dir = STATE_DIR) {
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => {
    const j = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
    if (typeof j.key !== "string" || !j.key) throw new Error(`seed-sample: ${f} names no key`);
    if ("v" in j) return { key: j.key, value: { v: j.v, d: named(j.d) } };
    if ("value" in j) return { key: j.key, value: named(j.value) };
    throw new Error(`seed-sample: ${f} holds neither { v, d } nor value`);
  });
}

/** Writes the sample when the database holds no page document and no mark. Answers { wrote: <n>, why? }. */
export async function seedSample(pool, { dir = STATE_DIR } = {}) {
  /* a pg Pool lends one connection for the transaction; a Client is that connection */
  const lent = typeof pool.totalCount === "number" ? await pool.connect() : null, db = lent ?? pool;
  try { return await seedOn(db, dir); } finally { lent?.release(); }
}
async function seedOn(db, dir) {
  const rows = sampleRows(dir);
  await db.query(STATE_SQL);
  await db.query("begin");
  try {
    await db.query("select pg_advisory_xact_lock($1)", [LOCK]);
    const held = (await db.query("select count(*)::int as n from app_state where left(key, 1) <> '@' or key = $1", [MARK])).rows[0].n;
    if (held > 0) { await db.query("rollback"); return { wrote: 0, why: "the database already holds the app's documents" }; }
    const all = [...rows, { key: MARK, value: { at: new Date().toISOString(), keys: rows.map((r) => r.key) } }];
    await db.query("insert into app_state (key, value, updated_by) select k, v::jsonb, $3 from unnest($1::text[], $2::text[]) t(k, v) on conflict (key) do nothing",
      [all.map((r) => r.key), all.map((r) => JSON.stringify(r.value)), BY]);
    await db.query("commit");
    return { wrote: rows.length };
  } catch (e) { await db.query("rollback").catch(() => {}); throw e; }
}

/** The figures of the sample read back by one query: the same definitions as docs/CONTRACT.md's shared numbers where it has one. */
export const REPORT_SQL = `select
  (select count(*)::int from app_state s, jsonb_array_elements(case when jsonb_typeof(s.value->'d') = 'array' then s.value->'d' else '[]'::jsonb end) n
     where s.key = 'x.needs' and coalesce(n->>'state', '') <> 'closed') as open_needs,
  (select count(*)::int from app_state s, jsonb_array_elements(coalesce(s.value->'d'->'people', '[]'::jsonb)) p where s.key = 'data') as people,
  (select count(*)::int from app_state s, jsonb_each(coalesce(s.value->'d'->'c', '{}'::jsonb)) c
     where s.key = 'x.inbox' and c.value->>'status' = 'waiting' and coalesce(c.value->>'snooze', '') = '' and coalesce((c.value->>'archived')::boolean, false) = false) as replies_waiting,
  (select coalesce(jsonb_array_length(s.value->'d'->'list'), 0)::int from app_state s where s.key = 'x.sequences') as sequences,
  (select count(*)::int from app_state where left(key, 22) = '@server/crm-doubles.p.') as duplicate_pairs`;

export async function report(db) {
  const r = (await db.query(REPORT_SQL)).rows[0];
  return `seed-sample report: open needs ${r.open_needs}, people of the need ${r.people}, replies waiting ${r.replies_waiting}, sequences ${r.sequences ?? 0}, duplicate pairs ${r.duplicate_pairs}`;
}

async function main(argv) {
  const at = argv.indexOf("--database");
  const given = at >= 0 ? argv[at + 1] : null;
  if (at >= 0 && (!given || given.startsWith("--"))) { console.log("usage: node scripts/seed-sample.mjs [--database <name or postgres address>] [--report]"); return 2; }
  if (given && !given.includes("://") && !/^[a-z_][a-z0-9_]{0,62}$/.test(given)) { console.log("seed-sample: a database name is a to z, 0 to 9 and _"); return 2; }
  const url = given ? (given.includes("://") ? given : `postgres://atlas@127.0.0.1:54329/${given}`) : process.env.DATABASE_URL;
  if (!url) { console.log("seed-sample: no database: give --database <name> or set DATABASE_URL"); return 2; }
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: url });
  try {
    await db.connect();
    const r = await seedSample(db);
    console.log(r.wrote ? `seed-sample: wrote ${r.wrote} documents` : `seed-sample: wrote nothing (${r.why})`);
    if (argv.includes("--report")) console.log(await report(db));
    return 0;
  } catch (e) {
    console.log(`seed-sample: failed (${e.code ?? e.name ?? "error"})`);
    return 1;
  } finally { await db.end().catch(() => {}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
