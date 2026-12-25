/* The check of a file and the add of its people (check.ts, add.ts, routes/v3/import.ts): who is new, who is already here, all or
   nobody, and a copy of a CRM that leaves them alone. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/usecases/import/tests/import.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { csvCell } from "../../../../../public/app/ui/table/rules.ts";
import type { ImportField } from "../../../../../src/contracts/import.ts";
import { createFixtureCrm } from "../../../../connectors/fixtures/crm/index.mjs";
import { createContractCopy } from "../../../crm-copy/contract-copy.ts";
import { readPeople } from "../../../crm-copy/read/people.ts";
import { parsePeople } from "../../../crm-copy/read/requests.ts";
import { readStatus } from "../../../crm-copy/read/status.ts";
import { COPY_TABLES } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/index.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { up as applyDatabaseSteps } from "../../../migrations/runner.ts";
import { ApiError } from "../../../router.ts";
import { routes } from "../../../routes/v3/import.ts";
import { addPeople } from "../add.ts";
import { checkFile } from "../check.ts";

const NAME = `ms_scratch_import_t${process.pid}_${randomBytes(3).toString("hex")}`;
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
  await db.query(`truncate app_state, ${COPY_TABLES.join(", ")}`);
});

const MADE = { file: "people.csv", by: "u-invented" };
const check = async (text: string, columns?: (ImportField | null)[]) => (await checkFile(db, { text, columns })).answer;
/** Checks a file and adds what it says, as the window does. */
async function add(text: string) {
  const { columns, add } = await check(text);
  return addPeople(db, { text, columns: columns.map(c => c.to), expect: add, ...MADE });
}
const lines = async () => (await db.query("select * from crm_person order by id")).rows;
/** Someone of a CRM, in the copy. */
const inCrm = (id: string, row: { name: string; mail?: string; link?: string; company?: string; connector?: string }) =>
  db.query(
    `insert into crm_person (id, kind, crm_id, first_name, name_search, emails, linkedin_url, raw_list)
     values ('candidate:' || $1, 'candidate', $1, $2, lower($2), $3::jsonb, $4, $5::jsonb)`,
    [
      id,
      row.name,
      JSON.stringify(row.mail ? [row.mail] : []),
      row.link ?? null,
      JSON.stringify({
        connector: row.connector ?? "fixture",
        positions: [{ title: "", company: row.company ?? null }]
      })
    ]
  );

const FILE = `Nom;Prénom;Courriel;LinkedIn;Poste;Société;Ville;Téléphone;Compétences;Désabonné;Date de naissance
Drovanek;Maëlis;Maelis@Example.com;https://fr.linkedin.com/in/Ma%C3%ABlis-D/;Chef de projet;Orvane SA;Lyon;'+33 1 00 00 00 00;Planning, Achats;oui;2000-01-01
Vantreck;Ysolde;;;;;;;;non;
`;

test("a French file: every value goes to its place, and a birth date nowhere", async () => {
  const { columns, ...figures } = await check(FILE);
  assert.deepEqual(figures, { add: 2, here: { n: 0, first: [] }, optOuts: 0, unread: { n: 0, first: [] } });
  assert.deepEqual(columns[0], { at: 0, heading: "Nom", sample: "Drovanek", to: "lastName" });
  assert.deepEqual(columns[10], { at: 10, heading: "Date de naissance", sample: "", to: null, protected: true });
  assert.deepEqual(await lines(), [], "a check adds nobody");

  const said = await add(FILE);
  assert.ok("done" in said);
  const [one, two] = await lines(),
    { id } = said.done;
  assert.deepEqual(said.done, { id, added: 2, optOuts: 0 });
  assert.match(id, /^[0-9a-f]{8}$/);
  assert.deepEqual(
    {
      id: one.id,
      first: one.firstName,
      last: one.lastName,
      title: one.title,
      town: one.town,
      emails: one.emails,
      phones: one.phones,
      link: one.linkedinUrl,
      skills: one.skills,
      noEmail: one.noEmail,
      doNotContact: one.doNotContact,
      raw: one.rawList
    },
    {
      id: `candidate:file-${id}-2`,
      first: "Maëlis",
      last: "Drovanek",
      title: "Chef de projet",
      town: "Lyon",
      emails: ["maelis@example.com"],
      phones: ["+33 1 00 00 00 00"],
      link: "https://www.linkedin.com/in/ma%C3%ABlis-d",
      skills: "Planning, Achats",
      noEmail: true,
      doNotContact: false,
      raw: {
        connector: "@file",
        import: id,
        line: 2,
        name: "Maëlis Drovanek",
        positions: [{ title: "Chef de projet", company: "Orvane SA", from: null, to: null }],
        history: []
      }
    }
  );
  assert.equal(two.noEmail, false);
  assert.ok(!JSON.stringify(await lines()).includes("2000-01-01"), "the birth date is stored nowhere");
  const found = await readPeople(db, parsePeople({ q: "maelis achats" }));
  assert.deepEqual(
    found.people.map(p => p.id),
    [one.id],
    "and the search finds them"
  );
});

