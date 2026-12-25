/* The undo of an import (undo.ts), which deletes people, and the opt-outs a file tells of people already here (add.ts): who goes, who
   stays, and that nothing is touched when it cannot be told. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/usecases/import/tests/undo.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createFixtureCrm } from "../../../../connectors/fixtures/crm/index.mjs";
import { createContractCopy } from "../../../crm-copy/contract-copy.ts";
import { decidePair, checkPeople } from "../../../crm-copy/doubles.ts";
import { readMarks } from "../../../crm-copy/read/marks.ts";
import { readPeople } from "../../../crm-copy/read/people.ts";
import { parsePeople } from "../../../crm-copy/read/requests.ts";
import { COPY_TABLES } from "../../../crm-copy/schema.ts";
import { getDoc, putDoc, scratchDatabase } from "../../../schedule/tests/_scratch.ts";
import { OPTED_OUT, OPTED_OUT_IN_FILE, noEmail, whyNoEmail } from "../../outreach/no-email.ts";
import { addPeople } from "../add.ts";
import { checkFile } from "../check.ts";
import { lastImport, undoImport } from "../undo.ts";

let s: Awaited<ReturnType<typeof scratchDatabase>>;
const db = () => s.db;
before(async () => {
  s = await scratchDatabase();
});
after(() => s?.drop());
beforeEach(() => db().query(`truncate ${COPY_TABLES.join(", ")}, app_state, file_opt_out, thread, person, message`));

const NOW = new Date("2026-12-25T12:00:00Z");
const HOUR = 3_600_000;
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);
const ME = { by: "u-me", admin: false, now: NOW };
const NOT_CLEAR = /is not in its shape/;

/** Checks a file and adds what it says, as the window does. */
async function add(text: string, { by = ME.by, now = NOW, file = "people.csv" } = {}) {
  const { answer } = await checkFile(db(), { text });
  const said = await addPeople(db(), {
    text,
    columns: answer.columns.map(c => c.to),
    expect: answer.add,
    file,
    by,
    now
  });
  assert.ok("done" in said, "the file was added");
  return said.done;
}
const many = (n: number, mark = "p") =>
  `Name,Email\n${Array.from({ length: n }, (_, i) => `Person ${mark}${i},${mark}${i}@example.com`).join("\n")}\n`;
/** the key of the person on a line of an import; the headings are line 1 */
const key = (id: string, line: number) => `candidate:file-${id}-${line}`;
const table = async (name: string, order = "1") =>
  (await db().query<{ [column: string]: unknown }>(`select * from ${name} order by ${order}`)).rows;
const people = async () => (await table("crm_person", "id")).map(r => String(r.id));
const inner = async (doc: string) => (await getDoc(db(), doc))?.value.d;
const put = (doc: string, d: object) => putDoc(db(), doc, { v: 1, d });

const line = (
  id: string,
  connector: string | null,
  more: { mail?: string; noEmail?: boolean; imported?: string } = {}
) =>
  db().query(
    `insert into crm_person (id, kind, crm_id, first_name, name_search, emails, no_email, raw_list)
     values ('candidate:' || $1, 'candidate', $1, 'Ann', 'ann', $2::jsonb, $3, jsonb_strip_nulls(jsonb_build_object('connector', $4::text, 'import', $5::text)))`,
    [id, JSON.stringify(more.mail ? [more.mail] : []), more.noEmail ?? null, connector, more.imported ?? null]
  );

test("only the lines of this import go: another import, a CRM, the built-in copy and the sample keep theirs", async () => {
  await line("1", "invented");
  await line("2", null);
  await line("3", "sample");
  const other = await add(many(2, "other"));
  const mine = await add(many(3));
  /* a CRM's own record with a field that reads as this import is not a line of a file */
  await line("4", "invented", { imported: mine.id });
  const was = (await table("crm_person", "id")).filter(r => !String(r.id).includes(mine.id));
  assert.deepEqual(await undoImport(db(), { ...ME, id: mine.id }), { removed: 3, stay: 0, left: [] });
  assert.deepEqual(await table("crm_person", "id"), was, "row for row");
  assert.equal((await lastImport(db(), ME))?.id, other.id);
});

