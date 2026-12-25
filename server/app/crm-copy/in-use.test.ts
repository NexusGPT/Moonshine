/* Who the agency still works with (in-use.ts). The rules need no database; the last tests read one. Invented data only.
   Run: DATABASE_URL=... node --test server/app/crm-copy/in-use.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { putDoc, scratchDatabase } from "../schedule/tests/_scratch.ts";
import { checkPeople, decidePair } from "./doubles.ts";
import { inUse, namedIn } from "./in-use.ts";

const sorted = (s: Set<string>) => [...s].sort();
const people = (docs: Parameters<typeof namedIn>[0]) => sorted(namedIn(docs).people);

test("someone is in a need by the key of the copy, or by the id of a page that stands for them", () => {
  const data = {
    people: [
      { id: "candidate:3", bo: { id: "candidate:3" } },
      { id: "pdl-4", xf: 1, bo: { id: "candidate:4" } },
      { id: "pdl-5", xf: 1 },
      null
    ]
  };
  const needs = [
    {
      people: ["bo:candidate:1", "id:candidate:2", 7],
      added: [{ who: "bo:resource:3" }, { id: "pdl-4" }, "candidate:6"]
    },
    null,
    { people: ["id:pdl-5"], added: null }
  ];
  assert.deepEqual(people({ "x.needs": needs, data }), [
    "candidate:1",
    "candidate:2",
    "candidate:4",
    "candidate:6",
    "resource:3"
  ]);
  assert.deepEqual(sorted(namedIn({ "x.needs": needs, data }).pages).includes("pdl-5"), true);
  assert.deepEqual(
    people({
      "x.needs": [{ added: [{ id: "p-9" }] }],
      "ui.people": { added: [{ id: "p-9", bo: { id: "candidate:9" } }] }
    }),
    ["candidate:9"],
    "a person added on the People page"
  );
});

test("someone taken out of a need is not in use, unless another need holds them", () => {
  const data = { people: [{ id: "pdl-2", bo: { id: "candidate:2" } }] },
    out = { people: ["bo:candidate:1", "id:pdl-2"], gone: ["bo:candidate:1", "bo:candidate:2"] };
  assert.deepEqual(people({ "x.needs": [out], data }), []);
  assert.deepEqual(people({ "x.needs": [out, { people: ["bo:candidate:1"] }], data }), ["candidate:1"]);
});

test("someone in a conversation, in a sequence, or written to by one they left", () => {
  assert.deepEqual(
    people({
      "x.inbox": {
        c: { t1: { who: "bo:candidate:1" }, t2: { person: 3 }, t3: { who: null } },
        made: [{ who: "id:candidate:2" }]
      },
      "x.sequences": {
        list: [],
        enrolled: { s1: ["candidate:3"], s2: null },
        runs: { s1: { "candidate:4": { steps: {} }, "@campaign": {} } }
      }
    }),
    ["candidate:1", "candidate:2", "candidate:3", "candidate:4"]
  );
});

test("a client is named by its id, by its request, or by its name", () => {
  const n = namedIn({
    "x.needs": [{ clientId: "company:5" }, { clientId: 6, client: "Société Ardon" }, { boId: "opportunity:s2-8" }]
  });
  assert.deepEqual(
    [sorted(n.clients), sorted(n.clientNames), sorted(n.requests)],
    [["5", "6"], ["societe ardon"], ["s2-8"]]
  );
});

test("a document that is not in its shape throws, and says nothing of what it holds; no document at all is nobody", () => {
  for (const [key, doc] of Object.entries({
    "x.needs": { 0: { people: ["bo:candidate:1"] } },
    "x.inbox": { v: 1 },
    "x.sequences": { enrolled: ["Ada Invented"] },
    data: { people: "Ada Invented" },
    "ui.people": []
  }))
    assert.throws(
      () => namedIn({ [key]: doc }),
      (e: Error) => e.message.includes(key) && !e.message.includes("Ada")
    );
  assert.throws(() => namedIn({ "x.needs": [{ people: [{ name: "Ada Invented" }] }] }));
  assert.throws(() => namedIn({ "x.needs": [{ people: "bo:candidate:1" }] }));
  assert.deepEqual(people({}), []);
  assert.deepEqual(people({ "x.needs": null, "x.inbox": null }), []);
});

/* ---- with a database ---- */
let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
before(async () => {
  scratch = await scratchDatabase();
});
after(() => scratch.drop());
beforeEach(async () => {
  await scratch.db.query("truncate app_state, thread, person, crm_person, crm_company, crm_opportunity");
});
const line = (n: string, linkedin: string | null = null) =>
  scratch.db.query(
    `insert into crm_person (id, kind, crm_id, first_name, linkedin_url, raw_list) values ('candidate:' || $1, 'candidate', $1, 'Ada', $2, '{"connector":"invented"}')`,
    [n, linkedin]
  );

