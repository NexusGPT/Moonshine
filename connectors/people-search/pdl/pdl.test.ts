/* The People Data Labs connector (connectors/people-search/pdl/) on its recorded, invented replies and on the stand-in
   of lib/stand-in.ts listening on 127.0.0.1 (port 0). Nothing here reaches the vendor. Every person, company and school
   is invented (sample/invented-names.json); the key of these tests is made here, at random, and is no real key.
   Run: node --test connectors/people-search/pdl/ */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import create from "./index.ts";
import { personOf } from "./lib/map.ts";
import { planOf } from "./lib/query.ts";
import { serve } from "./lib/stand-in.ts";
import RECORDS from "./recorded/records.ts";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { rawPerson } from "../../../server/connectors/contracts/people-search.ts";
import { protectedPaths } from "../../../server/connectors/protected.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const INVENTED = JSON.parse(readFileSync(path.join(ROOT, "sample/invented-names.json"), "utf8"));
const NAMES = JSON.parse(readFileSync(path.join(HERE, "recorded/names.json"), "utf8"));
const KEY =
  "test-" + randomBytes(6).toString("hex"); /* made for this run; the stand-in accepts it, no vendor knows it */

const stands: { close(): Promise<void> }[] = [];
async function live(opts = {}, env = {}) {
  const s = await serve({ records: RECORDS, key: KEY, ...opts });
  stands.push(s);
  const c = create({ env: { APP_PDL_LIVE: "1", APP_PDL_KEY: KEY, APP_PDL_BASE: s.base, ...env } });
  return { s, c };
}
after(async () => {
  for (const s of stands) await s.close();
});

test("the contract tests pass on the recorded replies (paid switch off, no key)", async () => {
  const results = await runContract("people-search", "pdl");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of [
    "loads",
    "search",
    "getProfile",
    "not-found",
    "private-part",
    "connect-test",
    "connect-window",
    "window-calls",
    "section-values",
    "inputs-lint"
  ]) {
    assert.ok(
      results.some(r => r.test === t && r.ok),
      `${t} ran and passed`
    );
  }
});

test("every person, company and school of the recorded replies is invented (sample/invented-names.json)", () => {
  const people = new Set(INVENTED.people),
    companies = new Set<string>(INVENTED.names);
  assert.ok(RECORDS.length >= 6, `${RECORDS.length} recorded records`);
  for (const r of RECORDS) {
    assert.ok(
      people.has(
        r.full_name
          .split(" ")
          .map(w => w[0].toUpperCase() + w.slice(1))
          .join(" ")
      ),
      `full_name ${r.full_name}`
    );
    assert.ok(
      NAMES.people.some(p => p.name.toLowerCase() === r.full_name),
      `${r.full_name} is in recorded/names.json`
    );
    for (const c of [
      r.job_company_name,
      ...r.experience.map(e => e.company?.name),
      ...r.education.map(e => e.school?.name)
    ].filter(Boolean)) {
      assert.ok(
        [...companies].some(n => n.toLowerCase() === c),
        `company or school ${c}`
      );
    }
  }
});

test("the recorded replies hold no value of a private part: gender, birth date, e-mail and phone are the vendor's withheld mark (true) or absent", () => {
  for (const r of RECORDS)
    for (const f of [
      "sex",
      "birth_year",
      "birth_date",
      "work_email",
      "personal_emails",
      "mobile_phone",
      "phone_numbers",
      "emails"
    ]) {
      assert.ok(r[f] === undefined || r[f] === true || r[f] === null, `${r.id}.${f}`);
    }
});

test("personOf keeps the contract's shape only: gender, birth date, age, e-mails, phones and the raw record are dropped", () => {
  const r = {
    ...RECORDS[0],
    sex: "female",
    birth_year: 1984,
    birth_date: "1984-05-02",
    work_email: "someone@example.test",
    mobile_phone: "invented-phone",
    interests: ["sailing"]
  };
  const p = personOf(r);
  assert.equal(rawPerson.safeParse(p).success, true, JSON.stringify(rawPerson.safeParse(p).error?.issues));
  assert.deepEqual(protectedPaths(p), []);
  const text = JSON.stringify(p);
  for (const w of ["female", "1984", "example.test", "invented-phone", "sailing"])
    assert.ok(!text.includes(w), `${w} is not kept`);
});

test("personOf: names in title case, a vendor date (YYYY or YYYY-MM) as a day, a headline from title and company", () => {
  const p = personOf({
    id: "x1",
    full_name: "ysolde vantreck",
    job_title: "planner",
    job_company_name: "brivane",
    location_name: "ghent, east flanders, belgium",
    experience: [
      { title: { name: "planner" }, company: { name: "brivane" }, start_date: "2019-03", end_date: null },
      { title: { name: "assistant planner" }, company: null, start_date: "2015", end_date: "2019-02" }
    ],
    education: [{ school: { name: "lumenhal" }, degrees: ["masters"], majors: ["civil engineering"] }],
    skills: ["planning"],
    languages: [{ name: "english", proficiency: null }, "dutch"],
    linkedin_url: "example.test/in/inv1"
  });
  assert.equal(p.name, "Ysolde Vantreck");
  assert.equal(p.headline, "Planner at Brivane");
  assert.equal(p.location, "Ghent, East Flanders, Belgium");
  assert.equal(p.url, "https://example.test/in/inv1");
  assert.deepEqual(p.positions, [
    { title: "Planner", company: "Brivane", from: "2019-03-01", to: null },
    { title: "Assistant Planner", company: null, from: "2015-01-01", to: "2019-02-01" }
  ]);
  assert.deepEqual(p.education, [{ school: "Lumenhal", degree: "masters", field: "civil engineering" }]);
  assert.deepEqual(p.languages, [
    { name: "English", level: null },
    { name: "Dutch", level: null }
  ]);
});