test("an empty cell says nothing of e-mail, a known no is a no, and anything else is an opt-out", async () => {
  const cells = {
    out: ["TRUE", "VRAI", "WAAR", "WAHR", "Sí", "x", "Désabonné", "Opt-out", "2026-01-02", "ask first"],
    not: ["FALSE", "0", "No", "n", "non", "Nee", "nein", "FAUX", "falsch", "onwaar", "falso", "Subscribed"],
    unsaid: ["", " "]
  };
  const of = Object.entries(cells).flatMap(([says, values]) => values.map(value => ({ says, value })));
  await add(`Nom,Désabonné\n${of.map(({ value }, i) => `Person ${i},${value}`).join("\n")}\n`);
  const said = new Map((await lines()).map(p => [p.lastName, p.noEmail]));
  const means: { [says: string]: boolean | null } = { out: true, not: false, unsaid: null };
  for (const [i, { says, value }] of of.entries()) assert.equal(said.get(String(i)), means[says], value);
});

test("someone on two lines opted out when either line says so, whichever comes first", async () => {
  for (const [one, two] of [
    ["", "yes"],
    ["no", "yes"],
    ["yes", "no"],
    ["yes", ""]
  ]) {
    await db.query("truncate crm_person");
    await add(`Name,Email,Unsubscribed\nAnn Oru,ann@example.com,${one}\nA. Oru,ANN@example.com,${two}\n`);
    assert.deepEqual(
      (await lines()).map(p => p.noEmail),
      [true],
      `${one} then ${two}`
    );
  }
  await db.query("truncate crm_person");
  await add("Name,Email,Unsubscribed\nAnn Oru,ann@example.com,\nAnn Oru,ann@example.com,no\n");
  assert.deepEqual((await lines())[0].noEmail, null);
});

test("a column that may be an opt-out is told apart", async () => {
  const { columns } = await check("Name,Mailing,Mailing 2,Car,Email\nAnn Oru,oui,maybe,oui,ann@example.com\n");
  assert.deepEqual(
    columns.map(c => c.aboutMail),
    [undefined, true, undefined, undefined, undefined]
  );
  const [, mailing] = (await check("Name,Mailing\nBo Lim,oui\n", ["name", "noEmail"])).columns;
  assert.equal(mailing.aboutMail, undefined, "it goes somewhere");
});

test("the same file twice adds nobody, whatever its lines hold", async () => {
  const file = `Name,Email,LinkedIn,Company
Ann Oru,ann@example.com,,
Bo Lim,,linkedin.com/in/bo-lîm,
"Vo, Cy",,,Orvane B.V.
Di Fa,,,
Élodie,,,
`;
  const said = await add(file);
  assert.ok("done" in said && said.done.added === 5);
  const again = await check(file);
  assert.equal(again.add, 0);
  assert.deepEqual(again.here, {
    n: 5,
    first: [
      { name: "Ann Oru", by: "email" },
      { name: "Bo Lim", by: "linkedin" },
      { name: "Cy Vo", by: "name" },
      { name: "Di Fa", by: "name" },
      { name: "Élodie", by: "name" }
    ]
  });
});

