/* What is erased 30 days after the CRM stopped listing someone, and what never is (erase.ts). Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/crm-copy/erase.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { LIST_PREFIX, PREFIX as CV } from "../files/person-cv.ts";
import { PREFIX as TEXT } from "../files/person-file-text.ts";
import { PREFIX as FILE } from "../files/person-files.ts";
import { PREFIX as LOGO } from "../logos/client-logos.ts";
import { NONE_PREFIX } from "../logos/logo-find.ts";
import { getDoc, putDoc, scratchDatabase } from "../schedule/tests/_scratch.ts";
import { type CrmLists, createContractCopy } from "./contract-copy.ts";
import { eraseGone } from "./erase.ts";
import { PREFIX as LINKEDIN } from "./person-linkedin.ts";
import { PREFIX as PHOTO, photoStamps } from "./person-photos.ts";
import { keptValue } from "./read/kept.ts";
import { readMarks } from "./read/marks.ts";
import { readPeople } from "./read/people.ts";
import { parsePeople } from "./read/requests.ts";
import { readPerson } from "./read/person.ts";
import { readStatus } from "./read/status.ts";
import { COPY_TABLES } from "./schema.ts";
import { FILE_SOURCE, SAMPLE_CONNECTOR } from "./sources.ts";

let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
const db = () => scratch.db;
before(async () => {
  scratch = await scratchDatabase();
});
after(() => scratch.drop());
beforeEach(() => db().query(`truncate ${COPY_TABLES.join(", ")}, app_state, file_opt_out, thread, person, message`));

const NOW = new Date("2026-12-25T12:00:00Z");
const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const OVER = ago(30 * DAY + MINUTE);
const NOT_YET = ago(30 * DAY - MINUTE);
const CRM = "invented";
/** in every text copied about the person or the client under test, and in nothing else */
const NAME = "Zebulon";

type Line = { removed?: string | null; connector?: string | null; dnc?: boolean; noEmail?: boolean | null };
/** Someone of the copy, with every column filled. */
async function person(id: string, { removed = OVER, connector = CRM, dnc = false, noEmail = null }: Line = {}) {
  const [kind, crm] = id.split(":");
  await db().query(
    `insert into crm_person (id, kind, crm_id, first_name, last_name, title, town, country, state, type_of, emails, phones, linkedin_url,
       availability, real_availability, experience, skills, tools, languages, diplomas, expertise_areas, activity_areas, mobility_areas,
       source, evaluations, do_not_contact, main_manager_id, hr_manager_id, agency_id, summary, description, training, comments,
       crm_created_at, crm_updated_at, raw_list, raw_information, raw_technical, name_search, search, detail_synced_at, removed_at,
       missing_since, no_email, no_calls)
     select $1, $2, $3, n, n, n, n, n, 1, 1, jsonb_build_array(lower(n) || '@example.com'), t, 'https://www.linkedin.com/in/' || n || '-' || $3,
       n, n, 3, n, t, t, t, t, t, t, t, t, $4, '3', '4', '5', n, n, n, n, now(), now(),
       jsonb_strip_nulls(jsonb_build_object('connector', $5::text, 'name', n)), t, t, lower(n), to_tsvector('simple', n), now(),
       $6::timestamptz, now(), $7, true
     from (select $8::text as n, jsonb_build_array($8::text) as t) x`,
    [id, kind, crm, dnc, connector, removed, noEmail, NAME]
  );
}
async function client(id: string, { removed = OVER, connector = CRM }: Line = {}) {
  await db().query(
    `insert into crm_company (crm_id, name, name_search, raw, removed_at) values ($1, $2, $3, $4::jsonb, $5)`,
    [id, `${NAME} ${id}`, `${NAME} ${id}`.toLowerCase(), JSON.stringify({ connector, name: NAME }), removed]
  );
  await putDoc(db(), `${LOGO}${id}`, { t: "png", b: NAME });
  await putDoc(db(), `${NONE_PREFIX}${id}`, { r: "none", why: NAME });
}
const ids = async (table = "crm_person", key = "id") => {
  const { rows } = await db().query<{ id: string }>(`select ${key} as id from ${table} order by 1`);
  return rows.map(r => r.id);
};
const keys = async () => {
  const { rows } = await db().query<{ key: string }>('select key from app_state order by key collate "C"');
  return rows.map(r => r.key);
};
/** where the name still stands: the keys of app_state, and the tables of the copy */
async function named() {
  const { rows: docs } = await db().query<{ at: string }>(
    "select key as at from app_state where value::text ilike '%' || $1 || '%' order by key collate \"C\"",
    [NAME]
  );
  const tables: string[] = [];
  for (const table of COPY_TABLES) {
    const { rows } = await db().query(`select 1 as here from ${table} t where t::text ilike '%' || $1 || '%' limit 1`, [
      NAME
    ]);
    if (rows.length) tables.push(table);
  }
  return [...docs.map(d => d.at), ...tables];
}
const HASH = "a".repeat(24);
const F1 = "0123456789abcdef";
const F2 = "fedcba9876543210";

