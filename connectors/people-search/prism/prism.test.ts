/* The prism people-search connector on its recorded replies (recorded/, invented data written by hand in the service's shape)
   and on a stand-in on 127.0.0.1 (recorded/stand-in.ts, port 0). Nothing leaves this machine: any other address throws.
   Run: node --test connectors/people-search/prism/prism.test.ts */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import contract, { LIMITS } from "../../../server/connectors/contracts/people-search.ts";
import { failOf } from "../../../server/app/found/people-connector.ts";
import create, { KEY_VAR, BASE_VAR, KEY_FILE_VAR, PAGE, EXCLUDE_MAX, BASE, SEARCH_TIMEOUT_MS } from "./index.ts";
import { photoOf } from "./lib/person.ts";
import { startStandIn } from "./recorded/stand-in.ts";
import { cardOf, STATE_WORDS } from "../../../server/app/usecases/connections/connector-keys.ts";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "prism", "test", "k3y", "5512"].join("-");
const S = await startStandIn();
after(() => S.stop());
const NO_FILE = new URL("./no-such-prism-key-file", import.meta.url).pathname;
const env = (extra: { [name: string]: string } = {}): { [name: string]: string } => ({
  [KEY_VAR]: KEY,
  [BASE_VAR]: S.base,
  [KEY_FILE_VAR]: NO_FILE,
  ...extra
});
const live = (extra: { [name: string]: string } = {}) => create({ settings: {}, env: env(extra) });
const ID = "per_a1b2c3d4e5f6a7b8c9d0e1f2";

test("the kind's contract tests pass on the recorded replies", async () => {
  const results = await runContract("people-search", "prism");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
});

test("a key is all it needs: a search and a similar search run with no other setting on the server", async () => {
  const c = await live();
  S.calls.length = 0;
  assert.ok((await c.search({ sections: {}, keywords: "planner" })).people.length > 0);
  assert.ok((await c.similar({ id: ID })).people.length > 0);
  assert.ok(S.calls.length > 0);
  assert.equal("paid" in c.connect, false, "nothing else to turn on");
});

test("a search: fast, the core's page, no e-mail, a new Idempotency-Key, the key in the Authorization header only", async () => {
  const c = await live();
  S.calls.length = 0;
  await c.search({ sections: { loc: ["Belgium"], level: ["Senior"], lang: ["Dutch"] }, keywords: "planner" });
  await c.search({ sections: {}, keywords: "planner" });
  const [a, b] = S.calls;
  assert.equal(a.method, "POST");
  assert.equal(a.path, "/api/v1/searches");
  assert.equal(a.auth, `Bearer ${KEY}`);
  assert.equal(a.body.mode, "fast");
  assert.equal(a.body.max_results, PAGE);
  assert.equal(a.body.include_email, false);
  assert.deepEqual(a.body.requirements, { locations: ["Belgium"] });
  assert.deepEqual(a.body.preferences, { seniority: ["senior"] });
  assert.match(a.body.query, /planner.*Senior.*Belgium.*Dutch/);
  assert.equal(JSON.stringify(a.body).includes(KEY), false);
  assert.ok(typeof a.idem === "string");
  assert.match(a.idem, /^[0-9a-f-]{36}$/);
  assert.notEqual(a.idem, b.idem);
  const typed = KEY.replace("5512", "7720");
  const t = await create({ settings: {}, env: env(), typedKey: () => typed });
  await t.search({ sections: {}, keywords: "planner" });
  assert.equal(
    S.calls[S.calls.length - 1].auth,
    `Bearer ${typed}`,
    "a key typed on Connections wins over the server's setting"
  );
});

