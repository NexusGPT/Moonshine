/* Tests of the File reading connector "address" (connectors/file-reading/address/): the kind's contract tests against a
   FAKE parser service on 127.0.0.1 (lib/tests/fake-parser.mjs, port 0), read() and connect.test() as the core calls
   them, and the Connect window rendered in jsdom with the kit. Invented files, an invented token; nothing reaches a
   network but the loopback.
   Run: node --test connectors/file-reading/address/address.test.mjs */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import { URL_VAR, TOKEN_VAR } from "./lib/index.mjs";
import { startFakeParser, deadAddress, FAKE_TOKEN, resultOf } from "./lib/tests/fake-parser.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const PDF = Buffer.from("%PDF-1.4\ninvented bytes of an invented resume \x00\x01\xff", "latin1");
const b64 = buf => Buffer.from(buf).toString("base64");

let fake, create;
const origLog = console.log;
const saved = { url: process.env[URL_VAR], token: process.env[TOKEN_VAR] };
/** @param {{ [name: string]: string | undefined }} [extra] */
const env = (extra = {}) => ({ [URL_VAR]: fake.url, [TOKEN_VAR]: FAKE_TOKEN, ...extra });
/** @param {{ [name: string]: string | undefined }} [e] */
const connector = (e = env()) => create({ settings: null, env: e });
const codeOf = async p => {
  try {
    await p;
    return "answered";
  } catch (e) {
    return e?.code ?? String(e);
  }
};

before(async () => {
  fake = await startFakeParser();
  console.log = () => {};
  create = (await import(pathToFileURL(path.join(HERE, "index.mjs")).href)).default;
});
after(async () => {
  console.log = origLog;
  /** @type {[string, string | undefined][]} */
  const restore = [
    [URL_VAR, saved.url],
    [TOKEN_VAR, saved.token]
  ];
  for (const [k, v] of restore) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await fake.close();
});
beforeEach(() => {
  fake.requests.length = 0;
  fake.setReply(() => ({ status: 200, json: resultOf("# Invented resume\n\nTen years of invented work.") }));
});

test("the kind's contract tests all pass against the local stub, connect-window and window-calls included", async () => {
  process.env[URL_VAR] = fake.url;
  process.env[TOKEN_VAR] = FAKE_TOKEN;
  const results = await runContract("file-reading", "address");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of ["loads", "read", "private-part", "connect-test", "connect-window", "window-calls", "inputs-lint"])
    assert.ok(
      results.some(r => r.test === t && r.ok),
      t
    );
});

test("the contract tests pass with no service set too: a plain text file is read here, and connect.test answers failed with a reason", async () => {
  delete process.env[URL_VAR];
  delete process.env[TOKEN_VAR];
  const results = await runContract("file-reading", "address");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.equal(fake.requests.length, 0, "no request leaves");
  const t = await (await connector({})).connect.test({});
  assert.equal(t.state, "failed");
  assert.match(t.reason, /not set/);
});

test("read() of a pdf or a docx asks the service: the raw bytes, name=file.<type> only, ocr off; the answer is { text, pages: null }", async () => {
  const c = await connector();
  assert.match(c.label, /\S/);
  assert.deepEqual(await c.read({ name: "CV Wendeline Ostrakova-Pell.pdf", type: "pdf", base64: b64(PDF) }), {
    text: "# Invented resume\n\nTen years of invented work.",
    pages: null
  });
  await c.read({ name: "notes of Quillon Varga", type: "docx", base64: b64(PDF) });
  assert.equal(fake.requests.length, 2);
  assert.ok(fake.requests[0].body.equals(PDF), "the bytes arrive as they are");
  assert.deepEqual(fake.requests[0].query, [
    ["name", "file.pdf"],
    ["ocr", "off"]
  ]);
  assert.deepEqual(
    fake.requests[1].query,
    [
      ["name", "file.docx"],
      ["ocr", "off"]
    ],
    "the type gives the extension, never the stored name"
  );
  const seen = JSON.stringify(fake.requests.map(q => [q.path, q.query, q.headers]));
  for (const part of ["Wendeline", "Ostrakova", "Quillon", "Varga"]) assert.ok(!seen.includes(part), part);
});

test("read() of a txt file is decoded here: no request leaves, even with no service set", async () => {
  const c = await connector({});
  assert.deepEqual(await c.read({ name: "invented.txt", type: "txt", base64: b64("Invented résumé text.") }), {
    text: "Invented résumé text.",
    pages: null
  });
  assert.equal(fake.requests.length, 0);
});

