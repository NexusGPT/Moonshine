// node --test person.test.ts : GET /api/v3/copy/person?id= on the world of 25,000 invented people.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { captureConsole } from "../../tests/scratch-db.ts";
import { PLANT } from "../../tests/fake-crm.ts";
import { POSITIONING_REASON } from "../../../../../src/contracts/crm-connector.ts";
import { enterWorld, WORLD } from "./_world.ts";
import { call, BASE, assertShape, allKeys, textOf, refused, SHAPES } from "./_call.ts";
import { withRequestScope, statementCount } from "../../../db/index.ts";
import * as personRead from "../person.ts";

const plainText = v => (personRead.plainText ? personRead.plainText(v) : assert.fail("person.ts has no plainText"));
/** Statements of one GET /copy/person on commit 67ca29f, measured by R5 on that commit (route checks included). */
const STATEMENTS_67CA29F: { [id: string]: number } = {
  "candidate:990001": 4,
  "candidate:990004": 3,
  "candidate:777": 4
};

const cap = captureConsole();
let world: Awaited<ReturnType<typeof enterWorld>>;
let db: import("../../schema.ts").Database;
before(async () => {
  world = await enterWorld();
  db = world.db;
  process.env.CRM_MODE = "real";
});
after(async () => {
  cap.restore();
  delete process.env.CRM_MODE;
  if (world) await world.leave();
});
const person = id => call(db, "GET", `${BASE}/person`, { query: `id=${encodeURIComponent(id)}` });

test("5 one person: the keys of the shapes file, the stored fields, the mails and phones the panel needs", async () => {
  const a = await person("candidate:777");
  assertShape(assert, a, "personAnswer");
  assertShape(assert, a.person, "person", "person");
  const p = a.person;
  assert.deepEqual(
    [a.mode, a.available, p.id, p.kind, p.name, p.crmNumber],
    ["real", true, "candidate:777", "candidate", `${PLANT.nameFirst} ${PLANT.nameLast}`, "777"]
  );
  assert.ok(p.emails.includes(`pc777@${PLANT.mailDomain}`) && p.phones.length > 0);
  assert.ok(
    p.skills.includes(PLANT.skillWord) &&
      p.summary.includes("invented summary") &&
      p.training.startsWith("invented training")
  );
  assert.ok(
    Array.isArray(p.positions) &&
      p.positions.length >= 1 &&
      p.positions[0].company === "Pellwick Corp" &&
      p.positions[0].from === "2019" &&
      p.positions[0].to === "2022"
  );
  assert.deepEqual(Object.keys(p.positions[0]).sort(), ["company", "description", "from", "location", "title", "to"]);
  assert.deepEqual(p.languageLevels, [{ name: "invented-lang", level: "LIMITED_WORKING" }]);
  assert.ok(
    Array.isArray(p.diplomas) &&
      p.diplomas[0].startsWith("Invented Diploma") &&
      p.sectors[0].startsWith("Expertise") &&
      Array.isArray(p.mobility)
  );
  assert.deepEqual(p.hrManager && p.hrManager.id, "2");
  assert.ok(typeof p.hrManager.name === "string" && p.hrManager.name.length > 3);
  assert.ok(p.source === null || typeof p.source === "string");
  const {
    rows: [row]
  } = await db.query("select detail_synced_at as at from crm_person where id = 'candidate:777'");
  assert.deepEqual(["syncedAt" in a, a.detailSyncedAt], [false, row.at]);
});

