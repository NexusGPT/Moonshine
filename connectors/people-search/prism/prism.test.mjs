/* The prism people-search connector on its recorded replies (recorded/, invented data written by hand in the service's shape)
   and on a stand-in on 127.0.0.1 (recorded/stand-in.mjs, port 0). Nothing leaves this machine: any other address throws.
   Run: node --test connectors/people-search/prism/prism.test.mjs */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import contract from "../../../server/connectors/contracts/people-search.mjs";
import create, { KEY_VAR, BASE_VAR, LIVE_VAR, KEY_FILE_VAR, PAGE } from "./index.mjs";
import { startStandIn } from "./recorded/stand-in.mjs";

{ const real = globalThis.fetch; globalThis.fetch = async (url, init) => { if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init); throw new Error("a test asked an outside address"); }; }

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "prism", "test", "k3y", "5512"].join("-");
const S = await startStandIn();
after(() => S.stop());
const NO_FILE = new URL("./no-such-prism-key-file", import.meta.url).pathname;
const env = (extra = {}) => ({ [KEY_VAR]: KEY, [BASE_VAR]: S.base, [KEY_FILE_VAR]: NO_FILE, [LIVE_VAR]: "1", ...extra });
const live = (extra = {}) => create({ settings: {}, env: env(extra) });
const ID = "per_a1b2c3d4e5f6a7b8c9d0e1f2";

test("the kind's contract tests pass on the recorded replies", async () => {
  const results = await runContract("people-search", "prism");
  assert.deepEqual(results.filter((r) => !r.ok).map((r) => `${r.test}: ${r.detail}`), []);
});

test("the paid switch off: search, getProfile and similar answer not-connected naming the switch, and no request is sent", async () => {
  for (const off of [undefined, "0", "false", ""]) {
    const e = env(); if (off === undefined) delete e[LIVE_VAR]; else e[LIVE_VAR] = off;
    const c = await create({ settings: {}, env: e });
    S.calls.length = 0;
    const named = (x) => x.code === "not-connected" && x.message.includes(LIVE_VAR);
    await assert.rejects(c.search({ sections: {}, keywords: "planner" }), named);
    await assert.rejects(c.getProfile({ id: ID }), named);
    await assert.rejects(c.similar({ id: ID }), named);
    assert.equal(S.calls.length, 0, `requests sent with the switch ${JSON.stringify(off)}`);
  }
});

test("a search: fast, the core's page, no e-mail, a new Idempotency-Key, the key in the Authorization header only", async () => {
  const c = await live();
  S.calls.length = 0;
  await c.search({ sections: { loc: ["Belgium"], level: ["Senior"], lang: ["Dutch"] }, keywords: "planner" });
  await c.search({ sections: {}, keywords: "planner" });
  const [a, b] = S.calls;
  assert.equal(a.method, "POST"); assert.equal(a.path, "/api/v1/searches");
  assert.equal(a.auth, `Bearer ${KEY}`);
  assert.equal(a.body.mode, "fast"); assert.equal(a.body.max_results, PAGE); assert.equal(a.body.include_email, false);
  assert.deepEqual(a.body.requirements, { locations: ["Belgium"] }); assert.deepEqual(a.body.preferences, { seniority: ["senior"] });
  assert.match(a.body.query, /planner.*Senior.*Belgium.*Dutch/);
  assert.equal(JSON.stringify(a.body).includes(KEY), false);
  assert.match(a.idem, /^[0-9a-f-]{36}$/); assert.notEqual(a.idem, b.idem);
  const typed = KEY.replace("5512", "7720");
  const t = await create({ settings: {}, env: env(), typedKey: () => typed });
  await t.search({ sections: {}, keywords: "planner" });
  assert.equal(S.calls.at(-1).auth, `Bearer ${typed}`, "a key typed on Connections wins over the server's setting");
});

test("a redirect is refused: the key never follows it", async () => {
  const c = await live({ [BASE_VAR]: S.base.replace("/api/v1", "/moved") });
  S.calls.length = 0;
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), (e) => e.code === "refused" && !e.message.includes(KEY));
  assert.deepEqual(S.calls.map((x) => x.path), ["/moved/searches"], "the redirect's target is never asked");
});

test("the allow-list: a picture address, an e-mail, a score and an intent band in the answer never come out", async () => {
  const c = await live();
  const raw = S.recorded("search-page1.json").results[0];
  assert.ok(raw.photo_url && raw.email && raw.match_reason, "the recorded reply holds them");
  const s = await c.search({ sections: {}, keywords: "planner" });
  const p = await c.getProfile({ id: ID });
  const sim = await c.similar({ id: ID });
  for (const out of [s, p, sim]) {
    const t = JSON.stringify(out);
    for (const bad of ["pics.invalid", "mail.invalid", "Invented reason", "likely", "Invented note"]) assert.equal(t.includes(bad), false, bad);
  }
  assert.deepEqual(Object.keys(p).sort(), ["education", "headline", "id", "languages", "location", "name", "positions", "skills", "url"]);
  assert.equal(contract.functions.getProfile.output.safeParse(p).success, true);
  assert.deepEqual(p.positions[1], { title: "Site assistant", company: "Lumenhal", from: "2017-01-01", to: "2021-02-01" });
});

test("the error codes: too_many_running waits Retry-After; a 500 is sent once more with the same key; a 402 never; unauthorized on the window's test", async () => {
  const c = await live();
  S.script.push({ status: 429, file: "error-429.json", headers: { "retry-after": "12" } });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), (e) => e.code === "rate-limited" && /12 seconds/.test(e.message));
  S.calls.length = 0;
  S.script.push({ status: 500, file: "error-500.json" });
  const r = await c.search({ sections: {}, keywords: "planner" });
  assert.equal(r.people.length, 3);
  assert.equal(S.calls.length, 2); assert.equal(S.calls[0].idem, S.calls[1].idem);
  S.calls.length = 0;
  S.script.push({ status: 402, file: "error-402.json" });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), (e) => e.code === "refused" && /no credits left/.test(e.message));
  assert.equal(S.calls.length, 1);
  S.script.push({ status: 401, file: "error-401.json" });
  const t = await c.connect.test({ key: KEY.replace("5512", "0000") });
  assert.equal(t.state, "failed"); assert.match(t.reason, /wrong or revoked/); assert.equal(t.reason.includes(KEY), false);
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
  await assert.rejects(c.similar({ id: "rn-inv-1" }), (e) => e.code === "invalid" && /per_/.test(e.message));
});