test("paging: a page's next is the id of its search, which the next page continues; a short page names the next, and so does one empty page; two empty pages in a row end the search", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner" },
    none = { ...S.recorded("search-more.json"), results: [] };
  const first = S.recorded("search-page1.json").id,
    more = S.recorded("search-more.json").id;
  S.calls.length = 0;
  const one = await c.search(q);
  assert.ok(one.people.length > 0 && one.people.length < PAGE);
  assert.equal(one.next, first, "a short page is not the end");
  S.script.push({ status: 200, body: none });
  assert.ok(one.next);
  const two = await c.search({ ...q, page: one.next });
  assert.deepEqual(
    [two.next, S.calls[1].path, S.calls[1].body],
    [`${more}.1`, `/api/v1/searches/${first}/more`, { max_results: PAGE }],
    "one empty page is not the end"
  );
  assert.ok(two.next);
  const three = await c.search({ ...q, page: two.next });
  assert.ok(three.people.length > 0, "people after an empty page");
  assert.equal(S.calls[2].path, `/api/v1/searches/${more}/more`);
  S.script.push({ status: 200, body: none }, { status: 200, body: none });
  assert.ok(three.next);
  const four = await c.search({ ...q, page: three.next });
  assert.equal(four.next, `${more}.1`, "the count of empty pages starts again after anyone");
  assert.ok(four.next);
  const end = await c.search({ ...q, page: four.next });
  assert.deepEqual([end.people.length, end.next], [0, null], "two empty pages in a row are the end");
});

test("nothing of a chain is kept in the connector: a new one (a restart) goes on from the cursor; a page number past 1, or a cursor it never names, is refused with no call", async () => {
  const one = await (await live()).search({ sections: {}, keywords: "planner" });
  S.calls.length = 0;
  assert.ok(one.next);
  const again = await (await live()).search({ sections: {}, keywords: "planner", page: one.next });
  assert.equal(S.calls[0].path, `/api/v1/searches/${one.next}/more`);
  assert.ok(again.people.length > 0);
  S.calls.length = 0;
  const c = await live();
  for (const page of [2, "../balance", `${one.next}/x`, `${one.next}.0`, "per_a1b2c3d4e5f6a7b8c9d0e1f2"]) {
    await assert.rejects(c.search({ sections: {}, keywords: "planner", page }), { code: "invalid" }, String(page));
  }
  assert.equal(S.calls.length, 0, "no call for a page this connector did not name");
});

test("a run's parts: the first page leaves out the run's exclude, the service's own ids only, the last 1000 of them; a next page sends none (the service's chain holds them); never more people than the run's size", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner" };
  const ids = Array.from({ length: EXCLUDE_MAX + 1 }, (_, n) => `per_${n.toString(16).padStart(24, "0")}`);
  /* ids the service never gives, among the last 1000: any of them would make the whole search a 400 */
  const mixed = [
    ...ids.slice(0, 990),
    "crm-inv-1",
    ...ids.slice(990, 995),
    "PER_0000AAAAAAAAAAAAAAAAAAAA",
    "per_short",
    ...ids.slice(995)
  ];
  S.calls.length = 0;
  const one = await c.search({ ...q, exclude: mixed, size: 7 });
  assert.ok(one.next);
  await c.search({ ...q, page: one.next, exclude: ids, size: 3 });
  await c.search({ ...q, exclude: [], size: 500 });
  await c.search(q);
  const [a, b, d, e] = S.calls;
  assert.deepEqual(
    [a.body.exclude_person_ids, a.body.max_results],
    [ids.slice(-EXCLUDE_MAX), 7],
    "per_ ids only, the last 1000; the room left"
  );
  assert.deepEqual(b.body, { max_results: 3 }, "a next page takes max_results only");
  assert.deepEqual(
    ["exclude_person_ids" in d.body, d.body.max_results],
    [false, PAGE],
    "nobody to leave out: no list; a size over the page: the page"
  );
  assert.deepEqual(
    ["exclude_person_ids" in e.body, e.body.max_results],
    [false, PAGE],
    "no run parts: the page as before"
  );
});

test("a brief outage is sent once more with the same key: a 502, 503 or 504, a dropped connection, a search that failed with search_unavailable; never twice, and never another failure", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner" };
  const failed = code => ({
    ...S.recorded("search-page1.json"),
    status: "failed",
    results: null,
    error: "Invented words.",
    failure: { code, message: "Invented words." }
  });
  for (const first of [
    { status: 502, body: "" },
    { status: 503, body: "" },
    { status: 504, body: "" },
    { drop: true },
    { status: 200, body: failed("search_unavailable") }
  ]) {
    S.calls.length = 0;
    S.script.push(first);
    assert.equal((await c.search(q)).people.length, 3, JSON.stringify(first));
    assert.equal(S.calls.length, 2);
    assert.equal(S.calls[0].idem, S.calls[1].idem);
  }
  S.calls.length = 0;
  S.script.push({ status: 503, body: "" }, { drop: true });
  await assert.rejects(c.search(q), { code: "unavailable", message: /could not be reached/ });
  assert.equal(S.calls.length, 2, "once more, never twice");
  for (const once of [
    { status: 200, body: failed("timed_out") },
    { status: 501, body: "" },
    { status: 402, file: "error-402.json" }
  ]) {
    S.calls.length = 0;
    S.script.push(once);
    await assert.rejects(c.search(q));
    assert.equal(S.calls.length, 1, `${JSON.stringify(once).slice(0, 60)} is not sent again`);
  }
  S.calls.length = 0;
  S.script.push({ status: 402, truncate: true });
  await assert.rejects(c.search(q), { code: "refused", message: /answered 402/ });
  assert.equal(S.calls.length, 1, "a 402 whose body is cut off is a 402: never sent again");
});