test("240 added: those in a need, a conversation or a sequence stay, someone only opened goes", async () => {
  const { id } = await add(many(240)),
    [needed, talked, enrolled, written, opened, merged] = [2, 3, 4, 5, 6, 7].map(n => key(id, n));
  const page = (who: string) => ({ id: who, name: "Person", bo: { id: who } });
  await put("data", {
    people: [page(needed), page(opened), { id: "pdl-9", name: "Found", bo: { id: merged } }, { id: "pdl-10" }, null],
    need: { a: 1 }
  });
  await put("ui.people", { w: 400, added: [page(needed), page(opened), { id: "typed-1", name: "Typed" }] });
  await put("x.needs", [
    { people: [], added: [{ id: needed }] },
    { people: [`bo:${opened}`], gone: [`bo:${opened}`] }
  ]);
  await put("x.inbox", { c: { t1: { who: `bo:${talked}` } } });
  await put("x.sequences", { list: [], enrolled: { s1: [enrolled] }, runs: { s1: { [written]: { steps: {} } } } });
  const kept = new Map((await table("crm_person", "id")).map(r => [r.id, r]));

  const { left, ...figures } = await undoImport(db(), { ...ME, id });
  assert.deepEqual(figures, { removed: 236, stay: 4 });
  const stay = [needed, talked, enrolled, written].sort();
  assert.deepEqual(
    await table("crm_person", "id"),
    stay.map(k => kept.get(k)),
    "who stays is as they were"
  );
  assert.deepEqual(left.sort(), [opened, merged].sort(), "the pages are told whom to let go");
  assert.deepEqual(await inner("data"), {
    people: [page(needed), { id: "pdl-9", name: "Found" }, { id: "pdl-10" }, null],
    need: { a: 1 }
  });
  assert.deepEqual(await inner("ui.people"), { w: 400, added: [page(needed), { id: "typed-1", name: "Typed" }] });
  assert.equal(await lastImport(db(), ME), null, "done once");
});

test("someone a recruiter made one with a person of a need stays, and no link leads to one who goes", async () => {
  const { id } = await add(
    "Name,LinkedIn,Company\nAnn Oru,linkedin.com/in/ann-oru,Orvane\nBo Lim,linkedin.com/in/bo-lim,Orvane\nCy Vo,,Orvane\n"
  );
  /* the search for duplicates reads an employer from the full record */
  await db().query(
    `update crm_person set raw_technical = '{"attributes":{"references":[{"title":"Buyer","company":"Orvane"}]}}' where id = $1`,
    [key(id, 4)]
  );
  const check = await checkPeople(db(), [
    { ref: "pdl-1", name: "Cy Vo", linkedin: null, mails: [], employer: "Orvane" },
    { ref: "pdl-2", name: "Bo Lim", linkedin: "https://www.linkedin.com/in/bo-lim", mails: [], employer: null }
  ]);
  assert.deepEqual([check.linked, check.doubtful], [1, 1]);
  const [pair] = await db()
    .query<{ value: { copy: string }; key: string }>(
      "select key, value from app_state where left(key, 22) = '@server/crm-doubles.p.'"
    )
    .then(r => r.rows);
  await decidePair(db(), `${pair.value.copy}~${pair.key.slice(22, 46)}`, "same", "u-me");
  await put("x.needs", [{ people: ["id:pdl-1"] }]);
  const said = await undoImport(db(), { ...ME, id });
  assert.deepEqual([said.removed, said.stay], [2, 1]);
  assert.deepEqual(await people(), [key(id, 4)]);
  const { rows } = await db().query("select 1 from app_state where value ->> 'copy' = $1", [key(id, 3)]);
  assert.equal(rows.length, 0, "no link leads to a line that is gone");
});

test("when it cannot tell who is in use, nobody goes, and the undo is still there", async () => {
  const { id } = await add(many(3)),
    was = await table("crm_person", "id");
  await put("x.needs", { not: "a list" });
  await assert.rejects(undoImport(db(), { ...ME, id }), NOT_CLEAR);
  assert.deepEqual(await table("crm_person", "id"), was);
  assert.equal((await lastImport(db(), ME))?.id, id);
  await put("x.needs", [{ people: [`bo:${key(id, 2)}`] }]);
  assert.deepEqual(await undoImport(db(), { ...ME, id }), { removed: 2, stay: 1, left: [] });
});