test("the company of someone of a connector's copy, or of a file, shows: their jobs are in the line the copy wrote", async () => {
  const lines: [string, object][] = [
    [
      "990901",
      { connector: "invented", positions: [{ title: "Buyer", company: "Orvane", from: "2021-03-01", to: null }] }
    ],
    ["file-0a1b2c3d-2", { connector: "@file", positions: [{ title: "", company: "Orvane SA", from: null, to: null }] }],
    ["990902", { connector: "invented", positions: "not a list" }]
  ];
  const seen: unknown[] = [];
  const back = new Error("the tests beside this one count the same people: nothing is kept");
  await db
    .transaction(async tx => {
      for (const [id, raw] of lines) {
        await tx.query(
          `insert into crm_person (id, kind, crm_id, first_name, raw_list) values ('candidate:' || $1, 'candidate', $1, 'Ann', $2::jsonb)`,
          [id, JSON.stringify(raw)]
        );
        const read = await personRead.readPerson(tx, `candidate:${id}`);
        seen.push([read?.person.positions, read?.history.map(h => h.kind)]);
      }
      throw back;
    })
    .catch(e => assert.equal(e, back));
  const none = { location: null, description: null };
  assert.deepEqual(seen, [
    [[{ title: "Buyer", company: "Orvane", from: "2021-03-01", to: null, ...none }], ["entered"]],
    [[{ title: null, company: "Orvane SA", from: null, to: null, ...none }], []],
    [[], ["entered"]]
  ]);
});

test("5 a planted date of birth, civility or picture is in no field of the answer, at any depth", async () => {
  for (const id of ["candidate:777", WORLD.rawPerson, "resource:6"]) {
    const a = await person(id);
    const keys = allKeys(a),
      text = textOf(a);
    for (const k of SHAPES["person.forbidden"]) assert.ok(!keys.has(k), `${id}: the key ${k} is in the answer`);
    assert.ok(
      !text.includes(PLANT.dateOfBirthPrefix) &&
        !text.includes("1888-") &&
        !text.includes(PLANT.thumbnailPart) &&
        !text.includes("invented.invalid/pic"),
      `${id}: a date of birth or a picture is in the answer`
    );
  }
  const {
    rows: [raw]
  }: import("../../../db/database.ts").Rows<{ t: string }> = await db.query(
    "select raw_information::text as t from crm_person where id = $1",
    [WORLD.rawPerson]
  );
  assert.ok(raw.t.includes("1888-01-01"), "the planted record does hold the three fields (the test can fail)");
});

test("5 the history: this person's notes and proposals, newest first, with the entry line last; nothing of another person", async () => {
  const a = await person("candidate:777"),
    h = a.history;
  for (const i of h) assertShape(assert, i, "historyItem", `history ${i.kind}`);
  assert.deepEqual(
    h.map(i => i.at),
    [...h.map(i => i.at)].sort().reverse(),
    "newest first"
  );
  const {
    rows: [n]
  } = await db.query(
    "select count(*) as n from crm_action where about_kind = 'candidate' and about_id = '777' and removed_at is null"
  );
  assert.equal(h.filter(i => i.kind === "action").length, n.n);
  assert.ok(!textOf(h).includes("a note of another person"), "the note of person 778 is in the history of 777");
  const note = h.find(i => i.text === WORLD.noteBody);
  assert.deepEqual(
    [note.type, note.by && note.by.id, typeof note.by.name, note.need, note.outcome, note.reason],
    [{ code: 12, label: "1st Interview" }, "3", "string", null, null, null]
  );
  const long = h.find(i => i.kind === "action" && i.text && i.text.startsWith("nnnn"));
  assert.equal(long.text.length, 2000, "a text is cut at 2,000 characters");
  assert.equal(long.by, null, "no author, no name");
  const prop = h.find(i => i.kind === "proposal" && i.need && i.need.id === "opportunity:5" && i.by && i.by.id === "3");
  const {
    rows: [np]
  } = await db.query(
    "select count(*) as n from crm_positioning where person_id = 'candidate:777' and removed_at is null"
  );
  assert.equal(h.filter(i => i.kind === "proposal").length, np.n);
  assert.deepEqual(
    [prop.outcome, prop.reason, prop.need.id, prop.by.id],
    [{ code: 1, label: "Declined by client", class: "declined-client" }, "Price", "opportunity:5", "3"]
  );
  assert.ok(
    typeof prop.need.title === "string" &&
      prop.need.client.id.startsWith("company:") &&
      typeof prop.need.client.name === "string"
  );
  const entered = h.filter(i => i.kind === "entered");
  assert.equal(entered.length, 1);
  assert.equal(
    entered[0].at,
    (await db.query("select crm_created_at as at from crm_person where id = 'candidate:777'")).rows[0].at
  );
});