test("a search the service answers as still running (202 on a retry with the same key) is read again until done, so the people it charged are shown; the connector waits past the service's 120 seconds", async () => {
  assert.ok(SEARCH_TIMEOUT_MS > 120000, "the service lets a fast search run 120 seconds");
  const c = await live(),
    q = { sections: {}, keywords: "planner" },
    page = S.recorded("search-page1.json");
  const running = { ...page, status: "running", completed_at: null, credits_charged: null, results: null };
  S.calls.length = 0;
  S.script.push(
    { status: 502, body: "" },
    { status: 202, body: running },
    { status: 200, body: running },
    { status: 200, body: page }
  );
  const r = await c.search(q);
  assert.equal(r.people.length, 3);
  assert.deepEqual(
    S.calls.map(x => `${x.method} ${x.path}`),
    [
      "POST /api/v1/searches",
      "POST /api/v1/searches",
      `GET /api/v1/searches/${page.id}`,
      `GET /api/v1/searches/${page.id}`
    ]
  );
  assert.equal(S.calls[0].idem, S.calls[1].idem);
  assert.equal(S.calls[2].idem, null, "reading a search again uses no credits");
  S.calls.length = 0;
  S.script.push({ status: 202, body: running }, { status: 200, body: page });
  assert.equal((await c.similar({ id: ID })).people.length, 3, "a search like one person too");
  assert.equal(S.calls[S.calls.length - 1].method, "GET");
});

test("similar(): the run's exclude (the service's own ids, the last 1000) and its place go to the service, never more people than its size; cost() is the service's credits", async () => {
  const c = await live(),
    other = "per_0123456789abcdef01234567";
  S.calls.length = 0;
  await c.similar({
    id: ID,
    exclude: [
      other,
      "crm-inv-1",
      ...Array.from({ length: EXCLUDE_MAX }, (_, n) => `per_${n.toString(16).padStart(24, "0")}`)
    ],
    size: 4,
    place: ["ghent, belgium", "ghent"]
  });
  const b = S.calls[0].body;
  assert.deepEqual(
    [
      b.like_person_ids,
      b.max_results,
      b.requirements,
      b.exclude_person_ids.length,
      b.exclude_person_ids.includes("crm-inv-1"),
      b.exclude_person_ids.includes(other)
    ],
    [[ID], 4, { locations: ["ghent, belgium", "ghent"] }, EXCLUDE_MAX, false, false]
  );
  await assert.rejects(
    c.similar({ id: ID, place: Array.from({ length: 26 }, (_, n) => `Invented town ${n}`) }),
    { code: "invalid", message: /25 or fewer/ },
    "more places than the service takes are refused, never dropped"
  );
  await assert.rejects(
    c.similar({ id: ID, place: ["x".repeat(201)] }),
    { code: "invalid" },
    "a place longer than the service takes is refused"
  );
  assert.equal(S.calls.length, 1, "a refused call asks nothing");
  assert.deepEqual(
    [await c.cost({ action: "similar" }), await c.cost({ action: "search" }), await c.cost({ action: "profile" })],
    [
      { amount: PAGE, unit: "credits" },
      { amount: PAGE, unit: "credits" },
      { amount: 1, unit: "credits" }
    ]
  );
});