/** Everything a copy brought about one person, or that hangs on their key. */
async function everythingOf(id: string, file = F1, n = "1") {
  const [kind, crm] = id.split(":");
  await db().query(
    "insert into crm_positioning (crm_id, person_id, opportunity_id, comments, raw) values ($1, $2, '80', $3, '{}')",
    [`p${n}`, id, NAME]
  );
  await db().query("insert into crm_action (crm_id, about_kind, about_id, body, raw) values ($1, $2, $3, $4, '{}')", [
    `a${n}`,
    kind,
    crm,
    NAME
  ]);
  const dash = id.replace(":", "-");
  for (const [key, value] of Object.entries({
    [`${PHOTO}${id}`]: { type: "png", sha: "b".repeat(64), of: NAME },
    [`${PHOTO}${id}.d`]: { d: NAME },
    [`${LINKEDIN}${id}`]: { url: `https://www.linkedin.com/in/${NAME}-of-a-file`, name: NAME },
    [`${LIST_PREFIX}${id}`]: { files: [file], name: NAME },
    [`${CV}${file}`]: { person: id, name: NAME },
    [`${TEXT}${file}`]: { person: id, text: NAME },
    [`${FILE}${file}`]: { person: id, name: NAME, pieces: 2 },
    [`${FILE}${file}.p0`]: { d: NAME },
    [`${FILE}${file}.p1`]: { d: NAME },
    [`@server/crm-doubles.l.${HASH}.${dash}`]: { copy: id, via: "mail", was: NAME },
    [`@server/crm-doubles.p.${HASH}.${dash}`]: { copy: id, ref: "pdl-1", why: [NAME] }
  }))
    await putDoc(db(), key, value);
}
const page = (id: string, more = {}) => ({
  id,
  src: "crm",
  name: NAME,
  skills: [NAME],
  bo: { id, kind: "candidate", doNotContact: false, owner: { name: NAME } },
  ...more
});

test("a minute before the 30 days nothing goes; a minute after, all that was copied, and only that", async () => {
  await person("candidate:1", { removed: NOT_YET });
  await client("5", { removed: NOT_YET });
  await everythingOf("candidate:1");
  await putDoc(db(), "data", {
    v: 2,
    d: { people: [page("candidate:1"), { id: "pdl-9", name: "Other" }], home: { n: 1 } }
  });
  /* what recruiters wrote */
  const wrote = {
    "ui.person": { v: 1, d: { notes: { "candidate:1": [{ t: `${NAME} is free in May`, by: "Lena" }] } } },
    "clientdoc.5": { v: 1, d: { note: NAME } },
    "x.needs": { v: 1, d: [{ need: "Buyer", people: [], gone: ["bo:candidate:1"], jobText: `like ${NAME}` }] },
    "x.inbox": { v: 1, d: { c: { t9: { who: "id:pdl-9", msgs: [{ t: `ask ${NAME}` }] } } } },
    "x.sequences": { v: 1, d: { list: [{ id: "s1", name: NAME }], enrolled: {}, runs: {} } },
    [`@server/crm-doubles.d.${HASH}.candidate-1`]: { copy: "candidate:1", decision: "two", by: NAME }
  };
  for (const [key, value] of Object.entries(wrote)) await putDoc(db(), key, value);
  await photoStamps(db());
  const all = await named();

  assert.deepEqual(await eraseGone(db(), NOW), { people: 0, clients: 0 });
  assert.deepEqual(await named(), all);

  assert.deepEqual(await eraseGone(db(), new Date(NOW.getTime() + 2 * MINUTE)), { people: 1, clients: 1 });
  assert.deepEqual(await named(), Object.keys(wrote).sort(), "their name is only in what recruiters wrote");
  assert.deepEqual(await keys(), [...Object.keys(wrote), "data"].sort());
  for (const [key, value] of Object.entries(wrote)) assert.deepEqual((await getDoc(db(), key)).value, value, key);
  assert.deepEqual((await getDoc(db(), "data")).value, {
    v: 2,
    d: { people: [{ id: "pdl-9", name: "Other" }], home: { n: 1 } }
  });
  for (const table of ["crm_person", "crm_company", "crm_positioning", "crm_action"])
    assert.deepEqual(await ids(table, "1"), [], table);
  assert.equal((await photoStamps(db())).size, 0, "the kept list of photos is read again");
  assert.deepEqual(await eraseGone(db(), new Date(NOW.getTime() + 2 * MINUTE)), { people: 0, clients: 0 });
});