test("a need saved while the undo runs is waited for, or waits: nobody in it goes", async () => {
  const { id } = await add(many(2));
  await put("x.needs", []);
  let undone: Promise<unknown> = Promise.resolve();
  await db().transaction(async tx => {
    await tx.query("select 1 from app_state where key = 'x.needs' for update");
    undone = undoImport(db(), { ...ME, id });
    await new Promise(r => setTimeout(r, 200));
    await tx.query("update app_state set value = $1::jsonb where key = 'x.needs'", [
      JSON.stringify({ v: 1, d: [{ people: [`bo:${key(id, 3)}`] }] })
    ]);
  });
  await undone;
  assert.deepEqual(await people(), [key(id, 3)]);
});

test("for a day, by who made it or an administrator; and two presses undo once", async () => {
  const { id } = await add(many(2));
  const other = { by: "u-other", admin: false, now: NOW },
    boss = { ...other, admin: true };
  assert.deepEqual(await lastImport(db(), ME), { id, file: "people.csv", added: 2, optOuts: 0 });
  assert.equal(await lastImport(db(), other), null);
  await assert.rejects(undoImport(db(), { ...other, id }), { code: "forbidden" });
  assert.equal(await lastImport(db(), { ...ME, now: later(24) }), null);
  await assert.rejects(undoImport(db(), { ...ME, id, now: later(24) }), { code: "not-found" });
  await assert.rejects(undoImport(db(), { ...boss, id: "00000000" }), { code: "not-found" });
  assert.equal((await people()).length, 2);
  assert.equal((await lastImport(db(), { ...boss, now: later(23) }))?.id, id);
  const both = await Promise.allSettled([1, 2].map(() => undoImport(db(), { ...boss, id, now: later(23) })));
  assert.deepEqual(both.map(r => r.status).sort(), ["fulfilled", "rejected"]);
  assert.deepEqual(await people(), []);
});

test("a row of imports that does not read removes nobody", async () => {
  const { id } = await add(many(2));
  await putDoc(db(), "@server/imports", { [id]: { file: 1 } });
  assert.equal(await lastImport(db(), ME), null);
  await assert.rejects(undoImport(db(), { ...ME, id }), { code: "not-found" });
  assert.equal((await people()).length, 2);
});

/* ---- "No e-mail" in a file, of someone already here ---- */

const NOBODY = { crmId: null, handle: null, mails: [] };
const mark = async (id: string) => (await readMarks(db(), [id])).marks[id];

test("someone of the CRM: the mark shows, e-mail stops, a copy that says otherwise leaves it, the undo takes it away", async () => {
  const crm = createFixtureCrm({
    people: [
      {
        id: "7",
        name: "Ann Oru",
        email: "ann@example.com",
        headline: null,
        location: null,
        skills: [],
        positions: [],
        history: [],
        noEmail: false
      }
    ],
    pageSize: 20
  });
  const copy = createContractCopy({ db: db(), name: "fixture", connector: crm.connector, log: () => {} });
  const copied = async () => {
    await copy.start({ kind: "manual" });
    await copy.idle();
  };
  await copied();
  const [{ id }] = await db()
    .query<{ id: string }>("select id from crm_person")
    .then(r => r.rows);
  const before = await table("crm_person", "id");

  const text = "Name,Email,No e-mail\nA. Oru,ANN@example.com,oui\nBo Lim,bo@example.com,\n";
  const { answer } = await checkFile(db(), { text });
  assert.deepEqual([answer.add, answer.here.n, answer.optOuts], [1, 1, 1]);
  const done = await add(text);
  assert.deepEqual([done.added, done.optOuts], [1, 1]);
  assert.deepEqual(
    (await table("crm_person", "id")).filter(r => r.id === id),
    before,
    "nothing else about them changed"
  );

  const holds = async (when: string) => {
    assert.deepEqual(await mark(id), { doNotContact: false, noEmail: true, optOutFile: true, noCalls: false }, when);
    const { people } = await readPeople(db(), parsePeople({ ids: [id] }));
    assert.deepEqual(
      people.map(p => ("noEmail" in p ? p.noEmail : null)),
      [true],
      when
    );
    assert.equal(await whyNoEmail(db(), { ...NOBODY, crmId: id }), OPTED_OUT_IN_FILE, when);
    assert.equal(await noEmail(db(), { ...NOBODY, mails: ["Ann@Example.com"] }), true, when);
  };
  await holds("after the import");
  await copied();
  assert.equal((await table("crm_person", "id")).find(r => r.id === id)?.noEmail, false, "the CRM says they did not");
  await holds("after the next copy");
  assert.equal((await checkFile(db(), { text })).answer.optOuts, 0, "it is known now");

  await undoImport(db(), { ...ME, id: done.id });
  assert.equal(await mark(id), undefined);
  assert.equal(await noEmail(db(), { crmId: id, handle: null, mails: ["ann@example.com"] }), false);
  assert.deepEqual(await table("file_opt_out"), []);
});

