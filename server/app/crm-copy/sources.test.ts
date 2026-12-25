/* Whose a line of the CRM copy is (sources.ts): two CRMs that give the same numbers never write over each other, and the former
   one's people leave the lists once the new one was read whole, never before. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/crm-copy/sources.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import type { Rows } from "../db/database.ts";
import { createDatabase } from "../db/index.ts";
import { testDatabaseUrl } from "../db/test-server.ts";
import { up as applyDatabaseSteps } from "../migrations/runner.ts";
import { type CrmLists, createContractCopy, type Progress } from "./contract-copy.ts";
import { wholeCopyOf } from "./engine.ts";
import { holdOf } from "./hold.ts";
import { photoStamps, savePersonPhoto } from "./person-photos.ts";
import { findClient, readClient } from "./read/client.ts";
import { readOpenRequests } from "./read/open-requests.ts";
import { readPerson } from "./read/person.ts";
import { parseOpenRequests } from "./read/requests.ts";
import { COPY_TABLES } from "./schema.ts";
import { crmNumberOf, crmsHere, FILE_SOURCE, LINES, prefixOf, SAMPLE_CONNECTOR } from "./sources.ts";

const NAME = `ms_scratch_sources_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: testDatabaseUrl(NAME) });

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await applyDatabaseSteps({ connectionString: testDatabaseUrl(NAME) });
});
after(async () => {
  await db.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await db.query(`truncate ${COPY_TABLES.join(", ")}`);
  await db.query("delete from app_state");
});

const upTo = <T>(n: number, one: (i: number) => T) => Array.from({ length: n }, (_, i) => one(i + 1));
type Lists = { people?: unknown[]; clients?: unknown[]; needs?: unknown[] };
/** What the CRM `of` lists: `n` people, clients and requests numbered from 1, as any other CRM numbers its own. */
const listsOf = (of: string, n = 5) => ({
  people: upTo(n, i => ({
    id: String(i),
    name: `${of} Person-${i}`,
    headline: null,
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: []
  })),
  clients: upTo(n, i => ({ id: String(i), name: `${of} Client ${i}`, site: null, own: false })),
  needs: upTo(n, i => ({
    id: String(i),
    title: `${of} Request ${i}`,
    client: { id: String(i), name: `${of} Client ${i}` },
    state: "open",
    openedOn: null,
    owner: null,
    description: null
  }))
});
/** One copy of the CRM `name`, by the engine the server makes for it. `lost` is a list whose page is not there. */
async function copied(name: string, lists: Lists, lost?: keyof Lists) {
  const list = (of: keyof Lists) => async () => {
    if (of === lost) throw Object.assign(new Error("not there"), { code: "not-found" });
    return { items: lists[of] ?? [], next: null };
  };
  const connector: CrmLists = {
    listPeople: list("people"),
    listClients: list("clients"),
    listNeeds: list("needs")
  };
  const copy = createContractCopy({ db, name, connector, onWhole: wholeCopyOf(name), log: () => {} });
  assert.ok((await copy.start({ kind: "manual" })).started);
  await copy.idle();
  const { rows }: Rows<{ state: string; progress: Progress }> = await db.query(
    "select state, progress from crm_sync_run order by started_at desc limit 1"
  );
  assert.equal(rows[0].state, "done");
  return rows[0].progress;
}
/** A person written by hand, as one of `source`: a connector, a file, or null for the built-in copy. */
const byHand = (id: string, source: string | null) =>
  db.query(
    "insert into crm_person (id, kind, crm_id, last_name, raw_list) values ($1, 'candidate', $2, 'By Hand', $3::jsonb)",
    [`candidate:${id}`, id, JSON.stringify(source === null ? { id } : { connector: source })]
  );
const names = async () => {
  const { rows }: Rows<{ id: string; name: string }> = await db.query(
    "select id, concat_ws(' ', first_name, last_name) as name from crm_person where removed_at is null order by id"
  );
  return rows.map(r => `${r.id} ${r.name}`);
};

/** How many lines of each table are in the lists, by the connector they name. */
async function live() {
  const { rows }: Rows<{ of: string; n: number }> = await db.query(
    `select coalesce(source, 'nobody') as of, count(*)::int as n from (${LINES.map(
      l => `select ${l.raw} ->> 'connector' as source from ${l.table} where removed_at is null`
    ).join(" union all ")}) x group by 1 order by 1`
  );
  return Object.fromEntries(rows.map(r => [r.of, r.n]));
}