test("similar(): one language goes to the service as a requirement, so it filters before it charges; several are any one of them, which the service cannot ask", async () => {
  const c = await live();
  S.calls.length = 0;
  await c.similar({ id: ID, languages: ["dutch"], place: ["ghent, belgium"] });
  await c.similar({ id: ID, languages: ["Chinese - Simplified"] });
  await c.similar({ id: ID, languages: ["dutch", "french"] });
  assert.deepEqual(
    S.calls.map(x => x.body.requirements ?? null),
    [
      { locations: ["ghent, belgium"], languages: [{ language: "dutch" }] },
      { languages: [{ language: "Chinese" }] },
      null
    ]
  );
});

test("a run's page key: the paid ask carries it as its Idempotency-Key; a poll that does not answer is busy, so the run asks the same page again with the same key and the service answers the same search", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner", key: "page-invented-key-0001" },
    page = S.recorded("search-page1.json");
  const running = { ...page, status: "running", completed_at: null, credits_charged: null, results: null };
  S.calls.length = 0;
  S.script.push({ status: 202, body: running }, { drop: true }, { drop: true });
  await assert.rejects(c.search(q), { code: "busy" }, "the search goes on at the service: a wait, not a failure");
  S.script.push({ status: 200, body: page });
  assert.equal((await c.search(q)).people.length, 3);
  const asks = S.calls.filter(x => x.method === "POST");
  assert.deepEqual(
    asks.map(x => x.idem),
    [q.key, q.key],
    "the same key both times: the service answers the same search and charges once"
  );
  S.calls.length = 0;
  S.script.push({
    status: 202,
    body: { ...running, status: "failed", failure: { code: "search_failed", message: "invented" } }
  });
  await assert.rejects(c.search(q), { code: "unavailable" }, "a search that failed is not a wait");
});

test("the two monthly limits say what they are; only a lack of credits shows the out-of-credits sentence, whatever words the service's details and field hold", async () => {
  const c = await live(),
    said: { [code: string]: { message: string; outOfCredits: boolean } } = {};
  const details = { credits_needed: 25, credits_used: 990, credits_limit: 1000 };
  for (const code of ["insufficient_credits", "spending_limit_reached", "monthly_cap_reached"]) {
    S.script.push({
      status: 402,
      body: {
        error: { code, message: "Invented words about credits.", param: "credits", details, request_id: "req_inv402" }
      }
    });
    const e = await c.search({ sections: {}, keywords: "planner" }).catch(x => x);
    assert.equal(e.code, "refused");
    assert.deepEqual([e.details, e.param, e.requestId], [details, "credits", "req_inv402"], "kept on the error");
    said[code] = { message: e.message, outOfCredits: failOf(e).outOfCredits === true };
  }
  assert.deepEqual(
    Object.values(said).map(x => x.outOfCredits),
    [true, false, false]
  );
  assert.match(said.spending_limit_reached.message, /monthly spending limit/);
  assert.match(said.monthly_cap_reached.message, /monthly cap .* 1st of the month/);
  for (const code of ["spending_limit_reached", "monthly_cap_reached"])
    assert.doesNotMatch(said[code].message, /add credits/);
});

test("an error keeps the service's references on the error: the Request-Id, the param, the details, a failed search's failure; its sentence names the request id only", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner" };
  S.script.push({
    status: 400,
    body: {
      error: {
        code: "invalid_request",
        message: "Invented words.",
        param: "requirements.locations[0]",
        request_id: "req_inv400"
      }
    }
  });
  const a = await c.search(q).catch(x => x);
  assert.deepEqual([a.code, a.requestId, a.param], ["refused", "req_inv400", "requirements.locations[0]"]);
  assert.match(a.message, /a field of it is missing or invalid \(request req_inv400\)$/);
  S.script.push({
    status: 402,
    headers: { "request-id": "req_inv_header" },
    body: {
      error: {
        code: "spending_limit_reached",
        message: "Invented words.",
        details: { needed: 25, limit: 1000, used: 990 },
        request_id: "req_inv_body"
      }
    }
  });
  const b = await c.search(q).catch(x => x);
  assert.deepEqual(
    [b.requestId, b.details],
    ["req_inv_header", { needed: 25, limit: 1000, used: 990 }],
    "the header's id first"
  );
  assert.match(b.message, /next month \(request req_inv_header\)$/);
  S.script.push({
    status: 200,
    headers: { "request-id": "req_inv_failed" },
    body: {
      ...S.recorded("search-page1.json"),
      status: "failed",
      results: null,
      error: "Invented words.",
      failure: { code: "timed_out", message: "Invented words." }
    }
  });
  const f = await c.search(q).catch(x => x);
  assert.deepEqual(
    [f.code, f.requestId, f.failure],
    ["unavailable", "req_inv_failed", { code: "timed_out", message: "Invented words." }]
  );
  assert.match(f.message, /failed at the people search \(request req_inv_failed\)$/);
});

