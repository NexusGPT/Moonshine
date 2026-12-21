/* The Connect window of the example CRM connector (connect-window.js), drawn by the kit (public/app/_kit/connect-kit.js)
   in jsdom. The keys, states and answers are invented test data. The window answers once: connected, failed with a
   reason, or closed.
   Run: node --test connectors/crm/boond/connect-window.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = path.basename(HERE);
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer, state = { state: "not-connected", last4: "invented4d2e" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) });
    return { json: async () => answer };
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done = [];
  const saved = globalThis.document;
  globalThis.document = dom.window.document;
  try {
    dom.window.ConnectKit.open(mod, {
      kind: "crm",
      name: NAME,
      state,
      brand: { colour: "#336699" },
      done: a => done.push(a)
    });
  } finally {
    globalThis.document = saved;
  }
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the window is short, uses the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.ok(src.trimEnd().split("\n").length < 40, `${src.trimEnd().split("\n").length} lines`);
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/, "the window draws through the kit only");
  assert.ok(!src.toLowerCase().includes(NAME.toLowerCase()), "the window's words never name the product");
});

test("the window shows a key box with the last 4 characters only, a Test button and the state line, on a blurred backdrop", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("placeholder"), "•••• 4d2e");
  assert.ok(!doc.body.innerHTML.includes("invented4d2e"), "the whole key is never in the page");
  assert.equal(doc.querySelectorAll(".ck-test").length, 1, "one main button");
  assert.equal(doc.querySelector(".ck-state").textContent, "Not connected yet");
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur\(6px\)/);
  assert.match(doc.querySelector("h3").textContent, /CRM/);
});

test("Test posts the typed key to the connector's own route and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-key-5555";
  doc.querySelector(".ck-test").click();
  await settle();
  assert.deepEqual(calls, [
    { url: `/api/v3/connections/crm/${NAME}/test`, method: "POST", body: { key: "invented-key-5555" } }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with that reason", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the CRM tool is not set up on the server" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.equal(
    doc.querySelector(".ck-state").textContent,
    "Not connected: the test failed: the CRM tool is not set up on the server"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "the CRM tool is not set up on the server" }]);
});

test("Test with an empty key box sends no key, so the kept key is used", async () => {
  const { doc, calls } = await render({ state: "connected" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.deepEqual(calls[0].body, {});
});

test("the close button answers closed and removes the window", async () => {
  const { doc, done } = await render({ state: "connected" });
  doc.querySelector(".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
