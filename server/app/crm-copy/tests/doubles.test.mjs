// node --test doubles.test.mjs : the doubles of the people of the CRM copy (server/app/crm-copy/doubles.mjs).
// A person of the copy and a person found by a search are ONE person when their LinkedIn address or their mail is the same; a pair that only
// looks alike (same name and same current employer, no shared address) goes to a list for a recruiter; nothing is merged without a shared
// address or a recruiter's decision. Invented people only: every name, mail and address below is made up (the domains end in .invalid).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { makeScratch, captureConsole, loadEngine } from "./scratch-db.mjs";
import { ensureCrmCopy } from "../schema.mjs";
import { nameSearchOf } from "../map-person.mjs";
import { savePersonLinkedin } from "../person-linkedin.mjs";
import { TEST_HOST } from "../../db/test-server.mjs";
import { found, links, resultOf } from "./_doubles.mjs";

const D = await loadEngine("doubles.mjs");
const cap = captureConsole();
/** @type {import("./scratch-db.mjs").Scratch} */
let scratch;
/** @type {import("../schema.mjs").Database} */
let db;
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});

const BY = "u-invented";
const ROWS = "select count(*) as n from app_state where left(key, 20) = '@server/crm-doubles.'";
const rowCount = async () =>
  (await db.query("select to_regclass('app_state') as t")).rows[0].t ? Number((await db.query(ROWS)).rows[0].n) : 0;
const TABLES = "select tablename from pg_tables where schemaname = 'public' order by 1";
const tables = async () => (await db.query(TABLES)).rows.map(r => String(r.tablename));

/** Plants one person of the copy. `jobs`: [{ company, end }] (end null or absent = still there).
    @param {string} id @param {string} first @param {string} last
    @param {{ linkedin?: string | null, mails?: string[], jobs?: { company: string, end?: string | null }[], removed?: boolean, updated?: string }} [more] */
async function plant(
  id,
  first,
  last,
  { linkedin = null, mails = [], jobs = [], removed = false, updated = "2026-11-01T10:00:00Z" } = {}
) {
  const [kind, crmId] = id.split(":");
  const refs = jobs.map((j, i) => ({
    id: `${crmId}${i}`,
    title: "Invented role",
    company: j.company,
    startYear: String(2015 + i),
    ...(j.end ? { endYear: j.end } : {})
  }));
  await db.query(
    `insert into crm_person (id, kind, crm_id, first_name, last_name, linkedin_url, emails, name_search, raw_technical, removed_at, crm_updated_at)
    values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb, $10, $11)`,
    [
      id,
      kind,
      crmId,
      first,
      last,
      linkedin,
      JSON.stringify(mails),
      nameSearchOf(first, last),
      JSON.stringify({ attributes: { references: refs } }),
      removed ? "2026-12-01T00:00:00Z" : null,
      updated
    ]
  );
}
/** @param {import("./_doubles.mjs").Searched[]} people */
const check = people => D.checkPeople(db, people, BY);

/* The planted copy. */
before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await plant("candidate:9001", "Mirelle", "Voskuijlen", {
    linkedin: "http://www.linkedin.com/in/mirelle-voskuijlen-7c1/",
    mails: ["mirelle.v@voskuijlen-test.invalid"],
    jobs: [{ company: "Quantra Foundry SA" }]
  });
  await plant("resource:9002", "Tobiah", "Hennequin-Raal", {
    mails: ["T.Hennequin@raal-test.invalid", "tobiah.alt@raal-test.invalid"],
    jobs: [{ company: "Raal Yard", end: "2020" }]
  });
  await plant("candidate:9003", "Ilvane", "Corsetti", {
    linkedin: "https://www.linkedin.com/in/ilvane-corsetti-55a",
    jobs: [{ company: "Brindle Works SA" }]
  });
  await plant("candidate:9004", "Ilvane", "Corsetti", { jobs: [{ company: "Other Yard" }] });
  await plant("candidate:9005", "Garrick", "Ploomen", { jobs: [{ company: "Brindle Works" }] });
  await plant("candidate:9006", "Madonna", "", { jobs: [{ company: "Solo Hall" }] });
  await plant("candidate:9007", "Quenby", "Strand", {
    linkedin: "https://www.linkedin.com/in/quenby-strand-9z",
    mails: ["quenby.s@strand-test.invalid"],
    jobs: [{ company: "Gone Yard" }],
    removed: true
  });
  await plant("candidate:9008", "Oswin", "Tamerlane", {
    jobs: [{ company: "Fenwick Hall" }, { company: "Old Hall", end: "2018" }]
  });
});