test("two CRMs that give the same numbers write lines of their own", async () => {
  await copied("alpha", listsOf("Alpha"));
  await copied("beta", listsOf("Beta"));

  const { rows }: Rows<{ id: string; crmId: string; name: string }> = await db.query(
    "select id, crm_id, first_name as name from crm_person order by id"
  );
  assert.deepEqual(
    rows,
    [
      ...upTo(5, i => ({ id: `candidate:${i}`, crmId: `${i}`, name: "Alpha" })),
      ...upTo(5, i => ({ id: `candidate:s2-${i}`, crmId: `s2-${i}`, name: "Beta" }))
    ],
    "ten people, and nobody took the place of another"
  );
  const { rows: needs }: Rows<{ crmId: string; companyId: string; client: string; own: string }> = await db.query(
    `select o.crm_id, o.company_id, c.name as client, o.raw ->> 'id' as own
     from crm_opportunity o join crm_company c on c.crm_id = o.company_id where o.crm_id like '%1' order by o.crm_id`
  );
  assert.deepEqual(needs, [
    { crmId: "1", companyId: "1", client: "Alpha Client 1", own: "1" },
    { crmId: "s2-1", companyId: "s2-1", client: "Beta Client 1", own: "1" }
  ]);
});

test("a CRM keeps its keys at each copy, and a third one has its own", async () => {
  for (const name of ["alpha", "beta", "gamma", "beta", "alpha"]) await copied(name, listsOf(name, 1));
  const { rows }: Rows<{ id: string; of: string }> = await db.query(
    "select id, raw_list ->> 'connector' as of from crm_person order by id"
  );
  assert.deepEqual(rows, [
    { id: "candidate:1", of: "alpha" },
    { id: "candidate:s2-1", of: "beta" },
    { id: "candidate:s3-1", of: "gamma" }
  ]);
});

test("a CRM has plain numbers when it is the first, is here already, or stands beside the sample and a file only", async () => {
  const mark = (name: string) => db.transaction(tx => prefixOf(tx, name));
  await copied(SAMPLE_CONNECTOR, listsOf("Sample", 2));
  await db.query(`insert into crm_contact (crm_id, company_id, raw) values ('sample-c1', '1', '{"sample": true}')`);
  await byHand("file-0a1b2c3d-1", FILE_SOURCE);
  assert.equal(await mark("alpha"), "");
  assert.equal(await mark("beta"), "s2-", "another CRM came first, though it holds nobody yet");

  await db.query("delete from app_state");
  await byHand("7", "gamma");
  await byHand("8", null);
  assert.equal(await mark("gamma"), "", "its lines were here before the marks were kept");
  assert.equal(await mark("delta"), "s2-");

  await db.query("delete from app_state");
  await db.query("delete from crm_person where id = 'candidate:7'");
  assert.equal(await mark("delta"), "s2-", "the built-in copy's lines name no connector, and are a CRM's");
});

test("a line of another CRM under the same key is left as it is, and the new one counts as not read", async () => {
  await byHand("1", "omega");
  await db.query("insert into app_state (key, value) values ('@server/crm-keys', '{\"alpha\": \"\"}')");
  const progress = await copied("alpha", listsOf("Alpha", 2));
  const { rows } = await db.query(
    "select last_name, raw_list ->> 'connector' as of from crm_person where crm_id = '1'"
  );
  assert.deepEqual(rows, [{ lastName: "By Hand", of: "omega" }]);
  assert.deepEqual(await names(), ["candidate:2 Alpha Person-2"]);
  assert.deepEqual(
    [progress.objects.people.read, progress.objects.people.written, progress.objects.people.failed],
    [2, 1, 1]
  );
});