test("a redirect is refused: the key never follows it", async () => {
  const c = await live({ [BASE_VAR]: S.base.replace("/api/v1", "/moved") });
  S.calls.length = 0;
  await assert.rejects(
    c.search({ sections: {}, keywords: "planner" }),
    e => e instanceof Error && "code" in e && e.code === "refused" && !e.message.includes(KEY)
  );
  assert.deepEqual(
    S.calls.map(x => x.path),
    ["/moved/searches"],
    "the redirect's target is never asked"
  );
});

test("the allow-list: an e-mail, an intent band and the feedback in the answer never come out", async () => {
  const c = await live();
  const raw = S.recorded("search-page1.json").results[0];
  assert.ok(raw.email && raw.intent, "the recorded reply holds them");
  const s = await c.search({ sections: {}, keywords: "planner" });
  const p = await c.getProfile({ id: ID });
  const sim = await c.similar({ id: ID });
  for (const out of [s, p, sim]) {
    const t = JSON.stringify(out);
    for (const bad of ["mail.invalid", "likely", "open_to_work", "Invented note"])
      assert.equal(t.includes(bad), false, bad);
  }
  assert.deepEqual(
    Object.keys(p).sort(),
    [
      "education",
      "headline",
      "id",
      "languages",
      "location",
      "name",
      "positions",
      "skills",
      "summary",
      "totalYears",
      "url"
    ],
    "a photo on another host: no picture"
  );
  assert.equal(contract.functions.getProfile.output.safeParse(p).success, true);
  assert.deepEqual(p.positions[1], {
    title: "Site assistant",
    company: "Lumenhal",
    from: "2017-01-01",
    to: "2021-02-01",
    current: false
  });
});

test("what the service already judged reaches the contract's person: photo_url as picture (https only), match score and reason and the checked requirements and preferences as fit, the summary, the total years and a role's description", async () => {
  const c = await live();
  const [a, b, n] = (await c.search({ sections: {}, keywords: "planner" })).people;
  assert.equal(a.picture, "https://media.licdn.com/dms/image/invented-prism-person-1");
  assert.deepEqual(
    [a.summary, a.totalYears, a.positions[0].description],
    ["Invented summary: planner of site work.", 8, "Invented description: plans the site works of three teams."]
  );
  assert.equal("description" in a.positions[1], false, "a role with no description has none");
  assert.deepEqual(a.fit, {
    score: 88,
    reason: "Invented reason: plans site work.",
    checks: [
      { field: "requirement", label: "locations: Belgium", verdict: "met", evidence: "Ghent, Belgium" },
      { field: "requirement", label: "skills: Scheduling", verdict: "met", evidence: "Scheduling" },
      { field: "preference", label: "seniority: senior", verdict: "not_shown", evidence: null },
      {
        field: "preference",
        label: "industries: construction",
        verdict: "not_met",
        evidence: "Invented industry: logistics"
      }
    ]
  });
  assert.equal("picture" in b, false, "a plain http picture is left out");
  assert.deepEqual(
    b.fit,
    { score: 74, reason: "Invented reason: plans works on site.", checks: [] },
    "a verdict word the contract does not know is left out"
  );
  assert.deepEqual(
    ["picture", "summary", "totalYears", "fit"].filter(k => k in n),
    [],
    "nothing judged, no picture, no summary, no years: none of the four"
  );
  const row = S.recorded("search-page1.json").results[0];
  S.script.push({
    status: 200,
    body: {
      ...S.recorded("search-page1.json"),
      results: [
        {
          ...row,
          summary: "s".repeat(6000),
          requirements: [{ requirement: `skills: ${"k".repeat(400)}`, verdict: "met", evidence: null }]
        }
      ]
    }
  });
  const [long] = (await c.search({ sections: {}, keywords: "planner" })).people;
  assert.ok(long.summary && long.fit);
  assert.deepEqual(
    [long.summary.length, long.summary.at(-1), long.fit.checks[0].label.length],
    [LIMITS.summary, "…", LIMITS.label],
    "a text past the contract's limit is cut to it"
  );
  assert.equal(
    contract.functions.search.output.safeParse({ people: [a, b, n, long], total: null, next: null }).success,
    true
  );
});