test("1 one LinkedIn address written in six ways is one address; another address, a company page and a text that is no address are not", async () => {
  const same = [
    "https://www.linkedin.com/in/jane-sample-1a2b3c",
    "http://linkedin.com/in/jane-sample-1a2b3c/",
    "HTTPS://BE.LinkedIn.com/in/Jane-Sample-1A2B3C?trk=nav&x=1",
    "linkedin.com/in/jane-sample-1a2b3c#top",
    "  https://fr.linkedin.com/in/jane-sample-1a2b3c/fr  ",
    "www.linkedin.com/in/jane-sample-1a2b3c/"
  ];
  const keys = await D.addressKeys(db, {
    linkedins: [
      ...same,
      "https://www.linkedin.com/in/jane-sample-1a2b3d",
      "https://www.linkedin.com/company/sample-firm",
      "not an address",
      "",
      null
    ],
    mails: []
  });
  assert.equal(
    new Set(keys.linkedins.slice(0, 6)).size,
    1,
    `the six writings give ${[...new Set(keys.linkedins.slice(0, 6))].join(" | ")}`
  );
  assert.ok(keys.linkedins[0], "an address has a key");
  assert.notEqual(keys.linkedins[6], keys.linkedins[0], "another address is another key");
  assert.deepEqual(
    keys.linkedins.slice(7),
    [null, null, null, null],
    "a company page, a text, an empty text and null have no key"
  );
});

test("1 one mail in another case or with spaces around is one mail; another mail and a text that is no mail are not", async () => {
  const keys = await D.addressKeys(db, {
    linkedins: [],
    mails: [
      "Jane.Sample@Example.INVALID",
      "  jane.sample@example.invalid  ",
      "jane.sample@example.invalid",
      "jane.sample2@example.invalid",
      "jane.sample",
      "a@b",
      "",
      null
    ]
  });
  assert.equal(new Set(keys.mails.slice(0, 3)).size, 1);
  assert.ok(keys.mails[0]);
  assert.notEqual(keys.mails[3], keys.mails[0]);
  assert.deepEqual(keys.mails.slice(4), [null, null, null, null]);
});

test("2 a searched person with the same LinkedIn address (written differently) is linked to the person of the copy, with the CRM number and the kind", async () => {
  const before = await rowCount();
  const a = await check([
    found("s-1", { name: "M. Voskuijlen", linkedin: "https://BE.linkedin.com/in/Mirelle-Voskuijlen-7C1?trk=x" })
  ]);
  assert.deepEqual(links(a, "s-1"), [{ id: "candidate:9001", kind: "candidate", crmNumber: "9001", via: "linkedin" }]);
  assert.deepEqual(resultOf(a, "s-1").doubtful, []);
  assert.deepEqual([a.checked, a.linked, a.doubtful], [1, 1, 0]);
  assert.ok((await rowCount()) > before, "the link is kept in app_state");
});

test("2 the same mail (another case, spaces around) links to a consultant; a mail in the copy's second place counts; the kind is `consultant`", async () => {
  const a = await check([found("s-2", { mails: ["  TOBIAH.ALT@Raal-Test.invalid "] })]);
  assert.deepEqual(links(a, "s-2"), [{ id: "resource:9002", kind: "consultant", crmNumber: "9002", via: "mail" }]);
});

test("2 a second run answers the same and doubles nothing: no new row, no row rewritten, no new line in the copy", async () => {
  const people = [
    found("s-1", { linkedin: "https://BE.linkedin.com/in/Mirelle-Voskuijlen-7C1?trk=x" }),
    found("s-2", { mails: ["  TOBIAH.ALT@Raal-Test.invalid "] })
  ];
  const first = await check(people);
  const rows = (
    await db.query(
      "select key, value, updated_at::text as at from app_state where left(key, 20) = '@server/crm-doubles.' order by key"
    )
  ).rows;
  const copy = (await db.query("select count(*) as n, max(synced_at)::text as at from crm_person")).rows[0];
  const second = await check(people);
  assert.deepEqual(second, first);
  const rows2 = (
    await db.query(
      "select key, value, updated_at::text as at from app_state where left(key, 20) = '@server/crm-doubles.' order by key"
    )
  ).rows;
  assert.deepEqual(rows2, rows, "the rows are the same, with the same time of writing");
  assert.deepEqual((await db.query("select count(*) as n, max(synced_at)::text as at from crm_person")).rows[0], copy);
});

test("2 a person with a link by LinkedIn and another by mail to two persons of the copy has two links; a person linked twice by the same copy person has one", async () => {
  const a = await check([
    found("s-3", {
      linkedin: "https://www.linkedin.com/in/mirelle-voskuijlen-7c1",
      mails: ["mirelle.v@voskuijlen-test.invalid", "tobiah.alt@raal-test.invalid"]
    })
  ]);
  assert.deepEqual(
    links(a, "s-3").map(l => [l.id, l.via]),
    [
      ["candidate:9001", "linkedin"],
      ["resource:9002", "mail"]
    ]
  );
});

test("2 the link is kept: when the copy's address later changes, the person stays linked; a person with no shared address is not linked", async () => {
  await check([found("s-4", { linkedin: "https://www.linkedin.com/in/ilvane-corsetti-55a" })]);
  await db.query("update crm_person set linkedin_url = $1 where id = 'candidate:9003'", [
    "https://www.linkedin.com/in/ilvane-corsetti-changed"
  ]);
  assert.deepEqual(
    links(await check([found("s-4", { linkedin: "https://www.linkedin.com/in/ilvane-corsetti-55a" })]), "s-4").map(
      l => l.id
    ),
    ["candidate:9003"]
  );
  assert.deepEqual(
    links(
      await check([
        found("s-5", {
          linkedin: "https://www.linkedin.com/in/nobody-here-000",
          mails: ["nobody@nowhere-test.invalid"]
        })
      ]),
      "s-5"
    ),
    []
  );
  await db.query("update crm_person set linkedin_url = $1 where id = 'candidate:9003'", [
    "https://www.linkedin.com/in/ilvane-corsetti-55a"
  ]);
});