test("a screen reads the CRM's own number, and a photo goes to the person of the right CRM", async () => {
  await copied("alpha", listsOf("Alpha", 1));
  await copied("beta", listsOf("Beta", 1));
  assert.deepEqual(["51001", "s2-51001", "s12-003Ab", "sample-1"].map(crmNumberOf), [
    "51001",
    "51001",
    "003Ab",
    "sample-1"
  ]);
  const person = await readPerson(db, "candidate:s2-1");
  assert.deepEqual([person?.person.name, person?.person.crmNumber], ["Beta Person-1", "1"]);
  const found = await findClient(db, { id: "s2-1" });
  assert.ok(found?.row);
  const { client } = await readClient(db, found.row);
  assert.deepEqual([client.id, client.name, client.crmNumber], ["company:s2-1", "Beta Client 1", "1"]);
  const { requests } = await readOpenRequests(db, parseOpenRequests({ client: "company:s2-1" }));
  assert.deepEqual(
    requests.map(r => [r.id, r.title, r.client.crmNumber]),
    [["opportunity:s2-1", "Beta Request 1", "1"]]
  );

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const kept = await savePersonPhoto(db, { person: "candidate:s2-1", bytes: png, at: "2026-12-25" });
  assert.deepEqual(kept, { ok: true, stored: true });
  assert.deepEqual([...(await photoStamps(db)).keys()], ["candidate:s2-1"]);
});

test("the former CRM's lines leave all at once, after a whole copy of the new one", async () => {
  await copied("alpha", listsOf("Alpha"));
  /* of the built-in copy, which names no connector, in each table */
  await byHand("90", null);
  await db.query("insert into crm_company (crm_id, name) values ('90', 'By Hand')");
  await db.query("insert into crm_contact (crm_id, company_id) values ('90', '90')");
  await db.query("insert into crm_opportunity (crm_id) values ('90')");
  await db.query("insert into crm_positioning (crm_id) values ('90')");
  await db.query("insert into crm_action (crm_id, about_kind, about_id) values ('90', 'candidate', '90')");
  /* neither a file's people nor the sample's contact are a CRM's */
  await byHand("file-0a1b2c3d-1", FILE_SOURCE);
  await db.query(`insert into crm_contact (crm_id, company_id, raw) values ('sample-c1', 'x', '{"sample": true}')`);
  assert.deepEqual(await live(), { "@file": 1, alpha: 15, nobody: 7 });

  for (const lost of ["people", "clients", "needs"] as const) {
    await copied("beta", listsOf("Beta", 3), lost);
    assert.equal((await live()).alpha, 15, `${lost} could not be read: nobody leaves`);
  }
  assert.deepEqual(await crmsHere(db), ["alpha", "beta", null]);

  await copied("beta", listsOf("Beta", 3));
  assert.deepEqual(await live(), { "@file": 1, beta: 9, nobody: 1 }, "the sample's contact is left to the sample");
  assert.deepEqual(await crmsHere(db), ["beta"]);
});

test("an empty list of a new CRM removes nobody of that kind, and the copy says that yours were kept", async () => {
  for (const [list, empty] of [
    ["people", { people: 5, clients: 0, requests: 0 }],
    ["clients", { people: 0, clients: 5, requests: 0 }],
    ["needs", { people: 0, clients: 0, requests: 5 }]
  ] as const) {
    await copied("alpha", listsOf("Alpha"));
    await copied("beta", { ...listsOf("Beta", 2), [list]: [] });
    assert.deepEqual(await live(), { alpha: 5, beta: 4 }, list);
    assert.deepEqual(await holdOf(db, "beta"), { empty });
    await db.query(`truncate ${COPY_TABLES.join(", ")}`);
  }
});

test("contacts leave with the former CRM's clients, and what was noted with whoever it is about", async () => {
  const former = async () => {
    await byHand("90", null);
    await db.query("insert into crm_company (crm_id, name) values ('90', 'By Hand')");
    await db.query("insert into crm_contact (crm_id, company_id) values ('90', '90')");
    await db.query("insert into crm_opportunity (crm_id) values ('90')");
    await db.query("insert into crm_positioning (crm_id, person_id) values ('90', 'candidate:90')");
    for (const kind of ["candidate", "company", "opportunity"])
      await db.query("insert into crm_action (crm_id, about_kind, about_id) values ($1, $1, '90')", [kind]);
  };
  const here = async () => {
    const { rows }: Rows<{ line: string }> = await db.query(
      `select line from (${LINES.map(
        l => `select '${l.table}' || ${l.table === "crm_action" ? "' ' || about_kind" : "''"} as line, removed_at, raw_of
          from (select *, ${l.raw} ->> 'connector' as raw_of from ${l.table}) t`
      ).join(" union all ")}) x where removed_at is null and raw_of is null order by 1`
    );
    return rows.map(r => r.line.replace("crm_", ""));
  };
  await former();
  await copied("beta", { ...listsOf("Beta", 2), clients: [] });
  assert.deepEqual(await here(), ["action company", "company", "contact"]);
  await db.query(`truncate ${COPY_TABLES.join(", ")}`);
  await former();
  await copied("beta", { people: listsOf("Beta", 2).people });
  assert.deepEqual(await here(), ["action company", "action opportunity", "company", "contact", "opportunity"]);
});