test("someone of the CRM is already here by e-mail, by LinkedIn, or by name and company when the line has neither", async () => {
  await inCrm("c1", { name: "Ann Oru", mail: " Ann@Example.com" });
  await inCrm("c2", { name: "Bo Lim", link: "http://be.LinkedIn.com/in/Bo-L%C3%AEm?trk=x" });
  await inCrm("c3", { name: "Cy Vo", company: "ORVANE NV" });
  await inCrm("c4", { name: "Di Fa" });
  await db.query(
    `insert into crm_person (id, kind, crm_id, name_search, raw_technical) values ('resource:7', 'resource', '7', 'ed ro',
      '{"attributes":{"references":[{"title":"Buyer","company":"Orvane"}]}}')`
  );
  const { add, here } = await check(`Name,Email,LinkedIn,Company
Someone Else,ann@example.com,,
Bo Lim,,https://www.linkedin.com/in/bo-lîm/en,
Vo Cy,,,Orvane
Cy Vo,,,Another
Cy Vo,cy@example.com,,Orvane
Di Fa,,,
Ed Ro,,,Orvane
`);
  assert.deepEqual(here.first, [
    { name: "Someone Else", by: "email" },
    { name: "Bo Lim", by: "linkedin" },
    { name: "Vo Cy", by: "name" },
    { name: "Ed Ro", by: "name" }
  ]);
  assert.equal(add, 3, "another company, an address of their own, and a name alone make someone new");
});

test("someone removed from the CRM is not here, and the app's own people are", async () => {
  await inCrm("c1", { name: "Ann Oru", mail: "ann@example.com" });
  await db.query("update crm_person set removed_at = now()");
  const own = {
    added: [
      { id: "a1", name: "Bo Lim", contact: { workEmail: "bo@example.com" } },
      { id: "a2", name: "Cy Vo", linkedin: "https://www.linkedin.com/in/cy-vo" },
      { id: "a3", name: "Di Fa", positions: [{ company: "Orvane" }] },
      { id: "a4", name: "Ed Ro", email: "ed@example.com" }
    ],
    removed: { a4: true }
  };
  await db.query("insert into app_state (key, value) values ('ui.people', $1::jsonb)", [JSON.stringify(own)]);
  const { add, here } = await check(`Name,Email,LinkedIn,Company
Ann Oru,ann@example.com,,
Bo Lim,bo@example.com,,
Cy Vo,,linkedin.com/in/cy-vo,
Di Fa,,,Orvane
Ed Ro,ed@example.com,,
`);
  assert.deepEqual(
    here.first.map(h => h.by),
    ["email", "linkedin", "name"]
  );
  assert.equal(add, 2);
});

test("each line that cannot be read says why, the first of two same lines stays, and a list names 50", async () => {
  const { add, unread, here } = await check(`First name,Last name,Email
Ann,Oru,ann@example.com
,,nobody@example.com
A.,Oru,ANN@example.com
Bo,Lim,none,more
"Cy,Vo,
Di,,not an address
`);
  assert.deepEqual(unread, {
    n: 4,
    first: [
      { line: 3, why: "no-name" },
      { line: 4, why: "twice" },
      { line: 5, why: "broken" },
      { line: 6, why: "broken" }
    ]
  });
  assert.equal(add, 2, "a value that is no address is left out, and the person is not");
  assert.equal(here.n, 0);
  const many = await check(`Name,Email\n${"x,x@example.com\n".repeat(80)}`);
  assert.deepEqual([many.add, many.unread.n, many.unread.first.length], [1, 79, 50]);
});

test('a word in the LinkedIn column is no address: two people who say "yes" are two', async () => {
  assert.equal((await check("Name,LinkedIn\nAnn Oru,yes\nBo Lim,yes\n")).add, 2);
  assert.equal((await check("Name,LinkedIn\nAnn Oru,https://example.com/x\nBo Lim,javascript:alert(1)\n")).add, 2);
});

test("a column can go elsewhere, and a protected one cannot, whoever asks", async () => {
  const file = "Name,Nickname,Gender\nAnn Oru,Ace,x\n";
  const { columns } = await check(file, ["name", "title", "skills"]);
  assert.deepEqual(
    columns.map(c => c.to),
    ["name", "title", null]
  );
  await addPeople(db, { text: file, columns: ["name", "title", "skills"], expect: 1, ...MADE });
  const [p] = await lines();
  assert.deepEqual([p.title, p.skills], ["Ace", null]);
  assert.equal((await check(file, [null, null, null])).unread.n, 1, "with no column for the name, nobody has one");
});