test("3 same name and same current employer, no shared address: a doubtful pair, never a link", async () => {
  const a = await check([
    found("d-1", {
      name: "garrick PLOOMEN",
      employer: "Brindle Works SA",
      linkedin: "https://www.linkedin.com/in/someone-else-1",
      mails: ["g@elsewhere-test.invalid"]
    })
  ]);
  assert.deepEqual(links(a, "d-1"), []);
  const d = resultOf(a, "d-1").doubtful;
  assert.equal(d.length, 1);
  assert.deepEqual(
    [d[0].id, d[0].kind, d[0].crmNumber, d[0].why],
    ["candidate:9005", "candidate", "9005", ["name", "employer"]]
  );
  assert.match(d[0].pair, /^(candidate|resource):[0-9]+~[0-9a-f]{24}$/);
  assert.deepEqual([a.linked, a.doubtful], [0, 1]);
});

test("3 the name is read in any order, with no accent and no case; the employer with no legal form; the current employer is the job with no end", async () => {
  const ok = await check([
    found("d-2", { name: "Corsetti, ILVANE", employer: "brindle  works" }),
    found("d-3", { name: "Tamerlane Oswin", employer: "Fenwick Hall" }),
    found("d-4", { name: "Oswin Tamerlane", employer: "Old Hall" })
  ]);
  assert.deepEqual(
    resultOf(ok, "d-2").doubtful.map(x => x.id),
    ["candidate:9003"],
    "the same name at Brindle Works is 9003 and not 9004 (Other Yard)"
  );
  assert.deepEqual(
    resultOf(ok, "d-3").doubtful.map(x => x.id),
    ["candidate:9008"]
  );
  assert.deepEqual(resultOf(ok, "d-4").doubtful, [], "Old Hall ended in 2018: it is not the current employer");
});

test("3 same name alone gives nothing; same employer alone gives nothing; a name of one word gives nothing; no employer sent gives nothing", async () => {
  const a = await check([
    found("n-1", { name: "Ilvane Corsetti", employer: "Somewhere Else" }),
    found("n-2", { name: "Someone Different", employer: "Brindle Works" }),
    found("n-3", { name: "Madonna", employer: "Solo Hall" }),
    found("n-4", { name: "Garrick Ploomen" }),
    found("n-5", { name: "Garrick Ploomen", employer: "" }),
    found("n-6", { employer: "Brindle Works" })
  ]);
  for (const r of ["n-1", "n-2", "n-3", "n-4", "n-5", "n-6"])
    assert.deepEqual([resultOf(a, r).links, resultOf(a, r).doubtful], [[], []], r);
  assert.deepEqual([a.linked, a.doubtful], [0, 0]);
});

test("3 a person who already has a link to someone is not offered a doubtful pair with another; a shared address always beats the look-alike", async () => {
  const a = await check([
    found("l-1", {
      name: "Ilvane Corsetti",
      employer: "Other Yard",
      linkedin: "https://www.linkedin.com/in/ilvane-corsetti-55a"
    })
  ]);
  assert.deepEqual(
    links(a, "l-1").map(l => l.id),
    ["candidate:9003"]
  );
  assert.deepEqual(
    resultOf(a, "l-1").doubtful,
    [],
    "9004 has the same name and employer but the person is already known as 9003"
  );
});

test("3 a doubtful pair is on the list once, however many times the person is checked; a check with the same person under another page id stays one pair", async () => {
  await check([
    found("d-1", {
      name: "garrick PLOOMEN",
      employer: "Brindle Works SA",
      linkedin: "https://www.linkedin.com/in/someone-else-1"
    })
  ]);
  const again = await check([
    found("d-1b", {
      name: "Garrick Ploomen",
      employer: "Brindle Works",
      linkedin: "https://be.linkedin.com/in/Someone-Else-1/"
    })
  ]);
  assert.equal(resultOf(again, "d-1b").doubtful.length, 1);
  const list = await D.listPairs(db, { offset: 0, limit: 50 });
  assert.equal(list.pairs.filter(p => p.copy.id === "candidate:9005").length, 1);
});

test("4 'two people': the pair leaves the list and is never proposed again, whatever the page id, with or without the address", async () => {
  const a = await check([
    found("t-1", {
      name: "Ilvane Corsetti",
      employer: "Other Yard",
      linkedin: "https://www.linkedin.com/in/some-other-ilvane-2"
    })
  ]);
  const pair = resultOf(a, "t-1").doubtful[0].pair;
  const before = (await D.listPairs(db, { offset: 0, limit: 50 })).total;
  const done = await D.decidePair(db, pair, "two", BY);
  assert.deepEqual([done.ok, done.decision, done.pair], [true, "two", pair]);
  assert.equal((await D.listPairs(db, { offset: 0, limit: 50 })).total, before - 1);
  for (const p of [
    found("t-1", {
      name: "Ilvane Corsetti",
      employer: "Other Yard",
      linkedin: "https://www.linkedin.com/in/some-other-ilvane-2"
    }),
    found("t-1", { name: "Ilvane Corsetti", employer: "Other Yard" }),
    found("t-9", {
      name: "Ilvane Corsetti",
      employer: "Other Yard",
      linkedin: "http://linkedin.com/in/some-other-ilvane-2/"
    })
  ]) {
    const r = await check([p]);
    assert.deepEqual(
      [resultOf(r, p.ref).links, resultOf(r, p.ref).doubtful],
      [[], []],
      `${p.ref} ${p.linkedin ?? "no address"}`
    );
  }
});