test("someone a search found, in no CRM: by the id of the page, their handle, and an address the file does not have", async () => {
  await put("ui.people", {
    added: [
      {
        id: "pdl-5",
        name: "José Ruiz",
        linkedin: "https://www.linkedin.com/in/josé-ruiz",
        contact: { workEmail: "Jose@Example.com", personalEmails: ["home@example.com"] }
      },
      { id: "pdl-6", name: "Eva Lund", positions: [{ company: "Orvane" }] }
    ]
  });
  const was = await getDoc(db(), "ui.people");
  const { id, ...done } = await add(
    "Name,Email,Company,Opt-out\nJose,jose@example.com,,2026-01-02\nEva Lund,,Orvane,x\n"
  );
  assert.deepEqual(done, { added: 0, optOuts: 2 }, "a file that only tells opt-outs is an import too");
  assert.deepEqual((await readMarks(db(), [])).inFile, ["pdl-5", "pdl-6"]);
  for (const who of [
    { id: "pdl-5" },
    { id: "pdl-6" },
    { handle: "josé-ruiz" },
    { mails: ["home@example.com"] },
    { mails: [" JOSE@example.com"] }
  ])
    assert.equal(await whyNoEmail(db(), { ...NOBODY, ...who }), OPTED_OUT_IN_FILE, JSON.stringify(who));
  assert.equal(await whyNoEmail(db(), { ...NOBODY, id: "pdl-7", handle: "jose", mails: ["eva@example.com"] }), null);
  assert.deepEqual(await undoImport(db(), { ...ME, id }), { removed: 0, stay: 0, left: [] });
  assert.equal(await noEmail(db(), { ...NOBODY, id: "pdl-5", handle: "josé-ruiz" }), false);
  assert.deepEqual(await getDoc(db(), "ui.people"), was, "and they are still here");
});

test("two files say it: the undo of one leaves the other's word, and the CRM's own is never touched", async () => {
  await line("1", "invented", { mail: "ann@example.com" });
  await line("2", "invented", { mail: "bo@example.com", noEmail: true });
  const text = "Name,Email,Unsubscribed\nAnn,ann@example.com,yes\nBo,bo@example.com,yes\n";
  const first = await add(text);
  assert.equal(first.optOuts, 1, "the CRM had told the other one");
  const second = await add(`${text}Cy Vo,cy@example.com,no\n`);
  await undoImport(db(), { ...ME, id: first.id });
  assert.equal((await mark("candidate:1")).noEmail, true);
  await undoImport(db(), { ...ME, id: second.id });
  assert.equal(await mark("candidate:1"), undefined);
  assert.equal(await whyNoEmail(db(), { ...NOBODY, mails: ["bo@example.com"] }), OPTED_OUT);
  assert.equal((await mark("candidate:2")).optOutFile, false);
});

test("the opt-out outlives the line of the copy: their addresses keep it once the CRM's line is erased", async () => {
  await line("1", "invented", { mail: "ann@example.com" });
  await db().query(
    `update crm_person set emails = '["ann@example.com", "ann.home@example.com"]', linkedin_url = 'https://www.linkedin.com/in/ann-oru'`
  );
  await add("Name,Email,Unsubscribed\nAnn,ann@example.com,yes\n");
  await db().query("delete from crm_person");
  assert.equal(await noEmail(db(), { ...NOBODY, mails: ["ann.home@example.com"] }), true);
  assert.equal(await noEmail(db(), { ...NOBODY, handle: "ann-oru" }), true);
});

test("a file with nobody to add and no opt-out to tell adds nothing and leaves nothing to undo", async () => {
  await line("1", "invented", { mail: "ann@example.com" });
  const said = await addPeople(db(), {
    text: "Name,Email\nAnn,ann@example.com\n",
    columns: ["name", "email"],
    expect: 0,
    file: "people.csv",
    ...ME
  });
  assert.ok("changed" in said);
  assert.equal(await lastImport(db(), ME), null);
});
