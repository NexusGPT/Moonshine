/* The renidly people-search connector on its recorded replies (recorded/, invented data written by hand in the provider's
   shape) and on a stand-in on 127.0.0.1 (recorded/stand-in.ts, port 0). Nothing leaves this machine: any other address throws.
   Run: node --test connectors/people-search/renidly/renidly.test.ts */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import contract from "../../../server/connectors/contracts/people-search.ts";
import create, { KEY_VAR, BASE_VAR, KEY_FILE_VAR } from "./index.ts";
import { startStandIn } from "./recorded/stand-in.ts";
import { toPerson } from "./lib/connector/person.ts";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "renidly", "test", "k3y", "9041"].join("-");
const S = await startStandIn();
after(() => S.stop());
/* a key file that does not exist, so the key comes from the setting only */
const ON = { [KEY_FILE_VAR]: new URL("./no-such-renidly-key-file", import.meta.url).pathname };
const live = (extra = {}) => create({ settings: {}, env: { [KEY_VAR]: KEY, [BASE_VAR]: S.base, ...ON, ...extra } });

test("the kind's contract tests pass on the recorded replies, private-part and connect-window included", async () => {
  const results = await runContract("people-search", "renidly");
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
      `test ${t} ran and passed`
    );
  }
});

test("private-part: the recorded record carries a gender, a birth date and an age; the answer keeps none, and only the contract's fields", async () => {
  const c = await live();
  const raw = S.recorded("profile-ysolde-vantreck.json").data;
  assert.ok(raw.gender && raw.birth_date && raw.age != null, "the recorded reply does hold the private part");
  const p = await c.getProfile({ id: "rn-inv-1" });
  assert.deepEqual(protectedPaths(p), []);
  assert.equal(contract.functions.getProfile.output.safeParse(p).success, true);
  assert.equal(JSON.stringify(p).includes(raw.birth_date), false);
  assert.equal(JSON.stringify(p).includes("pics.invalid"), false, "no picture address is kept");
  const s = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(protectedPaths(s), []);
});

test("a redirect is refused: the key never follows it", async () => {
  S.calls.length = 0;
  const c = await live({ [BASE_VAR]: S.base.replace("/api/data/v1", "/moved") });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "refused" });
  assert.deepEqual(
    S.calls.map(x => x.path),
    ["/moved/people/search"],
    "the redirect's target is never asked"
  );
});

test("the key: from the environment, a key typed in the window wins; none: not-connected; it is never in an error text", async () => {
  S.calls.length = 0;
  const c = await live();
  await c.search({ sections: {}, keywords: "planner" });
  assert.equal(S.calls[S.calls.length - 1].key, KEY, "the environment's key in the header");
  const typed = KEY.replace("9041", "7720");
  assert.deepEqual(await c.connect.test({ key: typed }), { state: "connected" });
  assert.equal(S.calls[S.calls.length - 1].key, typed);
  assert.match(
    S.calls[S.calls.length - 1].path,
    /\/skills\/search$/,
    "the key test costs no credit; a people search does"
  );
  const none = await create({ settings: {}, env: { [BASE_VAR]: S.base, ...ON } });
  await assert.rejects(none.search({ sections: {}, keywords: "planner" }), { code: "not-connected" });
  const t = await none.connect.test({});
  assert.equal(t.state, "failed");
  assert.match(t.reason, /no key/);
  S.script.push({ status: 401, file: "error-401.json" });
  const r = await c.connect.test({});
  assert.equal(r.state, "failed");
  assert.equal(r.reason.includes(KEY), false);
  S.script.push({ status: 401, file: "error-401.json" });
  await assert.rejects(
    c.search({ sections: {}, keywords: "planner" }),
    e => e instanceof Error && "code" in e && e.code === "refused" && !e.message.includes(KEY)
  );
});

test("the error words: 429 rate-limited, 5xx unavailable, an unknown id not-found", async () => {
  const c = await live();
  S.script.push({ status: 429, file: "error-429.json" });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "rate-limited" });
  S.script.push({ status: 503, body: "busy" });
  await assert.rejects(c.search({ sections: {}, keywords: "planner" }), { code: "unavailable" });
  await assert.rejects(c.getProfile({ id: "no-such-profile" }), { code: "not-found" });
  await assert.rejects(c.search({ sections: { nope: ["x"] } }), { code: "invalid" });
});

test("the live checks run only with a key: without one each says so, exits 0 and calls nobody", async () => {
  const { execFileSync } = await import("node:child_process");
  const env = { PATH: process.env.PATH, [BASE_VAR]: "http://192.0.2.1:9" };
  for (const f of ["drive-renidly-full.ts", "drive-renidly-info.ts", "drive-renidly-run.ts"]) {
    const out = execFileSync(process.execPath, [new URL(`./live-check/${f}`, import.meta.url).pathname], {
      env,
      encoding: "utf8",
      timeout: 10000
    });
    assert.match(out.trim().split("\n").at(-1) ?? "", /^skipped: no key/, f);
  }
});

test("a raw record becomes the contract's person: an allow-list, so a field the vendor adds later is never kept", () => {
  const raw = {
    ...S.recorded("profile-ysolde-vantreck.json").data,
    languages: [
      { name: "Dutch", proficiency: "NATIVE_OR_BILINGUAL" },
      { name: "English", proficiency: "" },
      { proficiency: "x" }
    ],
    skills: [{ name: "Scheduling", normalized_name: "scheduling" }, { name: " " }],
    sexual_orientation: "invented",
    marital_status: "invented"
  };
  const p = toPerson(raw);
  assert.deepEqual(p.languages, [
    { name: "Dutch", level: "NATIVE_OR_BILINGUAL" },
    { name: "English", level: null }
  ]);
  assert.deepEqual(p.skills, ["Scheduling"]);
  assert.deepEqual(Object.keys(p).sort(), [
    "education",
    "headline",
    "id",
    "languages",
    "location",
    "name",
    "positions",
    "skills",
    "url"
  ]);
  assert.equal(contract.functions.getProfile.output.safeParse(p).success, true);
});

test("the seven sections become the vendor's filters; a second page asks the cursor of the first", async () => {
  const c = await live();
  S.calls.length = 0;
  await c.search({
    sections: { loc: ["Belgium"], lang: ["English"], csize: ["11-50 employees"], level: ["Senior"] },
    keywords: "planner"
  });
  const q = S.calls[S.calls.length - 1].q;
  assert.equal(q.geo_country_code, "BE");
  assert.equal(q.speaks_language, "English");
  assert.equal(q.company_size_min, "11");
  assert.equal(q.company_size_max, "50");
  assert.equal(q.headline, "Senior");
  assert.equal(q.summary, "planner");
  const p1 = await c.search({ sections: {}, keywords: "planner" });
  assert.equal(p1.next, 2);
  const p2 = await c.search({ sections: {}, keywords: "planner", page: 2 });
  assert.equal(S.calls[S.calls.length - 1].q.cursor, "c2");
  assert.equal(p2.next, null);
  assert.notDeepEqual(
    p2.people.map(p => p.id),
    p1.people.map(p => p.id)
  );
});