test("4 'the same person': the pair leaves the list and the person is linked, by decision, now and on every later run", async () => {
  const a = await check([
    found("y-1", {
      name: "Garrick Ploomen",
      employer: "Brindle Works",
      linkedin: "https://www.linkedin.com/in/garrick-elsewhere-3"
    })
  ]);
  const d = resultOf(a, "y-1").doubtful.find(x => x.id === "candidate:9005") ?? assert.fail("no pair");
  const done = await D.decidePair(db, d.pair, "same", BY);
  assert.deepEqual(done.link, { id: "candidate:9005", kind: "candidate", crmNumber: "9005", via: "decision" });
  assert.ok(!(await D.listPairs(db, { offset: 0, limit: 50 })).pairs.some(p => p.pair === d.pair));
  for (let i = 0; i < 2; i++) {
    const r = await check([
      found("y-1", {
        name: "Garrick Ploomen",
        employer: "Brindle Works",
        linkedin: "https://www.linkedin.com/in/garrick-elsewhere-3"
      })
    ]);
    assert.deepEqual(resultOf(r, "y-1").links, [done.link]);
    assert.deepEqual(resultOf(r, "y-1").doubtful, []);
  }
});

test("4 a decision twice: the same answer again changes nothing; another answer is refused and the first stands; a pair nobody proposed is refused", async () => {
  const a = await check([
    found("x-1", {
      name: "Oswin Tamerlane",
      employer: "Fenwick Hall",
      linkedin: "https://www.linkedin.com/in/oswin-else-4"
    })
  ]);
  const pair = resultOf(a, "x-1").doubtful[0].pair;
  await D.decidePair(db, pair, "two", BY);
  const rows = await rowCount();
  const again = await D.decidePair(db, pair, "two", BY);
  assert.deepEqual([again.ok, again.already], [true, true]);
  assert.equal(await rowCount(), rows);
  await assert.rejects(
    () => D.decidePair(db, pair, "same", BY),
    e => e instanceof D.Conflict
  );
  assert.deepEqual(
    resultOf(
      await check([
        found("x-1", {
          name: "Oswin Tamerlane",
          employer: "Fenwick Hall",
          linkedin: "https://www.linkedin.com/in/oswin-else-4"
        })
      ]),
      "x-1"
    ).links,
    [],
    "the first decision stands"
  );
  await assert.rejects(
    () => D.decidePair(db, "candidate:9001~000000000000000000000000", "same", BY),
    e => e instanceof D.NotPending
  );
  await assert.rejects(
    () => D.decidePair(db, "resource:9002~aaaaaaaaaaaaaaaaaaaaaaaa", "two", BY),
    e => e instanceof D.NotPending
  );
});

test("4 the decision is in the database, not in memory: another database connection reads it", async () => {
  const { createDatabase } = await import("../../db/index.mjs");
  const other = createDatabase({
    connectionString: `postgres://${TEST_HOST}/${scratch.name}`,
    applicationName: "doubles-test-other"
  });
  try {
    const r = await D.checkPeople(
      other,
      [
        found("t-1", {
          name: "Ilvane Corsetti",
          employer: "Other Yard",
          linkedin: "https://www.linkedin.com/in/some-other-ilvane-2"
        })
      ],
      BY
    );
    assert.deepEqual(r.results[0].doubtful, []);
    const y = await D.checkPeople(
      other,
      [found("y-1", { linkedin: "https://www.linkedin.com/in/garrick-elsewhere-3" })],
      BY
    );
    assert.deepEqual(
      y.results[0].links.map(l => [l.id, l.via]),
      [["candidate:9005", "decision"]]
    );
  } finally {
    await other.close();
  }
});