test("U+0000, half a sign and a formula do not stop an import, and an export stays safe", async () => {
  const file = `Name,Job title,Company\nAnn\u0000 Oru,=cmd|'/c calc'!A0,"Two\nlines"\nBo \ud83d Lim,'=SUM(1),__proto__\nCy ${"v".repeat(900)},,\n`;
  const said = await add(file);
  assert.ok("done" in said && said.done.added === 3);
  const [a, b, c] = await lines();
  assert.deepEqual([a.firstName, a.lastName, a.title], ["Ann", "Oru", "=cmd|'/c calc'!A0"]);
  assert.equal(csvCell(String(a.title)), `"'=cmd|'/c calc'!A0"`);
  assert.deepEqual([b.firstName, b.lastName, b.title], ["Bo", "Lim", "=SUM(1)"]);
  assert.equal(String(c.lastName).length + 3, 200);
});

test("another number than the one on the button adds nobody and gives the new figures", async () => {
  const text = "Name,Email\nAnn Oru,ann@example.com\nBo Lim,bo@example.com\n",
    columns: ImportField[] = ["name", "email"];
  await inCrm("c1", { name: "Ann Oru", mail: "ann@example.com" });
  const said = await addPeople(db, { text, columns, expect: 2, ...MADE });
  assert.ok("changed" in said);
  assert.deepEqual([said.changed.add, said.changed.here.n], [1, 1]);
  assert.equal((await lines()).length, 1);
});

test("two imports of the same file at once: one adds everybody, the other nobody", async () => {
  const text = `Name\n${Array.from({ length: 300 }, (_, i) => `Person ${i}`).join("\n")}\n`,
    one = () => addPeople(db, { text, columns: ["name"], expect: 300, ...MADE });
  const said = await Promise.all([one(), one()]);
  assert.deepEqual(said.map(s => ("done" in s ? s.done.added : s.changed.add)).sort(), [0, 300]);
  assert.equal((await lines()).length, 300);
});

test("one line that cannot be written: nobody is added", async () => {
  await db.query("alter table crm_person add constraint only_short check (length(title) < 100)");
  try {
    await assert.rejects(add(`Name,Title\nAnn Oru,Buyer\nBo Lim,${"x".repeat(200)}\n`));
    assert.deepEqual(await lines(), []);
  } finally {
    await db.query("alter table crm_person drop constraint only_short");
  }
});

test("a copy after an import, whole or much shorter, leaves the imported lines alone and does not count them", async () => {
  const people = Array.from({ length: 30 }, (_, i) => ({
    id: `f${i}`,
    name: `Person ${i}`,
    email: `p${i}@example.com`
  }));
  const shape = { headline: null, location: null, skills: [], positions: [], history: [] };
  const crm = createFixtureCrm({ people: people.map(p => ({ ...shape, ...p })), pageSize: 20 });
  const copy = createContractCopy({ db, name: "fixture", connector: crm.connector, log: () => {} });
  const copied = async () => {
    await copy.start({ kind: "manual" });
    await copy.idle();
    return (await copy.status()).counts.people;
  };
  const file = async () =>
    (await db.query("select * from crm_person where raw_list ->> 'connector' = '@file' order by id")).rows;

  await add("Name,Email\nAnn Oru,ann@example.com\nBo Lim,bo@example.com\n");
  const was = await file();
  assert.equal(was.length, 2);
  assert.equal(await copied(), 30);
  assert.deepEqual(await file(), was, "after a whole copy");
  crm.held.people.splice(3);
  assert.equal(await copied(), 30, "27 fewer wait");
  assert.deepEqual(await file(), was, "after a much shorter one");
  crm.held.people.splice(0);
  await copied();
  assert.deepEqual(await file(), was, "after an empty one");
});

test("the filter on a file lists its people alone, with their own total, and the CRM's without them", async () => {
  for (const n of ["1", "2", "3"]) await inCrm(n, { name: `Crm Person ${n}` });
  /* a copy that ended: the figures of a list with no filter are kept from here on */
  await db.query(
    "insert into crm_sync_run (id, kind, state, started_at, ended_at, heartbeat_at) values ('11111111-1111-4111-8111-111111111111', 'manual', 'done', now(), now(), now())"
  );
  await add("Name,Email\nAnn Oru,ann@example.com\nBo Lim,bo@example.com\n");
  const list = async (body: object) => {
    const { total, people } = await readPeople(db, parsePeople({ sort: "name", ...body }));
    return [total, people.map(p => ("fromFile" in p ? p.fromFile : null))];
  };
  const FILE_AND_CRM = [5, [true, true, false, false, false]];
  assert.deepEqual(await list({}), FILE_AND_CRM);
  assert.deepEqual(await list({ sources: ["file"] }), [2, [true, true]], "not the total of everybody");
  assert.deepEqual(await list({ sources: ["crm"] }), [3, [false, false, false]]);
  assert.deepEqual(await list({ sources: ["crm", "file"] }), FILE_AND_CRM);
  assert.throws(() => parsePeople({ sources: ["elsewhere"] }));
  const { counts } = await readStatus(db);
  assert.deepEqual([counts.candidate, counts.file], [5, 2]);
});

