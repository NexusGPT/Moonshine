/* Own scratch databases (app_found_scratch_*), made and dropped here.
   Run: node --test server/app/found/schema.test.mjs */
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import pg from "pg";
import { FOUND_SQL, FOUND_TABLES, ensureFoundSchema } from "./schema.mjs";
import { statementsOf } from "../crm-copy/schema.mjs";
import { scratch, counting } from "./_harness.mjs";
/** @import { Queryable } from "../db/database.mjs" */

const DROP = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "drop.sql"), "utf8");
const made = [];
const make = async opts => {
  const s = await scratch("schema", opts);
  made.push(s);
  return s;
};
const snapshot = async db => {
  const cols =
    await db.query(`select table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') as s
    from information_schema.columns where table_schema = 'public' order by 1`);
  const cons = await db.query(
    "select conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid) as s from pg_constraint where connamespace = 'public'::regnamespace order by 1"
  );
  const idx = await db.query("select indexdef as s from pg_indexes where schemaname = 'public' order by 1");
  return [...cols.rows, ...cons.rows, ...idx.rows].map(x => x.s);
};
const tables = async db =>
  (await db.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows.map(x => x.tablename);

describe("found store schema", () => {
  after(async () => {
    for (const s of made) await s.drop();
  });

  it("K1 additive: only `create table if not exists`, `create index if not exists` and `alter table found_person add column if not exists`; drop.sql drops only the two tables", () => {
    const st = statementsOf(FOUND_SQL).map(x => x.replace(/\s+/g, " "));
    for (const x of st)
      assert.match(
        x,
        /^(create (table|index) if not exists |alter table found_person add column if not exists \w+ \w+$)/i,
        `not an additive statement: ${x.slice(0, 60)}`
      );
    assert.ok(
      !/\b(drop|delete|update|insert|truncate|rename)\b/i.test(statementsOf(FOUND_SQL).join(";")),
      "nothing dropped or written"
    );
    assert.deepEqual(
      st.filter(x => /^create table/i.test(x)).map(x => x.split(" ")[5]),
      FOUND_TABLES
    );
    assert.deepEqual(statementsOf(DROP), [
      "drop table if exists found_person_source",
      "drop table if exists found_person"
    ]);
  });

  it("K2 ensureFoundSchema makes D1's tables and indexes beside the others, changes nothing else, and is safe to call again", async () => {
    const S = await make({ found: false });
    const before = await snapshot(S.db);
    await ensureFoundSchema(S.db);
    const after1 = await snapshot(S.db);
    assert.deepEqual(
      after1.filter(x => !/found_person/.test(x)),
      before,
      "app_state and the CRM copy unchanged"
    );
    const cols = async t =>
      (
        await S.db.query(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by 1",
          [t]
        )
      ).rows.map(x => x.column_name);
    assert.deepEqual(await cols("found_person"), [
      "contact",
      "crm_checked_at",
      "crm_do_not_contact",
      "crm_link_basis",
      "crm_person_id",
      "first_seen_at",
      "full",
      "full_at",
      "full_vendor",
      "handle",
      "headline",
      "id",
      "key",
      "last_seen_at",
      "linkedin_url",
      "name",
      "place",
      "sample",
      "search_text",
      "seen_count",
      "short",
      "short_at",
      "vendor_ids"
    ]);
    assert.deepEqual(await cols("found_person_source"), [
      "by_user",
      "found_at",
      "id",
      "need_id",
      "person_key",
      "place_in_run",
      "run_id",
      "sample",
      "search_key",
      "vendor"
    ]);
    const idx = (
      await S.db.query("select indexname from pg_indexes where tablename like 'found_person%' order by 1")
    ).rows.map(x => x.indexname);
    assert.deepEqual(idx, [
      "found_person_crm_person_id",
      "found_person_handle",
      "found_person_last_seen_at",
      "found_person_pkey",
      "found_person_search_text",
      "found_person_source_pkey",
      "found_person_source_run_id",
      "found_person_vendor_ids"
    ]);
    const c = counting(S.db);
    await ensureFoundSchema(c);
    await ensureFoundSchema(c); /* a new database object: the statements once, then none */
    const once = c.n;
    await ensureFoundSchema(c);
    assert.equal(c.n, once, "no statement after the first success");
    assert.deepEqual(await snapshot(S.db), after1, "a second run of the statements changes nothing");
    const other = new pg.Client({ connectionString: S.url });
    await other.connect();
    try {
      await Promise.all([ensureFoundSchema(other), ensureFoundSchema(counting(S.db))]);
    } finally {
      await other.end();
    }
    assert.deepEqual(await snapshot(S.db), after1, "two connections at once: same schema, no error");
  });

  it("K3 a failure is thrown, not remembered: the next call tries again", async () => {
    const S = await make({ found: false });
    let refuse = true;
    /** @type {Queryable} */
    const real = S.db;
    /** @type {Queryable} */
    const flaky = {
      query: (t, p) =>
        refuse && /^create /i.test(String(t).trim())
          ? Promise.reject(Object.assign(new Error("permission denied"), { code: "42501" }))
          : real.query(t, p)
    };
    await assert.rejects(ensureFoundSchema(flaky), /** @param {{ code?: string }} e */ e => e.code === "42501");
    assert.deepEqual(
      (await tables(S.db)).filter(t => t.startsWith("found")),
      [],
      "rolled back: no table of the store"
    );
    refuse = false;
    await ensureFoundSchema(flaky);
    assert.deepEqual(
      (await tables(S.db)).filter(t => t.startsWith("found")),
      ["found_person", "found_person_source"]
    );
  });

  it("K4 drop.sql, run by hand, removes exactly the two tables (rows included) and nothing else", async () => {
    const S = await make();
    await S.db.query("insert into found_person (key, handle) values ('li:zz-invented', 'zz-invented')");
    const before = (await tables(S.db)).filter(t => !t.startsWith("found_person"));
    await S.db.query(DROP);
    assert.deepEqual(await tables(S.db), before);
  });
});
