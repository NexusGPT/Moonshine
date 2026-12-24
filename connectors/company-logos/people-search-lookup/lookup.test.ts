/* Tests of the logo lookup through the people-search tool (connectors/company-logos/people-search-lookup/).
   Every company, reply and picture here is invented test data (sample/invented-names.json). Nothing leaves this
   machine: the tool is a stand-in function or the recorded replies of recorded/replies.json, and fetch is replaced
   by a function that fails the test if anything calls it.
   Run: node --test connectors/company-logos/people-search-lookup/lookup.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import create from "./index.ts";
import { cleanName, queriesOf, strictMatch, typeOfBytes, findLogo, ACTIONS, MAX_BYTES } from "./lib/lookup.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46]);
const GIF = Buffer.from("GIF89a" + "\0".repeat(10), "latin1");
const ok = data => ({ success: true, statusCode: 200, message: "ok", errors: null, data });

let realFetch;
before(() => {
  realFetch = globalThis.fetch;
  globalThis.fetch = async u => {
    throw new Error(`a test called fetch(${u}): nothing leaves this machine`);
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

/** A stand-in tool: answers from a table of action -> (input) -> vendor reply, and keeps every call. */
function standIn(table) {
  const calls: { action: string; input: unknown }[] = [];
  const execute = async ({ action, input }) => {
    calls.push({ action, input });
    return table[action](input);
  };
  return { execute, calls };
}

test("cleanName drops accents, brackets and a legal form at the end", () => {
  assert.equal(cleanName("Lumenhal SAS"), "lumenhal");
  assert.equal(cleanName("  Kadenwyck Foods S.A. "), "kadenwyck foods");
  assert.equal(cleanName("Ibervane (Ibervane NV)"), "ibervane");
  assert.equal(cleanName("Sörrelune"), "sorrelune");
});

test("queriesOf asks the name as written, then its bracket part, then its cleaned form; at most two; none under 4 letters", () => {
  assert.deepEqual(
    queriesOf("Talmerei Systems"),
    ["Talmerei Systems"],
    "the cleaned form is the same name: asked once"
  );
  assert.deepEqual(queriesOf("Ibervane (Kadenwyck) NV"), ["Ibervane (Kadenwyck) NV", "Kadenwyck"]);
  assert.deepEqual(queriesOf("Ostrelle SA"), ["Ostrelle SA", "ostrelle"]);
  assert.deepEqual(queriesOf("Brivane"), ["Brivane"]);
  assert.deepEqual(queriesOf("Abc"), []);
});

test("strictMatch accepts only the same cleaned name", () => {
  assert.equal(strictMatch("Ostrelle SA", "Ostrelle"), true);
  assert.equal(strictMatch("Ostrelle", "Ostrelle Holdings"), false);
});

test("typeOfBytes names png, jpg and webp only (the contract's types)", () => {
  assert.equal(typeOfBytes(PNG), "png");
  assert.equal(typeOfBytes(JPG), "jpg");
  assert.equal(typeOfBytes(GIF), null);
  assert.equal(typeOfBytes(Buffer.from("not a picture")), null);
});

test("a matched company: one lookup, one details call, its page picture as base64", async () => {
  const t = standIn({
    [ACTIONS.lookup]: () =>
      ok({
        companies: [
          { id: 501, displayName: "Brivane Holdings" },
          { id: 502, displayName: "Brivane" }
        ]
      }),
    [ACTIONS.details]: ({ id }) =>
      ok({ company: { id, name: "Brivane", images: { logo: "https://pics.invalid/brivane.png" } } })
  });
  const asked: string[] = [];
  const out = await findLogo(
    { company: "Brivane" },
    {
      execute: t.execute,
      fetchPicture: async u => {
        asked.push(u);
        return PNG;
      }
    }
  );
  assert.deepEqual(t.calls, [
    { action: ACTIONS.lookup, input: { query: "Brivane" } },
    { action: ACTIONS.details, input: { id: 502 } }
  ]);
  assert.deepEqual(asked, ["https://pics.invalid/brivane.png"]);
  assert.deepEqual(out.picture, { type: "png", base64: PNG.toString("base64") });
  assert.match(out.via, /people search tool/);
});

test("the details' logos list is read when the page has no images.logo", async () => {
  const t = standIn({
    [ACTIONS.lookup]: () => ok({ companies: [{ id: 7, displayName: "Lumenhal" }] }),
    [ACTIONS.details]: () => ok({ company: { name: "Lumenhal", logos: [{ url: "https://pics.invalid/l.jpg" }] } })
  });
  const out = await findLogo({ company: "Lumenhal SAS" }, { execute: t.execute, fetchPicture: async () => JPG });
  assert.ok(out.picture != null);
  assert.equal(out.picture.type, "jpg");
});

test("no company of that name: picture null, the second query tried, no details call", async () => {
  const t = standIn({
    [ACTIONS.lookup]: () => ok({ companies: [{ id: 9, displayName: "Ostrelle Holdings" }] }),
    [ACTIONS.details]: () => assert.fail("no details call")
  });
  const out = await findLogo(
    { company: "Ostrelle SA" },
    { execute: t.execute, fetchPicture: async () => assert.fail("no picture fetch") }
  );
  assert.equal(out.picture, null);
  assert.equal(t.calls.length, 2);
  assert.match(out.via, /no company/);
});

