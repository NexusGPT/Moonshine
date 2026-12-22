/* Tests of scripts/migrate-seed-db.mjs on scratch databases `ms_scratch_mig_*` that this file creates and drops.
   Each database is built by fixtures/seed-db.mjs: the seed's six migrations (from the seed's work tree), the seed
   server's own tables, then invented rows. Run:
     DATABASE_URL="postgres://<role>@127.0.0.1:<port>/<a database of yours>" SEED=<seed work tree> \
     CRM_WORD=<the old CRM word> ROLE_WORD=<the old role word> node --test server/app/migrations/migrate-seed-db.test.mjs
   DATABASE_URL only names the server. The old words come from the environment (docs/RENAME-MAP.md); this file holds
   neither. Without SEED the tests are skipped: the seed is not part of this repository. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { checkTarget } from "./runner.mjs";
import { testScratchDb } from "../../../journeys/lib/scratch-db.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const MOVE = join(ROOT, "scripts", "migrate-seed-db.mjs");
const BUILD = join(HERE, "fixtures", "seed-db.mjs");
const { SEED, CRM_WORD, ROLE_WORD } = process.env;
const skip = !SEED ? "SEED (the seed's work tree) is not set" : false;

function node(file, args, url) {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, DATABASE_URL: url };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  const r = spawnSync(process.execPath, [file, ...args], { env, encoding: "utf8", cwd: ROOT });
  return { code: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.trim() ? r.stdout.trim().split("\n") : [] };
}
const words = () => ["--old-crm-word", CRM_WORD, "--old-role-word", ROLE_WORD];

/** Every table of every user schema with its row count and a hash of its rows; every column, constraint and index. */
async function snapshot(db) {
  const user = "n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')";
  const out = [];
  const tabs = (
    await db.query(
      `select n.nspname s, c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${user} and c.relkind = 'r' order by 1, 2`
    )
  ).rows;
  for (const { s, t } of tabs) {
    const r = (
      await db.query(
        `select count(*)::int n, coalesce(md5(string_agg(x::text, '|' order by x::text)), '-') h from "${s}"."${t}" x`
      )
    ).rows[0];
    out.push(`table ${s}.${t} ${r.n} ${r.h}`);
  }
  for (const r of (
    await db.query(
      `select n.nspname s, c.relname t, a.attname c, format_type(a.atttypid, a.atttypmod) ty, a.attnotnull nn, a.attnum from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where ${user} and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by 1, 2, 6`
    )
  ).rows)
    out.push(`column ${r.s}.${r.t}.${r.c} ${r.ty} ${r.nn} ${r.attnum}`);
  for (const r of (
    await db.query(
      `select n.nspname s, con.conname, pg_get_constraintdef(con.oid) d from pg_constraint con join pg_namespace n on n.oid = con.connamespace where ${user} order by 1, 2`
    )
  ).rows)
    out.push(`constraint ${r.s}.${r.conname} ${r.d}`);
  for (const r of (await db.query("select indexdef from pg_indexes where schemaname <> 'pg_catalog' order by 1")).rows)
    out.push(`index ${r.indexdef}`);
  for (const r of (await db.query(`select nspname from pg_namespace n where ${user} order by 1`)).rows)
    out.push(`schema ${r.nspname}`);
  for (const r of (await db.query("select extname from pg_extension order by 1")).rows)
    out.push(`extension ${r.extname}`);
  return out;
}

/** Names and values of part B's kinds, in the public schema, that still hold an old word. */
async function wordsLeft(db) {
  const re = `(${CRM_WORD}|${ROLE_WORD})`;
  const one = async sql => (await db.query(sql, [re])).rows[0].n;
  return {
    tables: await one("select count(*)::int n from pg_tables where schemaname = 'public' and tablename ~* $1"),
    columns: await one(
      "select count(*)::int n from information_schema.columns where table_schema = 'public' and column_name ~* $1"
    ),
    constraints: await one(
      "select count(*)::int n from pg_constraint where connamespace = 'public'::regnamespace and (conname ~* $1 or pg_get_constraintdef(oid) ~* $1)"
    ),
    indexes: await one("select count(*)::int n from pg_indexes where schemaname = 'public' and indexdef ~* $1"),
    stateKeys: await one("select count(*)::int n from app_state where key ~* $1"),
    roleValues: await one(
      "select count(*)::int n from app_state, jsonb_path_query(value, 'strict $.**.role') r where r #>> '{}' ~* $1"
    ),
    rows: await one(`select ((select count(*) from membership where role ~* $1) + (select count(*) from factor_level where set_by ~* $1)
      + (select count(*) from pipeline_entry where stage ~* $1 or stage_dates::text ~* $1) + (select count(*) from source where kind ~* $1)
      + (select count(*) from thread where source_kind ~* $1) + (select count(*) from campaign_person where source_kind ~* $1))::int n`)
  };
}
const NONE = { tables: 0, columns: 0, constraints: 0, indexes: 0, stateKeys: 0, roleValues: 0, rows: 0 };