test("someone who answered by the messaging service is in use, by the LinkedIn address of the CRM or of a file", async () => {
  await line("1", "http://be.linkedin.com/in/Ada-Invented/");
  await line("2");
  await line("3", "https://www.linkedin.com/in/jos%C3%A9-invented");
  await line("4", "https://www.linkedin.com/in/nobody-wrote");
  await putDoc(scratch.db, "@server/person-linkedin.candidate:2", { url: "https://www.linkedin.com/in/bea-invented" });
  for (const [id, url] of [
    ["p1", "https://www.linkedin.com/in/ada-invented"],
    ["p2", "https://www.linkedin.com/in/Bea-Invented"],
    ["p3", "https://www.linkedin.com/in/josé-invented"],
    ["p4", "https://www.linkedin.com/in/nobody-wrote"]
  ]) {
    await scratch.db.query(
      `insert into person (id, first_name, last_name, profile_url, languages, experiences, education, fetched_at, sample)
       values ($1, 'Ada', 'Invented', $2, '[]', '[]', '[]', now(), false)`,
      [id, url]
    );
    if (id !== "p4")
      await scratch.db.query(
        "insert into thread (id, connection_id, person_id, channel, status, sample) values ($1, 'c', $1, 'LinkedIn', 'open', false)",
        [id]
      );
  }
  assert.deepEqual(sorted((await inUse(scratch.db)).people), ["candidate:1", "candidate:2", "candidate:3"]);
});

test("someone who answered by the messaging service is in use without any address in the CRM, by the id the page gave them", async () => {
  /* a copy through a connector keeps no LinkedIn address */
  for (const n of ["1", "2", "3", "4"]) await line(n);
  await scratch.db.query(`update crm_person set emails = '["ada3@example.com"]' where crm_id = '3'`);
  await putDoc(scratch.db, "data", {
    v: 1,
    d: {
      people: [
        { id: "pdl-1", bo: { id: "candidate:1" } },
        { id: "pdl-4", bo: { id: "candidate:4" } }
      ]
    }
  });
  await checkPeople(scratch.db, [
    { ref: "pdl-3", name: null, linkedin: null, mails: ["ada3@example.com"], employer: null }
  ]);
  for (const id of ["pdl-1", "candidate:2", "pdl-3"])
    await scratch.db.query(
      "insert into thread (id, connection_id, person_id, channel, status, sample) values ($1, 'c', $1, 'LinkedIn', 'open', false)",
      [id]
    );
  assert.deepEqual(sorted((await inUse(scratch.db)).people), ["candidate:1", "candidate:2", "candidate:3"]);
});

test("a found person of a need who is someone of the copy: by a shared address, then by a recruiter's answer", async () => {
  await line("1", "https://www.linkedin.com/in/ada-invented");
  await line("2", "https://www.linkedin.com/in/bea-invented");
  const found = (ref: string, linkedin: string) => ({ ref, name: null, linkedin, mails: [], employer: null });
  await checkPeople(scratch.db, [
    found("pdl-1", "https://www.linkedin.com/in/ada-invented"),
    found("pdl-2", "https://www.linkedin.com/in/bea-invented")
  ]);
  await putDoc(scratch.db, "x.needs", { v: 3, d: [{ people: ["id:pdl-1"] }] });
  assert.deepEqual(sorted((await inUse(scratch.db)).people), ["candidate:1"]);
  const pair = async (copy: string) => {
    const {
      rows: [r]
    } = await scratch.db.query<{ h: string }>(
      "select substr(key, 23, 24) as h from app_state where left(key, 22) = '@server/crm-doubles.p.' and value ->> 'copy' = $1",
      [copy]
    );
    return `${copy}~${r.h}`;
  };
  await decidePair(scratch.db, await pair("candidate:1"), "same");
  assert.deepEqual(sorted((await inUse(scratch.db)).people), ["candidate:1"], "answered: one person");
  await putDoc(scratch.db, "x.needs", { v: 3, d: [{ people: ["id:pdl-2"] }] });
  await decidePair(scratch.db, await pair("candidate:2"), "two");
  assert.deepEqual(sorted((await inUse(scratch.db)).people), [], "answered: two people");
});

test("a client by its name and by its request; a number of a CRM written without its kind", async () => {
  await line("s2-7");
  await scratch.db.query(
    "insert into crm_company (crm_id, name, name_search) values ('5', 'Société Ardon', 'societe ardon'), ('6', 'B', 'b'), ('9', 'C', 'c')"
  );
  await scratch.db.query("insert into crm_opportunity (crm_id, title, company_id) values ('80', 'Request', '6')");
  await putDoc(scratch.db, "data", { v: 1, d: { people: [{ id: "pdl-7", bo: { id: "7" } }] } });
  await putDoc(scratch.db, "x.needs", {
    v: 1,
    d: [{ client: "SOCIETE ARDON", people: ["id:pdl-7"] }, { boId: "opportunity:80" }]
  });
  const used = await inUse(scratch.db);
  assert.deepEqual(
    [sorted(used.people), sorted(used.clients), sorted(used.requests)],
    [["candidate:s2-7"], ["5", "6"], ["80"]]
  );
});