test("the CRM is changed while the last page of its copy is read: that copy ends, and nobody of the CRM in use leaves", async () => {
  await copied("beta", listsOf("Beta", 2));
  const alpha = listsOf("Alpha", 3),
    another: Partial<CrmLists> = {};
  for (const after of [null, another]) {
    let inUse: Partial<CrmLists> | null = {
      listPeople: async () => ({ items: alpha.people }),
      listClients: async () => ({ items: alpha.clients }),
      listNeeds: async () => {
        inUse = after;
        return { items: alpha.needs };
      }
    };
    const copy = createContractCopy({
      db,
      name: "alpha",
      connector: () => inUse,
      onWhole: wholeCopyOf("alpha"),
      log: () => {}
    });
    assert.ok((await copy.start()).started);
    await copy.idle();
    const { last } = await copy.status();
    assert.deepEqual([last?.state, (await live()).beta], ["failed", 6]);
  }
});

test("Copy now for the CRM in use starts at once, although the copy of the former one still waits for a page", async t => {
  await copied("beta", listsOf("Beta", 2));
  const alpha = listsOf("Alpha", 3);
  let answer = () => {},
    asked = () => {};
  const waits = new Promise<void>(res => {
      answer = res;
    }),
    reached = new Promise<void>(res => {
      asked = res;
    });
  t.after(answer);
  const of = (name: string, lists: Lists, listNeeds: CrmLists["listNeeds"]) =>
    createContractCopy({
      db,
      name,
      connector: {
        listPeople: async () => ({ items: lists.people ?? [] }),
        listClients: async () => ({ items: lists.clients ?? [] }),
        listNeeds
      },
      onWhole: wholeCopyOf(name),
      log: () => {}
    });
  const former = of("alpha", alpha, async () => {
    asked();
    await waits;
    return { items: alpha.needs };
  });
  assert.ok((await former.start()).started);
  await reached;
  const now = listsOf("Beta", 2),
    beta = of("beta", now, async () => ({ items: now.needs }));
  const started = await beta.start({ kind: "first", by: "ada@example.com" });
  assert.ok(started.started);
  await beta.idle();
  answer();
  await former.idle();
  assert.equal((await former.status()).last?.state, "stopped");
  const { last } = await beta.status();
  assert.deepEqual([last?.id, last?.kind, last?.state], [started.id, "first", "done"]);
  assert.deepEqual(await live(), { beta: 6 });
});

test("going back to the former CRM gives its people back under the same keys", async () => {
  await copied("alpha", listsOf("Alpha", 2));
  const before = await names();
  await copied("beta", listsOf("Beta", 2));
  assert.deepEqual(await names(), ["candidate:s2-1 Beta Person-1", "candidate:s2-2 Beta Person-2"]);
  await copied("alpha", listsOf("Alpha", 2));
  assert.deepEqual(await names(), before);
});

test("the sample takes nobody of a CRM away", async () => {
  await copied("alpha", listsOf("Alpha", 2));
  await copied(SAMPLE_CONNECTOR, { people: [{ ...listsOf("Sample", 1).people[0], id: "roster-1" }] });
  assert.equal((await live()).alpha, 6);
});

test("a client is found by name in the CRM in use, not in the former one too", async () => {
  await copied("alpha", { ...listsOf("Alpha", 1), clients: [{ id: "4", name: "Brivane", site: null, own: false }] });
  await copied("beta", { ...listsOf("Beta", 1), clients: [{ id: "9", name: "Brivane", site: null, own: false }] });
  assert.equal((await findClient(db, { name: "Brivane" }))?.row?.crmId, "s2-9");
  assert.equal((await findClient(db, { id: "4" }))?.row?.crmId, "4", "a need made before still opens its client");
});