test("the keys it erases by are those their own files write", () => {
  assert.deepEqual(
    [PHOTO, LINKEDIN, LIST_PREFIX, CV, TEXT, FILE, LOGO, NONE_PREFIX],
    [
      "@server/person-photo.",
      "@server/person-linkedin.",
      "@server/person-cvs.",
      "@server/person-cv.",
      "@server/person-file-text.",
      "@server/person-file.",
      "client-logo.",
      "@server/client-logo.none."
    ]
  );
});

test("another person's files, photo and entry are not touched by a neighbour's", async () => {
  await person("candidate:1");
  await person("candidate:11", { removed: null });
  await everythingOf("candidate:1", F1, "1");
  await everythingOf("candidate:11", F2, "2");
  await putDoc(db(), "data", { v: 2, d: { people: [page("candidate:1"), page("candidate:11")] } });
  const theirs = (await keys()).filter(k => k.includes(F2) || /candidate[:-]11/.test(k));
  await eraseGone(db(), NOW);
  assert.deepEqual(await keys(), [...theirs, "data"].sort());
  assert.deepEqual((await getDoc(db(), "data")).value.d.people, [page("candidate:11")]);
  assert.deepEqual(
    [await ids(), await ids("crm_positioning", "crm_id"), await ids("crm_action", "crm_id")],
    [["candidate:11"], ["p2"], ["a2"]]
  );
});

test("nobody in a need, a conversation or a sequence is erased, nor what hangs on them", async () => {
  const used = ["candidate:1", "candidate:2", "candidate:3", "candidate:4", "candidate:s2-5"];
  for (const id of [...used, "candidate:6"]) await person(id);
  await everythingOf("candidate:1");
  await db().query("update crm_positioning set removed_at = $1", [OVER]);
  await db().query("update crm_action set removed_at = $1", [OVER]);
  await putDoc(db(), "x.needs", { v: 1, d: [{ people: ["bo:candidate:1", "bo:candidate:s2-5"] }, null] });
  await putDoc(db(), "x.inbox", { v: 1, d: { c: { t1: { who: "bo:candidate:2" } } } });
  await putDoc(db(), "x.sequences", { v: 1, d: { list: [], enrolled: { s1: ["candidate:3"] } } });
  await db().query(
    `insert into person (id, first_name, last_name, profile_url, languages, experiences, education, fetched_at, sample)
     values ('p4', 'Z', 'Z', 'https://www.linkedin.com/in/zebulon-4', '[]', '[]', '[]', now(), false)`
  );
  await db().query(
    "insert into thread (id, connection_id, person_id, channel, status, sample) values ('t4', 'c', 'p4', 'LinkedIn', 'closed', false)"
  );
  const had = await keys();
  assert.deepEqual(await eraseGone(db(), NOW), { people: 1, clients: 0 });
  assert.deepEqual(await ids(), used);
  assert.deepEqual(await keys(), had);
  assert.deepEqual([await ids("crm_positioning", "crm_id"), await ids("crm_action", "crm_id")], [["p1"], ["a1"]]);

  /* and what the screens say of them */
  assert.deepEqual((await readStatus(db())).goneInUse, used);
  const { people } = await readPeople(db(), parsePeople({ removed: "only" }), NOW);
  assert.ok(people.length === used.length && people.every(p => "daysLeft" in p && p.daysLeft === null));

  /* taken out of the need, their days are long over */
  await putDoc(db(), "x.needs", { v: 1, d: [{ people: ["bo:candidate:1"], gone: ["bo:candidate:1"] }] });
  assert.deepEqual(await eraseGone(db(), NOW), { people: 2, clients: 0 });
  assert.deepEqual(await ids(), ["candidate:2", "candidate:3", "candidate:4"]);
});