test("5 the history stops at 100 lines", async () => {
  const a = await person(WORLD.bulkPerson);
  assert.equal(a.history.length, 100);
  assert.equal(a.history[0].kind, "action");
});

test("5 a consultant, a removed person, an unknown id, a wrong id", async () => {
  const c = (await person("resource:6")).person;
  assert.deepEqual([c.kind, c.id, c.city === null || typeof c.city === "string"], ["consultant", "resource:6", true]);
  assert.match(c.availability, /^\d{4}-\d{2}-\d{2}$/);
  const gone = (await person("resource:7")).person;
  assert.ok(typeof gone.removedAt === "string", "a removed person is answered, marked");
  const unknown = await person("candidate:999999");
  assert.deepEqual(unknown, { mode: "real", available: false, reason: "The copy does not hold this record" });
  assert.deepEqual(await person("resource:999999"), unknown);
  for (const bad of ["", "777", "company:1", "candidate:", "candidate:a.b", "candidate:1;drop", "x".repeat(300)])
    assert.match(await refused(() => person(bad)), /^invalid:id$/, `id ${JSON.stringify(bad.slice(0, 20))}`);
  assert.match(await refused(() => call(db, "GET", `${BASE}/person`)), /^invalid:id$/);
});

test("5 a declined proposal of the fake shows its reason by its label (the fake sends CRM's { typeOf, detail })", async () => {
  for (const state of [1, 5]) {
    const {
      rows: [p]
    }: import("../../../db/database.ts").Rows<{ personId: string; opportunityId: string; stateReason: string }> =
      await db.query(
        "select person_id, opportunity_id, state_reason from crm_positioning where state = $1 and crm_id::int < 900000 and removed_at is null and person_id in (select id from crm_person) order by crm_id::int limit 1",
        [state]
      );
    assert.match(p.stateReason, /^[1-4]$/, "the copy keeps typeOf as text");
    const h = (await person(p.personId)).history.find(
      i => i.kind === "proposal" && i.need && i.need.id === `opportunity:${p.opportunityId}`
    );
    assert.equal(h.reason, POSITIONING_REASON[state][p.stateReason]);
    assert.ok(typeof h.reason === "string" && h.reason.length > 2);
  }
  const {
    rows: [none]
  } = await db.query("select state_reason from crm_positioning where state = 2 and crm_id::int < 900000 limit 1");
  assert.equal(none.stateReason, null, "no reason, no text");
});

/*
   The people below are planted inside a transaction that is rolled back: the shared world stays as it was for the other files. */
const ROLLBACK = new Error("rolled back on purpose");
const ref = (title, extra = {}) => ({
  id: `r-${title}`,
  row: 0,
  title,
  company: `${title} Firm`,
  location: "Inventown",
  description: `${title} work`,
  skills: "",
  startYear: "",
  startMonth: "",
  endYear: "",
  endMonth: "",
  startDate: "",
  endDate: "",
  ...extra
});
const PLANTED = [
  /* the full record holds two past jobs: they win over the list line's one */
  {
    id: "990001",
    list: { references: [ref("ListOnly", { startYear: "2023" })], numberOfResumes: 3 },
    tech: {
      references: [
        ref("FullOld", { startYear: "2015", endYear: "2018" }),
        ref("FullNew", { startYear: "2020", startMonth: "4" })
      ]
    }
  },
  /* no full record: the list line's past jobs, newest first; the dates in every form CRM gives */
  {
    id: "990002",
    list: {
      references: [
        ref("Y2012", { startYear: "2012", endYear: "2014", endMonth: "13" }),
        ref("M2018", { startYear: "2018", startMonth: "3", endYear: "2019", endMonth: "12" }),
        ref("NoYear", { startMonth: "5", endMonth: "6" }),
        ref("Day2021", { startDate: "2021-02-03", startYear: "2021", startMonth: "2" }),
        ref("Zero", { startYear: "2016", startMonth: "0", endYear: "19" })
      ]
    }
  },
  /* a full record with no past job: the list line's */
  {
    id: "990003",
    list: { references: [ref("FromList", { startYear: "2010" })], numberOfResumes: "abc" },
    tech: { references: [] }
  },
  /* neither */
  { id: "990004", list: {}, tech: null }
];
const HTML_NOTE =
  '<div><style>p { color: red }</style><p style="color:blue">Caf&eacute; &amp; th&#233;&nbsp;&nbsp;notes</p><ul><li>one</li><li>two</li></ul>a<br>b</div>';
