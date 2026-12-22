/* The prism people-search connector's contact(): a found person's e-mail and phone, on the stand-in on 127.0.0.1
   (recorded/stand-in.mjs) and on the recorded replies (recorded/, invented data). Nothing leaves this machine.
   Run: node --test connectors/people-search/prism/contact.test.mjs */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import contract from "../../../server/connectors/contracts/people-search.mjs";
import { failOf } from "../../../server/app/found/people-connector.mjs";
import create, { KEY_VAR, BASE_VAR, LIVE_VAR, KEY_FILE_VAR } from "./index.mjs";
import { startStandIn } from "./recorded/stand-in.mjs";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

/* an invented key, made here so no key-shaped text sits in a file */
const KEY = ["invented", "prism", "contact", "k3y", "7701"].join("-");
const S = await startStandIn();
after(() => S.stop());
const NO_FILE = new URL("./no-such-prism-key-file", import.meta.url).pathname;
const env = (extra = {}) => ({
  [KEY_VAR]: KEY,
  [BASE_VAR]: S.base,
  [KEY_FILE_VAR]: NO_FILE,
  [LIVE_VAR]: "1",
  ...extra
});
const ID = "per_a1b2c3d4e5f6a7b8c9d0e1f2";

test("the kind's contract tests pass with contact() on the recorded replies", async () => {
  const results = await runContract("people-search", "prism");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.ok(
    results.some(r => r.test === "contact" && r.ok),
    "contact() is run by the contract tests"
  );
});

test("contact: one paid lookup of the e-mail and the phone of a person the search found, in the contract's shape", async () => {
  S.calls.length = 0;
  const out = await (await create({ settings: {}, env: env() })).contact({ id: ID });
  assert.deepEqual(out, { email: "ines.vandaal@example.com", phone: "+44 7700 900123" });
  assert.ok(contract.functions.contact.output.safeParse(out).success);
  assert.deepEqual(
    S.calls.map(c => [c.method, c.path, c.body]),
    [["POST", `/api/v1/people/${ID}/contact`, { fields: ["email", "phone"] }]]
  );
  assert.equal(S.calls[0].auth, `Bearer ${KEY}`);
});

test("contact: nothing found is null, never an empty text", async () => {
  S.script.push({ status: 200, body: { person_id: ID, email: null, phone: "", credits_charged: 0 } });
  assert.deepEqual(await (await create({ settings: {}, env: env() })).contact({ id: ID }), {
    email: null,
    phone: null
  });
});

test("contact: the paid switch off, or an id the service never gave, asks nothing", async () => {
  S.calls.length = 0;
  const off = await create({ settings: {}, env: env({ [LIVE_VAR]: "0" }) });
  await assert.rejects(
    off.contact({ id: ID }),
    e => e instanceof Error && "code" in e && e.code === "not-connected" && e.message.includes(LIVE_VAR)
  );
  const on = await create({ settings: {}, env: env() });
  await assert.rejects(on.contact({ id: "pdl-42" }), { code: "not-found" });
  assert.equal(S.calls.length, 0);
});

test("contact: no credits left is the core's out-of-credits sentence; a lookup already running is busy", async () => {
  const c = await create({ settings: {}, env: env() });
  S.script.push({ status: 402, file: "error-402.json" });
  await assert.rejects(c.contact({ id: ID }), e => failOf(e).outOfCredits === true);
  S.script.push({
    status: 429,
    body: { error: { code: "too_many_running", message: "A lookup for this person is already running." } },
    headers: { "retry-after": "5" }
  });
  await assert.rejects(
    c.contact({ id: ID }),
    e => e instanceof Error && "code" in e && "retryAfter" in e && e.code === "busy" && e.retryAfter === 5
  );
});