test("a client of a need stays by its id, its name or its request, with the request and its contact", async () => {
  for (const id of ["1", "2", "3", "4"]) await client(id);
  await db().query(
    `insert into crm_opportunity (crm_id, title, company_id, contact_id, removed_at, raw) select n, 'r', c, k, $1, '{"connector":"invented"}'
     from (values ('80', '3', '70'), ('81', '4', '71')) x(n, c, k)`,
    [OVER]
  );
  await db().query(
    `insert into crm_contact (crm_id, last_name, removed_at, raw) select n, 'k', $1, '{"connector":"invented"}' from unnest(array['70', '71']) n`,
    [OVER]
  );
  await putDoc(db(), "x.needs", {
    v: 1,
    d: [{ clientId: "company:1" }, { client: "ZEBULON 2" }, { boId: "opportunity:80" }]
  });
  assert.deepEqual(await eraseGone(db(), NOW), { people: 0, clients: 1 });
  assert.deepEqual(
    [
      await ids("crm_company", "crm_id"),
      await ids("crm_opportunity", "crm_id"),
      await ids("crm_contact", "crm_id"),
      (await keys()).filter(k => k.startsWith("client-logo."))
    ],
    [["1", "2", "3"], ["80"], ["70"], ["client-logo.1", "client-logo.2", "client-logo.3"]]
  );
});

test("when a document does not read, nobody is erased", async () => {
  await person("candidate:1");
  await client("5");
  const every = await keys();
  for (const [key, doc] of Object.entries({
    "x.needs": { people: ["bo:candidate:1"] },
    "x.inbox": "lost",
    "x.sequences": [],
    data: { people: {} },
    "ui.people": { added: 3 }
  })) {
    await putDoc(db(), key, { v: 1, d: doc });
    await assert.rejects(eraseGone(db(), NOW), new RegExp(key.replace(".", "\\.")));
    assert.deepEqual([await ids(), await ids("crm_company", "crm_id")], [["candidate:1"], ["5"]], key);
    await db().query("delete from app_state where key = $1", [key]);
  }
  assert.deepEqual(await keys(), every);
  assert.deepEqual(await eraseGone(db(), NOW), { people: 1, clients: 1 });
});

test("the people of a file, the sample's lines and whoever the CRM lists are never erased", async () => {
  await person("candidate:file-0a1b2c3d-2", { connector: FILE_SOURCE });
  await person("candidate:sample-1", { connector: SAMPLE_CONNECTOR });
  await person("candidate:3", { removed: null });
  await person("candidate:4", { connector: null });
  await client("sample-c", { connector: SAMPLE_CONNECTOR });
  await db().query(
    `insert into crm_contact (crm_id, last_name, removed_at, raw) values ('k', 'k', $1, '{"sample":true}')`,
    [OVER]
  );
  const { people } = await readPeople(db(), parsePeople({ removed: "only", sort: "name", dir: "asc" }), NOW);
  assert.deepEqual(
    people.map(p => [p.id, "daysLeft" in p ? p.daysLeft : undefined]),
    [
      ["candidate:4", 0],
      ["candidate:file-0a1b2c3d-2", null]
    ],
    "nobody of the sample was removed by a CRM"
  );
  assert.deepEqual(await eraseGone(db(), NOW), { people: 1, clients: 0 }, "the built-in copy names no connector");
  assert.deepEqual(await ids(), ["candidate:3", "candidate:file-0a1b2c3d-2", "candidate:sample-1"]);
  assert.deepEqual([await ids("crm_company", "crm_id"), await ids("crm_contact", "crm_id")], [["sample-c"], ["k"]]);
});

