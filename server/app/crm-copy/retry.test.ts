/* What a copy does when the CRM refuses, does not answer, or asks to wait (contract-copy.ts, due.ts). The waits are recorded, never
   waited. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/crm-copy/retry.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { createFixtureCrm } from "../../connectors/fixtures/crm/index.mjs";
import type { Rows } from "../db/database.ts";
import { createDatabase } from "../db/index.ts";
import { testDatabaseUrl } from "../db/test-server.ts";
import { type Cursor, type Progress, createContractCopy } from "./contract-copy.ts";
import { COPY_TABLES, ensureCrmCopy } from "./schema.ts";

const NAME = `ms_scratch_retry_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: testDatabaseUrl(NAME) });

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await ensureCrmCopy(db);
});
after(async () => {
  await db.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await db.query(`truncate ${COPY_TABLES.join(", ")}`);
});

const PEOPLE = ["Ada", "Bram", "Cleo", "Dov"].map((first, i) => ({
  id: `p${i}`,
  name: `${first} Invented`,
  headline: null,
  email: null,
  location: null,
  skills: [],
  positions: [],
  history: []
}));
const MINUTE = 60_000;

/** A copy of a CRM of two pages of people whose second page fails. `asked` holds each list asked, `waits` each wait in seconds. */
function crm(failWith: NonNullable<Parameters<typeof createFixtureCrm>[0]>["failWith"]) {
  const { connector: c, held } = createFixtureCrm({ people: PEOPLE, pageSize: 2, failPage: 2, failWith });
  const asked: string[] = [],
    waits: number[] = [],
    lines: string[] = [];
  const connector: typeof c = {
    ...c,
    listPeople: input => {
      asked.push(`people ${input.after ?? 0}`);
      return c.listPeople(input);
    },
    listClients: input => {
      asked.push("clients");
      return c.listClients(input);
    }
  };
  const clock = { at: Date.parse("2026-12-06T09:00:00Z") };
  const sleep = { wait: async (_: number): Promise<unknown> => undefined };
  const copy = createContractCopy({
    db,
    name: "fixture",
    connector,
    log: l => lines.push(l),
    now: () => clock.at,
    sleep: ms => {
      waits.push(ms / 1000);
      clock.at += ms;
      return sleep.wait(ms);
    }
  });
  const works = () => {
    held.failPage = null;
  };
  const run = async () => {
    const s = await copy.start({ kind: "manual" });
    assert.ok(s.started);
    await copy.idle();
    return s.id;
  };
  return { copy, held, asked, waits, lines, clock, sleep, works, run };
}
const last = async () => {
  const { rows }: Rows<{ id: string; state: string; cursor: Cursor; progress: Progress }> = await db.query(
    "select id, state, cursor, progress from crm_sync_run order by started_at desc limit 1"
  );
  return rows[0];
};

test("a refused key ends the copy at once: no other list is asked, and the next copy is a new one", async () => {
  const c = crm({ code: "refused", missing: ["contacts.read"] });
  const id = await c.run();
  const { state, progress } = await last();
  assert.deepEqual([state, progress.lastCode, progress.missing], ["failed", "refused", ["contacts.read"]]);
  assert.deepEqual(c.asked, ["people 0", "people 2"]);
  assert.deepEqual(c.waits, []);
  assert.deepEqual(await c.copy.tick({ at: c.clock.at + 600 * MINUTE }), { resumed: null, started: null });
  c.works();
  assert.notEqual(await c.run(), id);
});

test("a call limit of 20 seconds is waited, and the same page is read", async () => {
  const c = crm({ code: "rate-limited", retryAfter: 20 });
  c.sleep.wait = async () => c.works();
  await c.run();
  const { state, progress } = await last();
  assert.deepEqual(c.waits, [20]);
  assert.deepEqual(c.asked, ["people 0", "people 2", "people 2", "clients"]);
  assert.deepEqual([state, progress.objects.people.read, progress.objects.people.failed], ["done", 4, 0]);
});