test("planOf maps each of the seven sections to the vendor's fields, names what it cannot search, and never makes an empty query", () => {
  const one = (s, v) => planOf({ sections: { [s]: [v] } });
  assert.deepEqual(one("level", "Senior").query.bool.must, [
    { bool: { should: [{ term: { job_title_levels: "senior" } }] } }
  ]);
  assert.deepEqual(one("func", "Accounting / Auditing").query.bool.must, [
    { bool: { should: [{ term: { job_title_sub_role: "accounting" } }] } }
  ]);
  assert.deepEqual(one("func", "Engineering").query.bool.must, [
    { bool: { should: [{ term: { job_title_role: "engineering" } }] } }
  ]);
  assert.deepEqual(one("csize", "11-50 employees").query.bool.must, [
    { bool: { should: [{ term: { job_company_size: "11-50" } }] } }
  ]);
  assert.deepEqual(one("loc", "Africa").query.bool.must, [
    { bool: { should: [{ term: { location_continent: "africa" } }] } }
  ]);
  assert.deepEqual(one("loc", "Belgium").query.bool.must, [
    { bool: { should: [{ term: { location_country: "belgium" } }] } }
  ]);
  assert.deepEqual(one("lang", "Chinese - Simplified").query.bool.must, [
    { bool: { should: [{ term: { "languages.name": "chinese" } }] } }
  ]);
  /* an industry group with no vendor value of its own stands for the vendor values of the industries under it */
  assert.deepEqual(one("ind", "Accommodation and Food Services").query.bool.must, [
    { bool: { should: [{ term: { industry: "restaurants" } }, { term: { industry: "hospitality" } }] } }
  ]);
  const ct = one("ctype", "Public company");
  assert.deepEqual(ct.notSearched, [{ section: "ctype", value: "Public company" }]);
  assert.deepEqual(
    ct.query,
    { bool: { must: [{ exists: { field: "job_title" } }] } },
    "nothing searchable: people with a current job title, never an empty query"
  );
  const k = planOf({ sections: {}, keywords: "planner" });
  assert.equal(k.query.bool.must.length, 1);
  assert.ok(
    JSON.stringify(k.query).includes("experience.title.name"),
    "keywords are looked for in the titles of the past too"
  );
  assert.throws(() => planOf({ sections: { size: ["x"] } }), { code: "invalid" });
});

test("live path on the stand-in (127.0.0.1): a POST with the key in the header only, the contract's people, the next page by the vendor's scroll token", async () => {
  const { s, c } = await live({}, { APP_PDL_PAGE_SIZE: "2" });
  const p1 = await c.search({ sections: {}, keywords: "planner" });
  assert.equal(s.seen.length, 1);
  assert.equal(s.seen[0].method, "POST");
  assert.equal(s.seen[0].path, "/v5/person/search");
  assert.equal(s.seen[0].keyOk, true, "the key went in the X-Api-Key header");
  assert.ok(!JSON.stringify(s.seen[0].body).includes(KEY), "the key is not in the body");
  assert.ok(s.seen[0].body);
  assert.equal(s.seen[0].body.size, 2);
  assert.equal(p1.people.length, 2);
  assert.equal(p1.next, 2);
  const p2 = await c.search({ sections: {}, keywords: "planner", page: 2 });
  assert.ok(s.seen[1].body);
  assert.equal(typeof s.seen[1].body.scroll_token, "string", "page 2 sends the scroll token of page 1");
  assert.ok(p2.people.length >= 1);
  assert.ok(!p2.people.some(x => p1.people.some(y => y.id === x.id)), "page 2 holds other people");
  await assert.rejects(c.search({ sections: {}, keywords: "planner", page: 9 }), { code: "invalid" });
  /* a profile read by a search costs nothing more: no enrich call */
  const n = s.seen.length;
  assert.equal((await c.getProfile({ id: p1.people[0].id })).id, p1.people[0].id);
  assert.equal(s.seen.length, n);
});

test("live path: a profile not read by a search is one GET of the vendor's enrich; an unknown id is not-found", async () => {
  const { s, c } = await live();
  const p = await c.getProfile({ id: RECORDS[1].id });
  assert.equal(p.id, RECORDS[1].id);
  assert.equal(s.seen[s.seen.length - 1].method, "GET");
  assert.equal(s.seen[s.seen.length - 1].path, "/v5/person/enrich");
  await assert.rejects(c.getProfile({ id: "no-such-profile" }), { code: "not-found" });
});