test("a name under 4 letters asks nothing", async () => {
  const t = standIn({});
  const out = await findLogo({ company: "Abc" }, { execute: t.execute, fetchPicture: async () => null });
  assert.equal(out.picture, null);
  assert.equal(t.calls.length, 0);
});

test("a picture too big, of another type, or not fetched answers null", async () => {
  const table = {
    [ACTIONS.lookup]: () => ok({ companies: [{ id: 1, displayName: "Brivane" }] }),
    [ACTIONS.details]: () => ok({ company: { images: { logo: "https://pics.invalid/b.png" } } })
  };
  for (const bytes of [Buffer.concat([PNG, Buffer.alloc(MAX_BYTES)]), GIF, null]) {
    const out = await findLogo(
      { company: "Brivane" },
      { execute: standIn(table).execute, fetchPicture: async () => bytes }
    );
    assert.equal(out.picture, null);
  }
});

test("a refusal of the tool throws a ConnectorError with the contract's word", async () => {
  const cases = [
    [{ success: false, statusCode: 402, message: "Insufficient credits" }, "refused"],
    [{ success: false, statusCode: 401, message: "bad key" }, "refused"],
    [{ success: false, statusCode: 429, message: "slow down" }, "rate-limited"],
    [{ success: false, statusCode: 503, message: "down" }, "unavailable"]
  ];
  for (const [reply, code] of cases) {
    const t = standIn({ [ACTIONS.lookup]: () => reply });
    await assert.rejects(
      findLogo({ company: "Brivane" }, { execute: t.execute, fetchPicture: async () => null }),
      e => e instanceof ConnectorError && e.code === code
    );
  }
  const thrown = {
    [ACTIONS.lookup]: () => {
      throw Object.assign(new Error("invented"), { toolStatus: 429 });
    }
  };
  await assert.rejects(
    findLogo({ company: "Brivane" }, { execute: standIn(thrown).execute, fetchPicture: async () => null }),
    { code: "rate-limited" }
  );
});

test("with no live setting the connector answers from the recorded invented replies, and never calls fetch", async () => {
  const c = await create({ env: {} });
  assert.equal(typeof c.label, "string");
  assert.doesNotMatch(c.label, /people|search/i, "the label is not a service name of the screens' rule");
  const hit = await c.find({ company: "Brivane", site: null });
  assert.ok(hit.picture != null);
  assert.equal(hit.picture.type, "png");
  assert.ok(Buffer.from(hit.picture.base64, "base64").length > 8);
  assert.match(hit.via, /recorded/);
  const miss = await c.find({ company: "Kadenwyck" });
  assert.equal(miss.picture, null);
});

test("the input is checked: an empty company is ConnectorError invalid", async () => {
  const c = await create({ env: {} });
  await assert.rejects(c.find({ company: "" }), { code: "invalid" });
});

test("connect.test with no live setting answers failed with a reason, and calls nothing", async () => {
  const c = await create({ env: {} });
  const r = await c.connect.test({});
  assert.equal(r.state, "failed");
  assert.ok(r.reason != null);
  assert.match(r.reason, /recorded/);
});

test("connect.test on a live tool asks one lookup and answers connected, or failed with the refusal in words", async () => {
  const good = standIn({ [ACTIONS.lookup]: () => ok({ companies: [] }) });
  assert.deepEqual(await (await create({ env: {}, execute: good.execute })).connect.test({}), { state: "connected" });
  assert.equal(good.calls.length, 1);
  const bad = standIn({ [ACTIONS.lookup]: () => ({ success: false, statusCode: 401, message: "invented refusal" }) });
  const r = await (await create({ env: {}, execute: bad.execute })).connect.test({});
  assert.equal(r.state, "failed");
  assert.ok(r.reason != null);
  assert.ok(r.reason.length > 0);
  assert.doesNotMatch(r.reason, /invented refusal/, "the vendor's own words are not passed on");
});

test("a live find uses the injected tool and picture fetch", async () => {
  const t = standIn({
    [ACTIONS.lookup]: () => ok({ companies: [{ id: 3, displayName: "Sorrelune Systems" }] }),
    [ACTIONS.details]: () => ok({ company: { images: { logo: "https://pics.invalid/s.png" } } })
  });
  const c = await create({ env: {}, execute: t.execute, fetchPicture: async () => PNG });
  const out = await c.find({ company: "Sorrelune Systems" });
  assert.ok(out.picture != null);
  assert.equal(out.picture.type, "png");
  assert.doesNotMatch(out.via, /recorded/);
});

test("loaded by the server with no key: find() is not-connected and connect.test says to type one; nothing is asked", async () => {
  const c = await create({ settings: {}, env: {} });
  await assert.rejects(c.find({ company: "Invented Brennholt", site: null }), { code: "not-connected" });
  const r = await c.connect.test({});
  assert.equal(r.state, "failed");
  assert.match(r.reason ?? "", /type it on Connections/);
});