test("a wait of 60 seconds is waited in place, one of 61 pauses the copy", async () => {
  const sixty = crm({ code: "rate-limited", retryAfter: 60 });
  sixty.sleep.wait = async () => sixty.works();
  await sixty.run();
  assert.deepEqual([sixty.waits, (await last()).state], [[60], "done"]);
  const more = crm({ code: "rate-limited", retryAfter: 61 });
  await more.run();
  const { state, progress } = await last();
  assert.deepEqual([more.waits, state, progress.retryAt], [[], "stopped", "2026-12-06T09:01:01.000Z"]);
});

test("an outage: three more tries, then the copy pauses at its page and the schedule goes on with it", async () => {
  const c = crm({ code: "unavailable" });
  const id = await c.run();
  let now = await last();
  assert.deepEqual(c.waits, [2, 10, 30]);
  assert.deepEqual([now.state, now.progress.lastCode, now.progress.tries], ["stopped", "unavailable", 4]);
  assert.deepEqual(now.cursor, { object: "people", after: "2", pages: 1 }, "its place is kept");
  const due = c.clock.at + 5 * MINUTE;
  assert.equal(now.progress.retryAt, new Date(due).toISOString());

  c.asked.length = 0;
  assert.equal((await c.copy.tick({ at: due - 1 })).resumed, null);
  for (const [n, minutes] of [15, 30, 60, 60].entries()) {
    c.clock.at = Date.parse((await last()).progress.retryAt ?? "");
    assert.equal((await c.copy.tick()).resumed, id);
    await c.copy.idle();
    now = await last();
    assert.equal(now.progress.tries, 5 + n);
    assert.equal(now.progress.retryAt, new Date(c.clock.at + minutes * MINUTE).toISOString());
  }
  assert.deepEqual(c.asked, ["people 2", "people 2", "people 2", "people 2"], "one call each time");

  c.works();
  c.clock.at += 60 * MINUTE;
  assert.equal((await c.copy.tick()).resumed, id);
  await c.copy.idle();
  now = await last();
  assert.deepEqual([now.state, now.progress.objects.people.read], ["done", 4], "each page once");
  for (const left of ["tries", "retryAt", "lastCode", "reason"]) assert.ok(!(left in now.progress), left);
  for (const l of c.lines) assert.ok(!/Ada|Bram|Cleo|Dov/.test(l), l);
});

test("Copy now on a paused copy starts at once, at its place", async () => {
  const c = crm({ code: "unavailable" });
  const id = await c.run();
  c.works();
  c.asked.length = 0;
  assert.equal(await c.run(), id);
  assert.deepEqual(c.asked, ["people 2", "clients"]);
  assert.equal((await last()).state, "done");
});

test("a stop does not wait for the end of a wait", async () => {
  const c = crm({ code: "unavailable" });
  let waiting = () => {};
  const reached = new Promise<void>(res => {
    waiting = res;
  });
  c.sleep.wait = () => {
    waiting();
    return new Promise(() => {});
  };
  assert.ok((await c.copy.start({ kind: "manual" })).started);
  await reached;
  assert.deepEqual(await c.copy.stop(), { stopped: true });
  assert.equal((await last()).state, "stopped");
});

test("a pause nobody can go on with is only a stop: asked to wait a day, or the server was off for a day", async () => {
  const day = crm({ code: "rate-limited", retryAfter: 86_400 });
  await day.run();
  assert.deepEqual([(await last()).state, (await last()).progress.retryAt], ["stopped", undefined]);
  const c = crm({ code: "unavailable" });
  await db.query("truncate crm_sync_run cascade");
  await c.run();
  await db.query("update crm_sync_run set ended_at = now() - interval '20 hours'");
  assert.equal((await c.copy.tick({ at: c.clock.at + 24 * 60 * MINUTE })).resumed, null);
  assert.equal((await last()).progress.retryAt, undefined);
});

test("a connected CRM that nobody copied is not copied by the schedule", async () => {
  const c = crm({ code: "unavailable" });
  assert.deepEqual(await c.copy.tick(), { resumed: null, started: null });
  assert.deepEqual([c.asked, await last()], [[], undefined]);
});