test("a picture only where the service keeps its photos: https on LinkedIn's image host, or on the base's own host under its /photos/ (a self-hosted base too); another host, plain http, a look-alike host, another port or a user part gives none", async () => {
  const b = new URL(S.base),
    at = rest => `${b.host}${b.pathname}${rest}`,
    own = `https://${at("/photos/per_invented-a.jpg")}`;
  const urls = [
    "https://media.licdn.com/dms/image/invented-a",
    own,
    `https://${at("/people/invented-b.jpg")}`,
    `https://${at("/photos/../keys")}`,
    `http://${at("/photos/invented-c.jpg")}`,
    "https://pics.example.com/invented-d.jpg",
    "http://media.licdn.com/dms/image/invented-e",
    "https://media.licdn.com.example.com/invented-f",
    "https://evilmedia.licdn.com/invented-g",
    "https://media-licdn.com/invented-h",
    "https://media.licdn.com@pics.example.com/invented-i",
    "https://media.licdn.com:8443/invented-j",
    "media.licdn.com/dms/image/invented-k"
  ];
  const row = S.recorded("search-page1.json").results[0];
  S.script.push({
    status: 200,
    body: {
      ...S.recorded("search-page1.json"),
      results: urls.map((photo_url, i) => ({ ...row, id: `per_${String(i).padStart(24, "0")}`, photo_url }))
    }
  });
  const got = (await (await live()).search({ sections: {}, keywords: "planner" })).people.map(p => p.picture ?? null);
  assert.deepEqual(got, [urls[0], own, ...urls.slice(2).map(() => null)]);
  assert.equal(
    photoOf("https://prism.example.org/api/v1/photos/invented-l", "https://prism.example.org/api/v1"),
    "https://prism.example.org/api/v1/photos/invented-l",
    "a self-hosted base"
  );
  assert.equal(
    photoOf(`${BASE}/photos/invented-l`, "https://prism.example.org/api/v1"),
    null,
    "the default base's host is not a self-hosted base's"
  );
  assert.equal(photoOf(`${BASE}/photos/invented-l`, BASE), `${BASE}/photos/invented-l`, "the default base");
});

test("a language's level is the profile's own, in the words the person screens show; a language the profile does not list is not added", async () => {
  const c = await live();
  const s = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(s.people[0].languages, [
    { name: "Dutch", level: "NATIVE_OR_BILINGUAL" },
    { name: "English", level: "PROFESSIONAL_WORKING" }
  ]);
  assert.deepEqual(
    (await c.getProfile({ id: ID })).languages.map(l => l.level),
    [null, null, null],
    "no language_details: no level"
  );
});

test("the error codes: too_many_running waits Retry-After; a 500 is sent once more with the same key; a 402 never; unauthorized on the window's test", async () => {
  const c = await live();
  S.script.push({ status: 429, file: "error-429.json", headers: { "retry-after": "12" } });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "busy", message: /12 seconds/ });
  S.calls.length = 0;
  S.script.push({ status: 500, file: "error-500.json" });
  const r = await c.search({ sections: {}, keywords: "planner" });
  assert.equal(r.people.length, 3);
  assert.equal(S.calls.length, 2);
  assert.equal(S.calls[0].idem, S.calls[1].idem);
  S.calls.length = 0;
  S.script.push({ status: 402, file: "error-402.json" });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), {
    code: "refused",
    message: /no credits left/
  });
  assert.equal(S.calls.length, 1);
  S.script.push({ status: 401, file: "error-401.json" });
  const t = await c.connect.test({ key: KEY.replace("5512", "0000") });
  assert.equal(t.state, "failed");
  assert.match(t.reason, /wrong or revoked/);
  assert.equal(t.reason.includes(KEY), false);
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
  await assert.rejects(c.similar({ id: "rn-inv-1" }), { code: "invalid", message: /per_/ });
});