test("someone marked do not contact, or no e-mail, is emptied: key, addresses and marks stay, every other column is empty", async () => {
  await person("candidate:1", { dnc: true });
  await person("candidate:2", { noEmail: true });
  await person("candidate:3", { noEmail: false });
  await db().query("update crm_person set linkedin_url = ' ' where id = 'candidate:1'");
  await everythingOf("candidate:1");
  await putDoc(db(), "data", {
    v: 2,
    d: {
      people: [page("candidate:1"), { id: "pdl-7", kept: true, bo: { ...page("candidate:1").bo, doNotContact: true } }]
    }
  });
  assert.deepEqual(await eraseGone(db(), NOW), { people: 3, clients: 0 });
  assert.deepEqual(await ids(), ["candidate:1", "candidate:2"]);

  /* every column of the table, so one added later is looked at here too */
  const { rows } = await db().query<{ line: { [column: string]: unknown } }>(
    "select to_jsonb(p) as line from crm_person p order by id"
  );
  for (const [i, { line }] of rows.entries()) {
    const { synced_at, removed_at, erased_at, ...rest } = line;
    assert.ok(typeof synced_at === "string" && typeof removed_at === "string" && typeof erased_at === "string");
    assert.equal(Date.parse(erased_at), NOW.getTime());
    const filled = Object.entries(rest).filter(([, v]) => v !== null && v !== "" && JSON.stringify(v) !== "[]");
    assert.deepEqual(Object.fromEntries(filled), {
      id: `candidate:${i + 1}`,
      kind: "candidate",
      crm_id: `${i + 1}`,
      emails: ["zebulon@example.com"],
      /* the address read from a file is the only one there was */
      linkedin_url: `https://www.linkedin.com/in/Zebulon-${i ? "2" : "of-a-file"}`,
      raw_list: { connector: CRM },
      do_not_contact: i === 0,
      ...(i ? { no_email: true } : {}),
      no_calls: true
    });
  }
  assert.deepEqual(await keys(), ["data"], "the rest of what was copied goes as for anybody");
  assert.deepEqual((await getDoc(db(), "data")).value.d.people, [
    { id: "pdl-7", kept: true, bo: { id: "candidate:1", kind: "candidate", doNotContact: true } }
  ]);

  /* they are in no list, and nothing more is erased of them */
  for (const removed of ["with", "without", "only"])
    assert.equal((await readPeople(db(), parsePeople({ removed }), NOW)).total, 0, removed);
  assert.equal((await readStatus(db())).counts.removedPeople, 0);
  assert.equal(await readPerson(db(), "candidate:1"), null);
  assert.deepEqual(await eraseGone(db(), new Date(NOW.getTime() + 90 * DAY)), { people: 0, clients: 0 });
});

test("someone only an imported file says opted out of e-mail is emptied too: their mark stays", async () => {
  await person("candidate:1");
  await person("candidate:2");
  await db().query("insert into file_opt_out (import_id, key) values ('0a1b2c3d', 'copy:candidate:1')");
  assert.deepEqual(await eraseGone(db(), NOW), { people: 2, clients: 0 });
  const { rows } = await db().query("select id, first_name, emails from crm_person");
  assert.deepEqual(rows, [{ id: "candidate:1", firstName: null, emails: ["zebulon@example.com"] }]);
});

test("someone found by a search and made one with a line of the CRM stays, without what the CRM said", async () => {
  await person("candidate:1");
  await putDoc(db(), "data", {
    v: 2,
    d: {
      people: [{ id: "pdl-7", xf: 1, kept: true, o01skip: { n1: { reason: "too far" } }, bo: page("candidate:1").bo }]
    }
  });
  await eraseGone(db(), NOW);
  assert.deepEqual((await getDoc(db(), "data")).value.d.people, [
    { id: "pdl-7", xf: 1, kept: true, o01skip: { n1: { reason: "too far" } } }
  ]);
});