test("5 a person of the copy marked removed is never linked, never proposed, and a link or a decision kept before is not shown any more", async () => {
  const addr = { linkedin: "https://www.linkedin.com/in/quenby-strand-9z", mails: ["quenby.s@strand-test.invalid"] };
  const a = await check([found("r-1", { name: "Quenby Strand", employer: "Gone Yard", ...addr })]);
  assert.deepEqual([resultOf(a, "r-1").links, resultOf(a, "r-1").doubtful], [[], []]);
  /* a person who was linked, then removed by CRM */
  await plant("candidate:9010", "Pernille", "Vaskov", {
    linkedin: "https://www.linkedin.com/in/pernille-vaskov-q1",
    jobs: [{ company: "Vaskov Hall" }]
  });
  assert.deepEqual(
    links(await check([found("r-2", { linkedin: "https://www.linkedin.com/in/pernille-vaskov-q1" })]), "r-2").map(
      l => l.id
    ),
    ["candidate:9010"]
  );
  await db.query("update crm_person set removed_at = now() where id = 'candidate:9010'");
  assert.deepEqual(
    links(await check([found("r-2", { linkedin: "https://www.linkedin.com/in/pernille-vaskov-q1" })]), "r-2"),
    [],
    "removed: the kept link is not shown"
  );
  /* a doubtful pair whose person is removed leaves the list; a decision on it is refused */
  await plant("candidate:9011", "Rosamund", "Eklund", { jobs: [{ company: "Eklund Hall" }] });
  const p = resultOf(
    await check([
      found("r-3", {
        name: "Rosamund Eklund",
        employer: "Eklund Hall",
        linkedin: "https://www.linkedin.com/in/rosamund-x-5"
      })
    ]),
    "r-3"
  ).doubtful[0];
  assert.ok((await D.listPairs(db, { offset: 0, limit: 200 })).pairs.some(x => x.pair === p.pair));
  await db.query("update crm_person set removed_at = now() where id = 'candidate:9011'");
  assert.ok(!(await D.listPairs(db, { offset: 0, limit: 200 })).pairs.some(x => x.pair === p.pair));
  await assert.rejects(
    () => D.decidePair(db, p.pair, "same", BY),
    e => e instanceof D.NotPending
  );
  /* "the same person" decided before the removal */
  await plant("candidate:9012", "Sigrun", "Maelder", { jobs: [{ company: "Maelder Hall" }] });
  const q = resultOf(
    await check([
      found("r-4", {
        name: "Sigrun Maelder",
        employer: "Maelder Hall",
        linkedin: "https://www.linkedin.com/in/sigrun-x-6"
      })
    ]),
    "r-4"
  ).doubtful[0];
  await D.decidePair(db, q.pair, "same", BY);
  await db.query("update crm_person set removed_at = now() where id = 'candidate:9012'");
  assert.deepEqual(
    links(await check([found("r-4", { linkedin: "https://www.linkedin.com/in/sigrun-x-6" })]), "r-4"),
    []
  );
});

test("4 a link by a shared mail is one line and waits on the list; 'two people' drops the link, 'the same person' merges it; the CRM line stays as it is", async () => {
  await plant("candidate:9020", "Wendeline", "Arkhov", { mails: ["wendeline.a@arkhov-test.invalid"] });
  await plant("candidate:9021", "Bertil", "Oyelaran", { mails: ["bertil.o@oyelaran-test.invalid"] });
  const a = await check([
    found("m-1", { mails: ["wendeline.a@arkhov-test.invalid"] }),
    found("m-2", { mails: ["bertil.o@oyelaran-test.invalid"] })
  ]);
  assert.deepEqual(
    [links(a, "m-1").map(l => l.id), links(a, "m-2").map(l => l.id)],
    [["candidate:9020"], ["candidate:9021"]]
  );
  const list = await D.listPairs(db, { offset: 0, limit: 50, refs: ["m-1", "m-2"] });
  assert.deepEqual(
    list.pairs.map(p => [p.ref, p.copy.id, p.why, p.linked]),
    [
      ["m-1", "candidate:9020", ["mail"], true],
      ["m-2", "candidate:9021", ["mail"], true]
    ],
    "in the order of the refs"
  );
  await check([found("m-1", { mails: ["wendeline.a@arkhov-test.invalid"] })]);
  assert.equal(
    (await D.listPairs(db, { offset: 0, limit: 50, refs: ["m-1"] })).total,
    1,
    "a second check keeps one pair"
  );
  await D.decidePair(db, list.pairs[0].pair, "same", BY);
  await D.decidePair(db, list.pairs[1].pair, "two", BY);
  assert.equal((await D.listPairs(db, { offset: 0, limit: 50, refs: ["m-1", "m-2"] })).total, 0);
  const b = await check([
    found("m-1", { mails: ["wendeline.a@arkhov-test.invalid"] }),
    found("m-2", { mails: ["bertil.o@oyelaran-test.invalid"] })
  ]);
  assert.deepEqual(
    [links(b, "m-1").map(l => l.id), links(b, "m-2")],
    [["candidate:9020"], []],
    "merged stays one; two people are two lines"
  );
  assert.equal(
    (await D.listPairs(db, { offset: 0, limit: 50, refs: ["m-1", "m-2"] })).total,
    0,
    "never proposed again"
  );
  /** @type {import("../../db/database.mjs").Rows<{ value: { decision: string, outcome: string } }>} */
  const { rows: decided } = await db.query(
    "select value from app_state where left(key, 22) = '@server/crm-doubles.d.' and value->>'copy' = 'candidate:9020'"
  );
  const d = decided[0].value;
  assert.deepEqual([d.decision, d.outcome], ["same", "merged"]);
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from crm_person where id in ('candidate:9020', 'candidate:9021') and removed_at is null"
      )
    ).rows[0].n,
    2
  );
});