test("busy, so a run waits: 429 too_many_running and rate_limited, 409 search_running, with the Retry-After seconds; another 429 or 409 is not", async () => {
  const c = await live(),
    q = { sections: {}, keywords: "planner" };
  const refusals: [number, string][] = [
    [429, "too_many_running"],
    [429, "rate_limited"],
    [409, "search_running"]
  ];
  for (const [status, code] of refusals) {
    S.script.push({ status, headers: { "retry-after": "10" }, body: { error: { code, message: "Invented words." } } });
    await assert.rejects(
      c.search(q),
      e => e instanceof Error && "code" in e && "retryAfter" in e && e.code === "busy" && e.retryAfter === 10,
      code
    );
  }
  S.script.push(
    { status: 409, body: { error: { code: "idempotency_key_reused", message: "Invented words." } } },
    { status: 429, body: "" }
  );
  await assert.rejects(c.search(q), { code: "refused" });
  await assert.rejects(c.search(q), { code: "rate-limited" });
  /* a code with another status than its own is read by that status: never busy */
  const crossed: [number, string, string][] = [
    [500, "too_many_running", "unavailable"],
    [503, "search_running", "unavailable"],
    [409, "rate_limited", "refused"],
    [429, "search_running", "rate-limited"],
    [409, "too_many_running", "refused"]
  ];
  for (const [status, code, word] of crossed) {
    const answer = { status, body: { error: { code, message: "Invented words." } } };
    S.script.push(answer, answer); /* a 5xx is sent once more */
    await assert.rejects(c.search(q), e => e instanceof Error && "code" in e && e.code === word, `${status} ${code}`);
    S.script.length = 0;
  }
});

test("it takes a place as the recruiter typed it: the service gets that very text", async () => {
  const c = await live();
  assert.equal(c.typedPlaces, true);
  S.script.push({ body: { id: "s", status: "done", results: [] } });
  await c.search({ sections: { loc: ["London"] } });
  assert.match(JSON.stringify(S.calls.at(-1)), /"locations":\["London"\]/);
});

test("fewer credits than a page: asked once more for the people they pay for, under a new key that is the same on a retry; nothing left is said as before", async () => {
  const c = await live(),
    short = (available: number) => ({
      status: 402,
      body: { error: { code: "insufficient_credits", message: "Invented words.", details: { needed: 25, available } } }
    }),
    asked = () => S.calls.map(x => [x.path.split("/").at(-1), x.body.max_results, x.idem]);
  const asks: [string, (key: string) => Promise<{ people: unknown[] }>][] = [
    ["searches", key => c.search({ sections: {}, keywords: "planner", key })],
    [
      "more",
      key =>
        c.search({
          sections: {},
          keywords: "planner",
          page: ["00000000", "0000", "4000", "9000", "000000000001"].join("-"),
          key
        })
    ],
    ["searches", key => c.similar({ id: ID, key })]
  ];
  for (const [route, ask] of asks) {
    S.calls.length = 0;
    S.script.push(short(10));
    assert.ok((await ask("page-inv-0")).people.length > 0, route);
    assert.deepEqual(asked(), [
      [route, 25, "page-inv-0"],
      [route, 10, "page-inv-0-10"]
    ]);
  }
  /* one more ask, never a loop */
  S.calls.length = 0;
  S.script.push(short(10), short(4));
  await assert.rejects(asks[0][1]("page-inv-1"), e => failOf(e).outOfCredits === true);
  assert.equal(S.calls.length, 2);
  S.calls.length = 0;
  S.script.push(short(0));
  await assert.rejects(asks[0][1]("page-inv-2"), e => failOf(e).outOfCredits === true);
  assert.equal(S.calls.length, 1, "nothing left: nothing more is asked");
});

test("the Connections card does not wait for a key the server's setting gives the connector; with none, it waits", async () => {
  const cardWith = async e =>
    cardOf(
      {
        kind: "people-search",
        name: "prism",
        label: "Prism",
        dir: new URL(".", import.meta.url).pathname,
        connector: await create({ settings: {}, env: e })
      },
      {},
      { env: {} }
    );
  assert.equal((await cardWith(env())).state, STATE_WORDS.connected, `${KEY_VAR} set: the key the connector uses`);
  const none = env();
  delete none[KEY_VAR];
  assert.equal((await cardWith(none)).state, STATE_WORDS.waits);
});