async function planted<T>(fn: (tx: import("../../../db/database.ts").Queryable) => Promise<T>): Promise<T> {
  const out: { taken: { value: T } | null } = { taken: null };
  try {
    await db.transaction(async tx => {
      for (const p of PLANTED) {
        await tx.query(
          `insert into crm_person (id, kind, crm_id, first_name, last_name, raw_list, raw_technical, crm_created_at)
          values ($1, 'candidate', $2, 'Plantie', $3, $4::jsonb, $5::jsonb, now() - interval '1 day')`,
          [
            `candidate:${p.id}`,
            p.id,
            `Invented${p.id}`,
            JSON.stringify({ id: p.id, type: "candidate", attributes: p.list }),
            p.tech ? JSON.stringify({ id: p.id, attributes: p.tech }) : null
          ]
        );
      }
      await tx.query(
        `insert into crm_action (crm_id, type_of, about_kind, about_id, body, action_date, crm_created_at) values
        ('995001', 13, 'candidate', '990001', $1, now() - interval '1 hour', now()), ('995002', 13, 'candidate', '990001', '<p><br></p>', now() - interval '2 hours', now()),
        ('995003', 13, 'candidate', '990001', $2, now() - interval '3 hours', now())`,
        [HTML_NOTE, `<p>${"w".repeat(3000)}</p>`]
      );
      out.taken = { value: await fn(tx) };
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
  if (!out.taken) throw new Error("the planted read did not run");
  return out.taken.value;
}
const onePerson = (tx, id) => call(tx, "GET", `${BASE}/person`, { query: `id=${encodeURIComponent(id)}` });
const span = p => p.positions.map(x => [x.title, x.from, x.to]);

test("R1 positions: the full record's references when it holds one, else the list line's, newest first; neither answers []", async () => {
  const got = await planted(async tx =>
    Promise.all(
      ["990001", "990002", "990003", "990004"].map(async id => (await onePerson(tx, `candidate:${id}`)).person)
    )
  );
  assert.deepEqual(
    span(got[0]),
    [
      ["FullNew", "2020-04", null],
      ["FullOld", "2015", "2018"]
    ],
    "the full record's past jobs, newest first"
  );
  assert.deepEqual(
    got[1].positions.map(x => x.title),
    ["Day2021", "M2018", "Zero", "Y2012", "NoYear"],
    "the list line's past jobs, newest first"
  );
  assert.deepEqual(span(got[2]), [["FromList", "2010", null]], "a full record with no past job: the list line's");
  assert.deepEqual(got[3].positions, [], "neither: []");
  assert.deepEqual(got[0].positions[0], {
    title: "FullNew",
    company: "FullNew Firm",
    from: "2020-04",
    to: null,
    location: "Inventown",
    description: "FullNew work"
  });
});

test("R2 a position's from and to: the ISO day, else YYYY-MM for a month 1 to 12, else YYYY, else null; a month with no year is null", async () => {
  const p = await planted(async tx => (await onePerson(tx, "candidate:990002")).person);
  assert.deepEqual(span(p), [
    ["Day2021", "2021-02-03", null],
    ["M2018", "2018-03", "2019-12"],
    ["Zero", "2016", null],
    ["Y2012", "2012", "2014"],
    ["NoYear", null, null]
  ]);
});

test("R3 cvs: the list line's count of CV files; 0 when absent or not a number", async () => {
  const got = await planted(async tx =>
    Promise.all(
      ["990001", "990002", "990003", "990004"].map(async id => (await onePerson(tx, `candidate:${id}`)).person.cvs)
    )
  );
  assert.deepEqual(got, [3, 0, 0, 0]);
});

test("R4 a history line's text is plain text: no tag, no style text, entities decoded, blocks as new lines, at most 2,000 characters; only tags is null", async () => {
  const h = await planted(async tx =>
    (await onePerson(tx, "candidate:990001")).history.filter(i => i.kind === "action")
  );
  assert.deepEqual(
    h.map(i => i.text && i.text.slice(0, 40)),
    ["Café & thé notes\none\ntwo\na\nb", null, "w".repeat(40)]
  );
  assert.equal(h[2].text.length, 2000, "cut at 2,000 characters after the tags are gone");
  assert.ok(!textOf(h).includes("color"), "no style text");
});

test("R4 plainText: nested tags, a style block, a table, a list, broken HTML, entities, a lone <", async () => {
  const cases = [
    ["<div><p>Hello <b>dear <i>friend</i></b></p><p>Second</p></div>", "Hello dear friend\nSecond"],
    ['<style>p{color:red}</style><p style="color:blue">Styled</p>', "Styled"],
    ["<script>alert(1)</script><noscript>x</noscript>safe", "safe"],
    ["<table><tr><th>A</th><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>", "A B\nC D"],
    ["<ol><li>one</li><li>two</li></ol>", "one\ntwo"],
    ["<p>open <b>bold<p>next</div></span> end<i", "open bold\nnext\nend<i"],
    ["<a href=\"x?a=1>2\" title='t'>link</a> text", "link text"],
    ["Caf&eacute; &amp; th&#233; &#x41;&nbsp;&nbsp;ok &unknown; &lt;b&gt;", "Café & thé A ok &unknown; <b>"],
    ["a<br>b<br/>c<BR >d", "a\nb\nc\nd"],
    ["a    b\t\tc", "a b c"],
    ["line one\nline two\n\n\nline three", "line one\nline two\nline three"],
    ["<p>wrapped\nin source</p>", "wrapped in source"],
    ["x < y and 3<4 <3", "x < y and 3<4 <3"],
    ["<!-- hidden --><!--[if mso]><p>no</p><![endif]-->shown", "shown"],
    ["<p><br></p>  <div> </div>", null],
    ["", null],
    [null, null],
    [42, null]
  ];
  for (const [html, want] of cases) assert.equal(plainText(html), want, JSON.stringify(html));
  assert.equal(plainText("n".repeat(2600))?.length, 2000);
  const slow = "<a".repeat(5000),
    t0 = performance.now();
  for (let i = 0; i < 100; i++) plainText(slow + i);
  assert.ok(
    performance.now() - t0 < 500,
    `100 bodies of 10,000 characters of broken tags took ${(performance.now() - t0).toFixed(0)} ms`
  );
});

test("R5 the read runs no more statements than on 67ca29f and adds no table and no column", async () => {
  const columns = "select count(*) as n from information_schema.columns where table_schema = 'public'";
  const {
    rows: [before]
  } = await db.query(columns);
  const counts = await planted(async tx => {
    const out = {};
    for (const id of ["candidate:990001", "candidate:990004", "candidate:777"])
      out[id] = await withRequestScope("count", async () => {
        await onePerson(tx, id);
        return statementCount();
      });
    return out;
  });
  const {
    rows: [after]
  } = await db.query(columns);
  process.stderr.write(
    `STATEMENTS person read: ${JSON.stringify(counts)} (67ca29f: ${JSON.stringify(STATEMENTS_67CA29F)})\n`
  );
  for (const [id, n] of Object.entries<number>(counts))
    assert.ok(n <= STATEMENTS_67CA29F[id], `${id}: ${n} statements, ${STATEMENTS_67CA29F[id]} on 67ca29f`);
  assert.equal(after.n, before.n, "no new column or table");
});

test("R6 the person's keys keep their order, with cvs right after positions", async () => {
  const p = await planted(async tx => (await onePerson(tx, "candidate:990001")).person);
  const want = SHAPES.person
    .map(k => k.replace(/\?$/, ""))
    .filter(k => k !== "cvs"); /* "linkedinFrom?" (lane person-linkedin): the server always answers it, in its place */
  want.splice(want.indexOf("positions") + 1, 0, "cvs");
  assert.deepEqual(Object.keys(p), want);
  assert.ok(Number.isInteger(p.cvs));
});