test("6 the list is paged and counted: total is the whole list on every page, pages never repeat a pair, the last page is short, a page past the end is empty", async () => {
  for (let i = 0; i < 5; i++)
    await plant(`candidate:93${i}0`, `Pagewin${"abcde"[i]}`, "Lorrimer", { jobs: [{ company: "Pagination Hall" }] });
  await check(
    Array.from({ length: 5 }, (_, i) =>
      found(`pg-${i}`, {
        name: `Lorrimer Pagewin${"abcde"[i]}`,
        employer: "Pagination Hall",
        linkedin: `https://www.linkedin.com/in/pg-person-${i}`
      })
    )
  );
  const whole = await D.listPairs(db, { offset: 0, limit: 200 });
  const mine = whole.pairs.filter(p => p.copy.id.startsWith("candidate:93"));
  assert.equal(mine.length, 5);
  const seen = [];
  const sizes = [];
  for (let offset = 0; offset < whole.total + 2; offset += 2) {
    const page = await D.listPairs(db, { offset, limit: 2 });
    assert.equal(page.total, whole.total, "total never moves");
    assert.deepEqual([page.offset, page.limit], [offset, 2]);
    sizes.push(page.pairs.length);
    seen.push(...page.pairs.map(p => p.pair));
  }
  assert.ok(
    whole.total >= 5 &&
      sizes.slice(0, Math.floor(whole.total / 2)).every(n => n === 2) &&
      sizes.reduce((a, b) => a + b, 0) === whole.total,
    `sizes ${sizes} of ${whole.total}`
  );
  assert.equal(new Set(seen).size, seen.length, "no pair on two pages");
  assert.deepEqual([...seen].sort(), whole.pairs.map(p => p.pair).sort(), "the pages together are the whole list");
  assert.equal((await D.listPairs(db, { offset: 1000, limit: 50 })).pairs.length, 0);
  assert.equal((await D.listPairs(db, { offset: 1000, limit: 50 })).total, whole.total);
  const only = await D.listPairs(db, { offset: 0, limit: 50, refs: ["pg-1", "pg-3", "no-such-ref"] });
  assert.deepEqual([only.total, only.pairs.map(p => p.ref).sort()], [2, ["pg-1", "pg-3"]]);
  const line = mine[0];
  assert.deepEqual(Object.keys(line).sort(), ["at", "copy", "employer", "linked", "pair", "ref", "why"]);
  assert.equal(line.employer, "Pagination Hall");
  assert.deepEqual(Object.keys(line.copy).sort(), [
    "availability",
    "city",
    "country",
    "doNotContact",
    "experience",
    "id",
    "kind",
    "languages",
    "linkedin",
    "linkedinFrom",
    "name",
    "owner",
    "removedAt",
    "short",
    "since",
    "skills",
    "state",
    "title",
    "updatedAt"
  ]);
});

test("a person's age, gender, origin, religion, health, family, picture or civility sent with a searched person are never read, kept or used", async () => {
  const bait = {
    dateOfBirth: "1888-01-01",
    birthYear: 1888,
    gender: "x-invented",
    civility: 1,
    picture: "https://pics-test.invalid/p.png",
    religion: "invented",
    nationality: "invented-land",
    health: "invented",
    family: "invented"
  };
  const plain = await check([
    found("b-1", { name: "Ilvane Corsetti", employer: "Brindle Works", linkedin: "https://www.linkedin.com/in/bait-1" })
  ]);
  const withBait = await check([
    found("b-1", {
      name: "Ilvane Corsetti",
      employer: "Brindle Works",
      linkedin: "https://www.linkedin.com/in/bait-1",
      ...bait
    })
  ]);
  assert.deepEqual(withBait, plain);
  const all = (
    await db.query("select key || ' ' || value::text as t from app_state where left(key, 20) = '@server/crm-doubles.'")
  ).rows
    .map(r => r.t)
    .join("\n");
  for (const v of ["1888", "x-invented", "pics-test", "invented-land"]) assert.ok(!all.includes(v), `${v} is kept`);
});

test("a wrong input is refused with the field's name", async () => {
  const bad = (fn, field) =>
    assert.rejects(Promise.resolve().then(fn), e => e instanceof D.Invalid && Object(e).field === field, field);
  await bad(() => D.parseCheck({}), "people");
  await bad(() => D.parseCheck({ people: [] }), "people");
  await bad(() => D.parseCheck({ people: "x" }), "people");
  await bad(() => D.parseCheck({ people: Array.from({ length: 201 }, (_, i) => ({ ref: `r${i}` })) }), "people");
  await bad(() => D.parseCheck({ people: [{}] }), "ref");
  await bad(() => D.parseCheck({ people: [{ ref: 5 }] }), "ref");
  await bad(() => D.parseCheck({ people: [{ ref: "r".repeat(81) }] }), "ref");
  await bad(() => D.parseCheck({ people: [{ ref: "a" }, { ref: "a" }] }), "ref");
  await bad(() => D.parseCheck({ people: [{ ref: "a", linkedin: 5 }] }), "linkedin");
  await bad(() => D.parseCheck({ people: [{ ref: "a", mails: "x@y.invalid" }] }), "mails");
  await bad(
    () => D.parseCheck({ people: [{ ref: "a", mails: Array.from({ length: 11 }, (_, i) => `m${i}@x.invalid`) }] }),
    "mails"
  );
  await bad(() => D.parseCheck({ people: [{ ref: "a", name: 4 }] }), "name");
  await bad(() => D.parseCheck({ people: [{ ref: "a", employer: {} }] }), "employer");
  await bad(() => D.parseCheck([]), null);
  await bad(() => D.parseList({ offset: -1 }), "offset");
  await bad(() => D.parseList({ limit: 0 }), "limit");
  await bad(() => D.parseList({ limit: 201 }), "limit");
  await bad(() => D.parseList({ refs: "a" }), "refs");
  await bad(() => D.parseList({ refs: Array.from({ length: 201 }, (_, i) => `r${i}`) }), "refs");
  await bad(() => D.parseDecide({ pair: "nonsense", decision: "same" }), "pair");
  await bad(() => D.parseDecide({ pair: "candidate:1~aaaaaaaaaaaaaaaaaaaaaaaa", decision: "maybe" }), "decision");
  await bad(() => D.parseDecide({ decision: "same" }), "pair");
  assert.deepEqual(D.parseList({}), { offset: 0, limit: 50, refs: null });
  assert.equal(D.parseCheck({ people: Array.from({ length: 200 }, (_, i) => ({ ref: `r${i}` })) }).people.length, 200);
});