test("read() failures throw ConnectorError with the words of errors.mjs", async () => {
  const pdf = { name: "invented.pdf", type: "pdf", base64: b64(PDF) };
  assert.equal(await codeOf((await connector({})).read(pdf)), "not-connected", "no address or token");
  assert.equal(fake.requests.length, 0, "not set: no request leaves");
  assert.equal(await codeOf((await connector(env({ [TOKEN_VAR]: "invented-wrong-token" }))).read(pdf)), "refused");
  assert.equal(await codeOf((await connector(env({ [URL_VAR]: await deadAddress() }))).read(pdf)), "unavailable");
  /** @type {[string, number, string][]} */
  const cases = [
    ["busy", 429, "rate-limited"],
    ["timeout", 504, "unavailable"],
    ["internal", 500, "unavailable"],
    ["needs-ocr", 422, "invalid"],
    ["unsupported", 415, "invalid"],
    ["too-big", 413, "invalid"],
    ["unreadable", 422, "invalid"]
  ];
  for (const [code, status, want] of cases) {
    fake.setReply(() => ({ status, json: { error: { code, message: "invented" } } }));
    assert.equal(await codeOf((await connector()).read(pdf)), want, code);
  }
  fake.setReply(() => ({ status: 200, raw: "<html>not the service</html>", type: "text/html" }));
  assert.equal(await codeOf((await connector()).read(pdf)), "unavailable", "malformed");
  const c = await connector();
  for (const bad of [
    {},
    { name: "", type: "pdf", base64: "" },
    { name: "x.odt", type: "odt", base64: "" },
    { name: "x.pdf", type: "pdf", base64: b64(PDF), gender: "x" }
  ]) {
    assert.equal(await codeOf(c.read(bad)), "invalid", JSON.stringify(bad));
  }
  assert.equal(await codeOf(c.read({ name: "empty.pdf", type: "pdf", base64: "" })), "invalid", "no bytes");
});

test("connect.test(): connected when the service answers the token; failed with a reason in words otherwise; a typed key wins", async () => {
  assert.deepEqual(await (await connector()).connect.test({}), { state: "connected" });
  const sent = fake.requests.at(-1);
  assert.equal(sent.path, "/v1/parse");
  assert.deepEqual(
    sent.query,
    [
      ["name", "file.txt"],
      ["ocr", "off"]
    ],
    "the test sends a small invented text file"
  );
  const none = await (await connector({})).connect.test({});
  assert.equal(none.state, "failed");
  assert.match(none.reason, new RegExp(URL_VAR));
  const wrong = await (await connector(env({ [TOKEN_VAR]: "invented-wrong-token" }))).connect.test({});
  assert.equal(wrong.state, "failed");
  assert.match(wrong.reason, /refused/);
  assert.deepEqual(
    await (await connector(env({ [TOKEN_VAR]: "invented-wrong-token" }))).connect.test({ key: FAKE_TOKEN }),
    { state: "connected" },
    "the typed key wins over the environment's"
  );
  assert.deepEqual(
    await (await connector(env({ [TOKEN_VAR]: "" }))).connect.test({ key: FAKE_TOKEN }),
    { state: "connected" },
    "a typed key alone, with the address"
  );
  const dead = await (await connector(env({ [URL_VAR]: await deadAddress() }))).connect.test({});
  assert.equal(dead.state, "failed");
  fake.setReply(() => ({ status: 422, json: { error: { code: "unreadable", message: "x" } } }));
  assert.deepEqual(
    await (await connector()).connect.test({}),
    { state: "connected" },
    "a refusal in the service's own words proves the address and the token"
  );
  for (const r of [none, wrong, dead])
    for (const secret of [FAKE_TOKEN, "invented-wrong-token", "127.0.0.1"])
      assert.ok(!r.reason.includes(secret), `${r.reason} holds ${secret}`);
});

async function render(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) });
    return { json: async () => answer };
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done = [];
  dom.window.ConnectKit.open(mod, {
    kind: "file-reading",
    name: "address",
    state: { state: "not-connected", last4: "invented9q2w" },
    brand: {},
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the Connect window: built from the kit only, it names no route and shows only the last 4 characters of a kept key", async () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/);
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("type"), "password");
  assert.equal(doc.querySelector(".ck-last4").textContent, "Kept key ends in 9q2w");
  assert.ok(!doc.body.innerHTML.includes("invented9q2w"));
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur/);
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1, "one main button");
  assert.match(doc.querySelector(".ck-body").textContent, new RegExp(URL_VAR), "it says where the address comes from");
});

test("the Connect window answers connected after a test that passes", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-typed-key";
  doc.querySelector(".ck-test").click();
  await settle();
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/file-reading/address/test", method: "POST", body: { key: "invented-typed-key" } }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("the Connect window answers failed with the reason after a test that fails", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the reader refused the token" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.equal(
    doc.querySelector(".ck-state").textContent,
    "Not connected: the test failed: the reader refused the token"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "the reader refused the token" }]);
});

test("the Connect window answers closed when it is closed, and answers once", async () => {
  let { doc, done } = await render({ state: "connected" });
  doc.querySelector(".ck-test").click();
  await settle();
  doc.querySelector(".ck-close").click();
  assert.deepEqual(done, [{ result: "connected" }], "a window that answered connected answers nothing more");
  ({ doc, done } = await render({ state: "connected" }));
  doc.querySelector(".ck-close").click();
  assert.equal(doc.querySelector("[data-ck-veil]"), null, "the window is gone");
  assert.deepEqual(done, [{ result: "closed" }]);
});