for (const variant of [[], ["--no-crm-copy"]]) {
  describe(`migrate-seed-db on a seed database${variant.length ? " without the CRM copy tables" : ""}`, {
    skip
  }, () => {
    let adminUrl, scratch, url, db;
    before(async () => {
      assert.ok(CRM_WORD && ROLE_WORD, "CRM_WORD and ROLE_WORD must name the two old words");
      adminUrl = process.env.DATABASE_URL;
      assert.ok(adminUrl, "DATABASE_URL is not set");
      checkTarget(adminUrl);
      scratch = await testScratchDb({ adminUrl, prefix: "ms_scratch_mig_" });
      url = scratch.url;
      const b = node(BUILD, [...words(), ...variant], url);
      assert.equal(b.code, 0, b.err);
      db = new pg.Client({ connectionString: url });
      await db.connect();
    });
    after(async () => {
      try {
        if (db) await db.end();
      } finally {
        await scratch?.drop();
      }
    });

    let seedState;
    it("the dry run prints one count per table and changes nothing", async () => {
      seedState = await snapshot(db);
      const old = (
        await db.query("select count(*)::int n from pg_tables where schemaname = 'public' and tablename ~* $1", [
          `(${CRM_WORD}|${ROLE_WORD})`
        ])
      ).rows[0].n;
      assert.ok(old > 0, "the seed database has tables named with the old words before the move");
      const r = node(MOVE, [...words(), "--dry-run"], url);
      assert.equal(r.code, 0, r.err);
      const publicTables = (await db.query("select count(*)::int n from pg_tables where schemaname = 'public'")).rows[0]
        .n;
      const tableLines = r.lines.filter(l => /^[a-z_]+ {2}rows \d+ {2}/.test(l));
      assert.equal(
        tableLines.length,
        publicTables + (variant.length ? 8 : 0),
        "one line per table (the made ones included)"
      );
      assert.equal(r.lines.at(-1), "dry run: rolled back, nothing changed");
      assert.deepEqual(await snapshot(db), seedState);
    });

    it("a state key whose new name exists already stops the move before any change, both keys named", async () => {
      const stateTable = (
        await db.query(
          "select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like '%\\_state'"
        )
      ).rows[0].t;
      await db.query(`insert into "${stateTable}" (key, value) values ('x.people-raw.r1', '{}')`);
      try {
        const before = await snapshot(db);
        const r = node(MOVE, words(), url);
        assert.equal(r.code, 1, r.out);
        assert.match(
          r.err,
          /refused: the state key x\.pdlraw\.r1 would become x\.people-raw\.r1, which exists already; nothing was changed/
        );
        assert.deepEqual(await snapshot(db), before);
      } finally {
        await db.query(`delete from "${stateTable}" where key = 'x.people-raw.r1'`);
      }
      assert.deepEqual(await snapshot(db), seedState);
    });

    it("the real run leaves no name or value holding an old word, and the schema equals the neutral migrations'", async () => {
      const r = node(MOVE, words(), url);
      assert.equal(r.code, 0, r.err);
      assert.match(String(r.lines.at(-1)), /^schema changes [1-9]\d*, rows changed [1-9]\d*$/);
      assert.deepEqual(await wordsLeft(db), NONE);
      assert.deepEqual(
        (await db.query("select key from app_state where key like 'x.p%raw.%' order by key")).rows.map(x => x.key),
        ["x.people-raw.r1"]
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from information_schema.tables where table_name = 'screen_change' and table_schema = 'public'"
          )
        ).rows[0].n,
        0
      );
      const d = node(MOVE, ["--schema-diff"], url);
      assert.equal(d.code, 0, d.out + d.err);
      assert.equal(d.out, "");
    });

    it("the schema diff sees a difference", async () => {
      await db.query("alter table need add column planted integer");
      try {
        const d = node(MOVE, ["--schema-diff"], url);
        assert.equal(d.code, 1);
        assert.deepEqual(d.lines, ["only in the moved database: column need.planted integer"]);
      } finally {
        await db.query("alter table need drop column planted");
      }
    });

    it("a second run changes nothing", async () => {
      const moved = await snapshot(db);
      const r = node(MOVE, words(), url);
      assert.equal(r.code, 0, r.err);
      assert.equal(r.lines.at(-1), "schema changes 0, rows changed 0");
      assert.deepEqual(await snapshot(db), moved);
    });

    it("down brings the seed database back, and a second down finds nothing", async () => {
      const r = node(MOVE, ["--down"], url);
      assert.equal(r.code, 0, r.err);
      assert.match(String(r.lines.at(-1)), /^reversed: \d+ steps undone, rows restored \d+$/);
      assert.deepEqual(await snapshot(db), seedState);
      const again = node(MOVE, ["--down"], url);
      assert.equal(again.code, 0, again.err);
      assert.equal(again.lines.at(-1), "nothing to reverse: no move recorded (schema seed_move absent)");
    });
  });
}