test("a file that cannot be imported says so in words, and 20,000 lines are checked in time", async () => {
  await assert.rejects(check(""), { message: "This file is empty." });
  await assert.rejects(check("Name,Email\n\n"), { message: "This file is empty." });
  const file = (n: number) =>
    `Name,Email,LinkedIn,Company\n${Array.from({ length: n }, (_, i) => `Person ${i},${i % 3 ? `p${i}@example.com` : ""},${i % 3 === 1 ? `linkedin.com/in/p${i}` : ""},Orvane ${i}`).join("\n")}\n`;
  await assert.rejects(check(file(20_001)), { message: "This file is over 20,000 lines." });
  await assert.rejects(check(`Name\n${"x".repeat(5 * 1024 * 1024)}`), { message: "This file is over 5 MB." });
  await assert.rejects(check(`Name${",x".repeat(500)}\nAnn`), { message: "This file has over 500 columns." });
  const full = file(20_000);
  assert.equal(("done" in (await add(full)) && (await lines()).length) || 0, 20_000);
  const t = performance.now();
  assert.equal((await check(full)).here.n, 20_000);
  assert.ok(performance.now() - t < 5000, `${Math.round(performance.now() - t)} ms`);
});

/** What a route answers to someone, as { status, body }. */
async function call(path: string, body: unknown, headers: { [name: string]: string }) {
  const req = Object.assign(new IncomingMessage(new Socket()), { method: "POST", headers }),
    route = routes.find(r => r.path === `/api/v3/import${path}`),
    said: { status: number; body: unknown } = { status: 200, body: null };
  assert.ok(route && "bodyLimit" in route && Number(route.bodyLimit) > 5 * 1024 * 1024);
  try {
    const answer = await route.handler({
      req,
      res: new ServerResponse(req),
      url: new URL(`http://x${route.path}`),
      requestId: "t",
      twin: false,
      db,
      params: {},
      query: new URLSearchParams(),
      readJson: async () => body,
      json: (status, answer) => void Object.assign(said, { status, body: answer }),
      fail: (code, message, field = null) => {
        throw new ApiError(code, message, field);
      }
    });
    if (answer) said.body = answer;
  } catch (e) {
    assert.ok(e instanceof ApiError, String(e));
    return { status: e.code, body: e.message };
  }
  return said;
}

test("the routes: a signed-in person only, one log line with no name, and a new figure is 409", async () => {
  const someone = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" },
    text = "Name\nAnn Oru\nBo Lim\n",
    body = { text, columns: ["name"], expect: 2, file: "people.csv" };
  const others: { [name: string]: string }[] = [{}, { "x-vibe-auth-via": "app-token" }];
  for (const headers of others)
    for (const path of ["", "/check"]) assert.equal((await call(path, body, headers)).status, "unauthenticated");
  assert.deepEqual(await call("/check", { text: "" }, someone), { status: "invalid", body: "This file is empty." });
  assert.equal((await call("", { ...body, columns: ["name", "name"] }, someone)).status, "invalid");
  assert.equal((await call("", { text, columns: ["name"] }, someone)).status, "invalid", "a figure is needed");

  const printed: string[] = [],
    log = console.log;
  console.log = (...words) => void printed.push(words.join(" "));
  try {
    assert.equal((await call("", { ...body, expect: 3 }, someone)).status, 409);
    assert.deepEqual(await lines(), []);
    assert.equal((await call("", body, someone)).status, 200);
  } finally {
    console.log = log;
  }
  assert.equal((await lines()).length, 2);
  const said = printed.filter(l => l.startsWith("[import]"));
  assert.match(
    said.join("\n"),
    /^\[import\] req=t user=u-invented import=[0-9a-f]{8} added=2 here=0 opt-outs=0 unread=0$/
  );
  assert.ok(!printed.some(l => l.includes("Oru")));
});