/** One whole copy of a CRM that lists these. */
async function copied(numbers: string[], said: { noEmail?: boolean | null } = {}) {
  const list = (items: unknown[]) => async () => ({ items, next: null });
  const connector: CrmLists = {
    listPeople: list(
      numbers.map(id => ({
        id,
        name: "Ada Invented",
        headline: "Buyer",
        email: null,
        location: null,
        skills: [],
        positions: [],
        history: [],
        ...said
      }))
    ),
    listClients: list([]),
    listNeeds: list([])
  };
  const copy = createContractCopy({ db: db(), name: CRM, connector, log: () => {} });
  await copy.start({ kind: "manual" });
  await copy.idle();
}
test("an opt-out outlives the 30 days, and a CRM that lists them again without saying it does not clear it", async () => {
  await copied(["1", "2"], { noEmail: true });
  await copied(["1"], { noEmail: true });
  const later = new Date(Date.now() + 31 * DAY);
  assert.deepEqual(await eraseGone(db(), later), { people: 1, clients: 0 });
  const two = async () => {
    const { rows } = await db().query("select first_name, no_email from crm_person where id = 'candidate:2'");
    return Object.values(rows[0]);
  };
  assert.deepEqual(await two(), [null, true], "emptied");
  assert.deepEqual((await readMarks(db(), ["candidate:2"])).marks["candidate:2"]?.noEmail, true);
  await copied(["1", "2"], { noEmail: null });
  assert.deepEqual(await two(), ["Ada", true], "back, and still opted out");
});
test("listed again before the erasing: untouched. After it: back under the same key, and 30 new days once dropped again", async () => {
  await copied(["1", "2", "3"]);
  await db().query("update crm_person set removed_at = $1, do_not_contact = id = 'candidate:3'", [OVER]);
  await copied(["1"]);
  assert.deepEqual(await eraseGone(db(), NOW), { people: 2, clients: 0 });
  assert.deepEqual(await ids(), ["candidate:1", "candidate:3"]);

  await copied(["1", "2", "3"]);
  const { people } = await readPeople(db(), parsePeople({ sort: "name" }), NOW);
  assert.deepEqual(
    people.map(p => [p.id, "name" in p && p.name, "doNotContact" in p && p.doNotContact]),
    [
      ["candidate:1", "Ada Invented", false],
      ["candidate:2", "Ada Invented", false],
      ["candidate:3", "Ada Invented", true]
    ]
  );
  /* the one who had been emptied is shown as removed again, for 30 days, then emptied again */
  const later = new Date(NOW.getTime() + 60 * DAY);
  const dropped = (ms: number) =>
    db().query("update crm_person set removed_at = $1 where id = 'candidate:3'", [
      new Date(later.getTime() - ms).toISOString()
    ]);
  await dropped(DAY);
  const [gone] = (await readPeople(db(), parsePeople({ removed: "only" }), later)).people;
  assert.deepEqual([gone.id, "daysLeft" in gone && gone.daysLeft], ["candidate:3", 29]);
  await dropped(31 * DAY);
  assert.deepEqual(await eraseGone(db(), later), { people: 1, clients: 0 });
});

test("someone in use whose 30 days are over costs a tick nothing: no document is locked, and the kept figures stay", async () => {
  await person("candidate:1");
  await putDoc(db(), "x.needs", { v: 1, d: [{ people: ["bo:candidate:1"] }] });
  const version = { version: "1", running: false };
  let counted = 0;
  const count = () => keptValue(db(), version, "people", async () => ++counted);
  await count();
  await db().transaction(async tx => {
    await tx.query("select 1 from app_state where key = 'x.needs' for update");
    const waited = new Promise((_, no) => setTimeout(() => no(new Error("the tick waits for the page")), 3000).unref());
    assert.deepEqual(await Promise.race([eraseGone(db(), NOW), waited]), { people: 0, clients: 0 });
  });
  assert.equal(await count(), 1);
  await person("candidate:2");
  assert.deepEqual(await eraseGone(db(), NOW), { people: 1, clients: 0 });
  assert.equal(await count(), 2, "somebody went: counted again");
});

test("a line a copy is writing at that moment is left alone", async () => {
  await person("candidate:1");
  await person("candidate:2");
  await db().transaction(async tx => {
    await tx.query("update crm_person set removed_at = null where id = 'candidate:1'");
    assert.deepEqual(await eraseGone(db(), NOW), { people: 1, clients: 0 });
  });
  assert.deepEqual(await ids(), ["candidate:1"]);
});

test("450 people go in batches of 200", async () => {
  await db().query(
    `insert into crm_person (id, kind, crm_id, raw_list, removed_at)
     select 'candidate:' || n, 'candidate', n, '{"connector":"invented"}', $1 from generate_series(1, 450) n`,
    [OVER]
  );
  const gone: number[] = [];
  for (let i = 0; i < 4; i++) gone.push((await eraseGone(db(), NOW)).people);
  assert.deepEqual(gone, [200, 200, 50, 0]);
});