test("the work made no table and no column, changed no line of the copy, and keeps nothing but rows of app_state under its own prefix", async () => {
  const names = await tables();
  assert.ok(names.includes("app_state"));
  assert.deepEqual(
    names.filter(
      t =>
        ![
          "app_state",
          ...[
            "crm_company",
            "crm_contact",
            "crm_opportunity",
            "crm_person",
            "crm_positioning",
            "crm_action",
            "crm_sync_run",
            "crm_sync_error"
          ]
        ].includes(t)
    ),
    []
  );
  const { rows: cols } = await db.query(
    "select column_name from information_schema.columns where table_name = 'app_state' order by 1"
  );
  assert.deepEqual(
    cols.map(c => c.columnName),
    ["key", "updated_at", "updated_by", "value"]
  );
  const { rows: other } = await db.query(
    "select count(*) as n from app_state where left(key, 20) <> '@server/crm-doubles.'"
  );
  assert.equal(other[0].n, 0, "no row outside the prefix");
});

test("7 no log line, no statement text and no stored key holds a name, a mail, an address or an employer; a log line is a route, a code and counts", async () => {
  const secrets = [
    "mirelle",
    "voskuijlen",
    "tobiah",
    "hennequin",
    "raal",
    "ilvane",
    "corsetti",
    "garrick",
    "ploomen",
    "quenby",
    "strand",
    "oswin",
    "tamerlane",
    "brindle",
    "quantra",
    "fenwick",
    "linkedin.com",
    "-test.invalid",
    "someone-else",
    "pagewin",
    "lorrimer",
    "pagination",
    "rosamund",
    "eklund",
    "sigrun",
    "maelder",
    "vaskov",
    "pernille"
  ];
  const lines = cap.lines
    .filter(l => !l.startsWith("[sql]"))
    .join("\n")
    .toLowerCase();
  const sql = cap.lines
    .filter(l => l.startsWith("[sql]"))
    .join("\n")
    .toLowerCase();
  for (const s of secrets) {
    assert.ok(!lines.includes(s), `a log line holds "${s}"`);
    assert.ok(!sql.includes(s), `a statement text holds "${s}"`);
  }
  assert.ok(!lines.includes("@"), "a log line holds an @");
  const mine = cap.lines.filter(l => l.startsWith("[crm-doubles]"));
  assert.ok(mine.length >= 10, `the work logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[crm-doubles\] [a-z-]+: [a-z-]+( [a-zA-Z]+=\d+)*$/, "route, code, counts");
  /** @type {import("../../db/database.mjs").Rows<{ key: string }>} */
  const { rows } = await db.query("select key from app_state where left(key, 20) = '@server/crm-doubles.'");
  assert.ok(rows.length > 10);
  for (const r of rows) {
    assert.match(
      r.key,
      /^@server\/crm-doubles\.[lpd]\.[0-9a-f]{24}\.(candidate|resource)-[0-9]{1,18}$/,
      "a key is the kind of row, a hash of the address and the CRM number"
    );
    for (const s of secrets) assert.ok(!r.key.toLowerCase().includes(s), `a key holds "${s}"`);
  }
  /** @type {import("../../db/database.mjs").Rows<{ t: string }>} */
  const { rows: vals } = await db.query(
    "select value::text as t from app_state where left(key, 20) = '@server/crm-doubles.'"
  );
  for (const v of vals)
    for (const s of secrets) assert.ok(!v.t.toLowerCase().includes(s), `a stored value holds "${s}"`);
});

const keep = (person, url) =>
  savePersonLinkedin(db, { person, url, from: "0123456789abcdef", name: "cv_invented.pdf", at: "2026-12-07" });
const KEPT = "@server/person-linkedin.";
const LI = slug => `https://www.linkedin.com/in/${slug}`;
const keptCleanup = async ids => {
  await db.query("delete from crm_person where id = any($1::text[])", [ids]);
  await db.query("delete from app_state where left(key, 24) = $1", [KEPT]);
};
/* every statement a check sends, whole (the log line is cut at 200 characters) */
/** @type {string[]} */
const seen = [];
/** @type {unknown[][]} */
const params = [];
const spy = {
  query: (t, p) => {
    seen.push(String(t));
    params.push(p);
    return db.query(t, p);
  },
  transaction: fn => db.transaction(fn)
};

test("K3 K5 a found person whose link is the one kept from a CRM person's files is that person: one double, by link; when the CRM person has their own link too, CRM's link decides", async () => {
  await plant("candidate:9101", "Wendeline", "Ostrovar", { jobs: [{ company: "Kestrel Hall" }] }); /* no CRM link */
  await plant("candidate:9102", "Arvid", "Pellinkhof", { linkedin: LI("arvid-pellinkhof-crm") }); /* a CRM link */
  try {
    assert.deepEqual(await keep("candidate:9101", LI("wendeline-ostrovar-cv1")), { ok: true, stored: true });
    assert.deepEqual(await keep("candidate:9102", LI("arvid-p-from-cv")), { ok: true, stored: true });
    const a = await check([
      found("k3", { name: "W. Ostrovar", linkedin: "https://be.linkedin.com/in/Wendeline-Ostrovar-CV1/" }),
      found("k5-crm", { linkedin: LI("arvid-pellinkhof-crm") }),
      found("k5-file", { linkedin: LI("arvid-p-from-cv") })
    ]);
    assert.deepEqual(
      links(a, "k3"),
      [{ id: "candidate:9101", kind: "candidate", crmNumber: "9101", via: "linkedin" }],
      "K3: one double, by link"
    );
    assert.deepEqual(resultOf(a, "k3").doubtful, []);
    assert.deepEqual(
      links(a, "k5-crm"),
      [{ id: "candidate:9102", kind: "candidate", crmNumber: "9102", via: "linkedin" }],
      "K5: CRM's own link links"
    );
    assert.deepEqual(links(a, "k5-file"), [], "K5: the file link of a person whose CRM link differs links nobody");
    assert.deepEqual([a.checked, a.linked, a.doubtful], [3, 2, 0]);
  } finally {
    await keptCleanup(["candidate:9101", "candidate:9102"]);
  }
});

test("K6 the doubles check reads the kept links in ONE statement, by app_state's primary key, whatever their number: the same statements for 1 found person and 1 kept link as for 200 and 200", async () => {
  const ids = Array.from({ length: 200 }, (_, i) => `candidate:${92000 + i}`);
  await db.query(
    `insert into crm_person (id, kind, crm_id, first_name, last_name, name_search) select 'candidate:' || (92000 + g), 'candidate', (92000 + g)::text, 'Kept' || g, 'Linkperson', 'kept' || g || ' linkperson' from generate_series(0, 199) g`
  );
  const people = ids.map((id, i) => found(`k6-${i}`, { linkedin: LI(`kept-linkperson-${i}`) }));
  const run = async n => {
    for (let i = 0; i < n; i++) if (!(await keep(ids[i], LI(`kept-linkperson-${i}`))).ok) throw new Error("not kept");
    await db.query(
      "delete from app_state where left(key, 20) = '@server/crm-doubles.'"
    ); /* each run starts with no link row */
    seen.length = 0;
    params.length = 0;
    const a = await D.checkPeople(
      spy,
      people.slice(0, n),
      BY
    ); /* n found people, each with the link kept for one CRM person */
    const lines = [...seen];
    return { linked: a.linked, statements: lines.length, reading: lines.filter(l => l.includes(KEPT)).length };
  };
  try {
    await D.checkPeople(
      spy,
      [found("k6-warm", { linkedin: LI("nobody-here") })],
      BY
    ); /* the table's own check runs once per database object */
    const one = await run(1);
    await db.query("delete from app_state where left(key, 24) = $1", [KEPT]);
    const all = await run(200);
    assert.deepEqual([one.linked, one.reading], [1, 1], "1 kept link: one double, one statement reads the kept links");
    assert.deepEqual(
      [all.linked, all.reading],
      [200, 1],
      "200 kept links: 200 doubles, still one statement reads them"
    );
    assert.equal(
      all.statements,
      one.statements,
      `the same number of statements for 1 found person and 1 kept link as for 200 and 200 (${one.statements}): no statement per person`
    );
    const at = seen.findIndex(l => l.includes(KEPT)),
      text = seen[at],
      args = params[at];
    assert.match(
      text,
      /where lf\.key >= '@server\/person-linkedin' and lf\.key < '@server\/person-linkedio' and left\(lf\.key, 24\) = '@server\/person-linkedin\.'/,
      "the kept links are read by one range of app_state's primary key"
    );
    /* the plan, on a table of 20,000 other rows: the kept links come from the primary key's range, app_state is never scanned */
    await db.query(
      "insert into app_state (key, value, updated_by) select '@server/zz-filler.' || g, '{}'::jsonb, 't' from generate_series(1, 20000) g"
    );
    await db.query("analyze app_state");
    const plan = (await db.query(`explain (costs off) ${text}`, args)).rows.map(r => Object.values(r)[0]).join("\n");
    assert.match(
      plan,
      /Index (Only )?Scan using app_state_pkey on app_state lf\s+Index Cond: \(\(key >= '@server\/person-linkedin'::text\) AND \(key < '@server\/person-linkedio'::text\)\)/,
      plan
    );
    assert.ok(!/Seq Scan on app_state/.test(plan), `a scan of app_state:\n${plan}`);
  } finally {
    await keptCleanup(ids);
    await db.query(
      "delete from app_state where left(key, 20) = '@server/crm-doubles.' or left(key, 18) = '@server/zz-filler.'"
    );
  }
});