test("run() takes the pages one after the other up to its maximum", async () => {
  const { c } = await live({}, { APP_PDL_PAGE_SIZE: "2" });
  const r = await c.run({ sections: {}, keywords: "planner" }, { max: 3 });
  assert.equal(r.people.length, 3);
  assert.equal(new Set(r.people.map(p => p.id)).size, 3);
  assert.ok(r.pages >= 2);
});

test("the vendor's refusals become the contract's error words, and no message holds the key", async () => {
  const cases = [
    [401, "refused"],
    [403, "refused"],
    [402, "refused"],
    [429, "rate-limited"],
    [500, "unavailable"],
    [503, "unavailable"]
  ];
  for (const [status, code] of cases) {
    const { c } = await live({ force: status });
    await assert.rejects(
      c.search({ sections: {}, keywords: "planner" }),
      e => e instanceof Error && "code" in e && e.code === code && !String(e.message).includes(KEY),
      `${status} -> ${code}`
    );
  }
  const { c } = await live({ force: 404 });
  assert.deepEqual(
    await c.search({ sections: {}, keywords: "planner" }),
    { people: [], total: 0, next: null },
    "404: nobody matched"
  );
});

test("a wrong key is refused by the stand-in; connect.test says failed with a reason, and the right key says connected", async () => {
  const { c } = await live({}, { APP_PDL_KEY: "test-wrong" });
  const t = await c.connect.test({});
  assert.equal(t.state, "failed");
  assert.match(t.reason, /refused/);
  assert.ok(!t.reason.includes("test-wrong"));
  assert.deepEqual(await c.connect.test({ key: KEY }), { state: "connected" });
});

test("paid switch on and no key: not-connected, and nothing is called", async () => {
  const s = await serve({ records: RECORDS, key: KEY });
  stands.push(s);
  const c = create({ env: { APP_PDL_LIVE: "1", APP_PDL_BASE: s.base } });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "not-connected" });
  assert.equal((await c.connect.test({})).state, "failed");
  assert.equal(s.seen.length, 0);
});

test("a typed key (connect.use) wins over the environment's, and only its last 4 characters are shown", async () => {
  const { s, c } = await live({}, { APP_PDL_KEY: "test-environment-key" });
  assert.deepEqual(c.connect.use({ key: KEY }), {
    state: "not-connected",
    last4: KEY.slice(-4),
    source: "connections"
  });
  await c.search({ sections: {}, keywords: "planner" });
  assert.equal(s.seen[s.seen.length - 1].keyOk, true);
  assert.ok(!JSON.stringify(c.connect.state()).includes(KEY));
});

test("paid switch off: the recorded replies answer, no address is called, and connect.test says why it did not test", async () => {
  const s = await serve({ records: RECORDS, key: KEY });
  stands.push(s);
  const c = create({ env: { APP_PDL_KEY: KEY, APP_PDL_BASE: s.base } });
  assert.match(c.label, /recorded/);
  assert.ok((await c.search({ sections: {}, keywords: "planner" })).people.length > 0);
  const t = await c.connect.test({});
  assert.equal(t.state, "failed");
  assert.match(t.reason, /paid switch/);
  assert.equal(s.seen.length, 0);
});

test("an address other than the vendor's or 127.0.0.1 is refused before any call", async () => {
  const c = create({ env: { APP_PDL_LIVE: "1", APP_PDL_KEY: KEY, APP_PDL_BASE: "http://example.test/v5" } });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "invalid", message: /APP_PDL_BASE/ });
});

test("cost answers credits: a search costs at most one page, a profile one credit", async () => {
  const c = create({ env: { APP_PDL_PAGE_SIZE: "25" } });
  assert.deepEqual(await c.cost({ action: "search" }), { amount: 25, unit: "credits" });
  assert.deepEqual(await c.cost({ action: "profile" }), { amount: 1, unit: "credits" });
});

test("the live check refuses to run without the paid switch and a key", async () => {
  const { checkLive } = await import("./live-check/check.ts");
  const r = await checkLive({ env: {} });
  assert.equal(r.ran, false);
  assert.ok(r.reason != null);
  assert.match(r.reason, /APP_PDL_LIVE.*APP_PDL_KEY|APP_PDL_KEY.*APP_PDL_LIVE/);
});

test("the live check's steps all pass against the stand-in on 127.0.0.1", async () => {
  const { checkLive } = await import("./live-check/check.ts");
  const s = await serve({ records: [...RECORDS, ...RECORDS.map(r => ({ ...r, id: r.id + "-b" }))], key: KEY });
  stands.push(s);
  const r = await checkLive({ env: { APP_PDL_LIVE: "1", APP_PDL_KEY: KEY, APP_PDL_BASE: s.base } });
  assert.equal(r.ran, true);
  assert.ok(r.checks);
  assert.deepEqual(
    r.checks.filter(c => !c.ok),
    []
  );
  assert.ok(
    r.checks.some(c => c.words.startsWith("run pages: page 2")),
    "page 2 was read"
  );
});
