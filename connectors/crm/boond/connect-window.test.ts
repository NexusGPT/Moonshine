/* The Connect window of the example CRM connector (connect-window.js), drawn by the kit (public/app/_kit/connect-kit.js)
   in jsdom. The keys, states and answers are invented test data. The window answers once: connected, failed with a
   reason, or closed.
   Run: node --test connectors/crm/boond/connect-window.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input, fetchInto } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = path.basename(HERE);
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer, state = { state: "not-connected", last4: "invented4d2e" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: string; method: string | undefined; body: ReturnType<typeof JSON.parse> }[] = [];
  dom.window.fetch = fetchInto(calls, () => answer);
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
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
  assert.equal(el(doc, ".ck-key").getAttribute("placeholder"), "•••• 4d2e");
  assert.ok(!doc.body.innerHTML.includes("invented4d2e"), "the whole key is never in the page");
  assert.equal(doc.querySelectorAll(".ck-test").length, 1, "one main button");
  assert.equal(el(doc, ".ck-state").textContent, "Not connected yet");
  assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur\(6px\)/);
  assert.match(el(doc, "h3").textContent, /CRM/);
});

test("Test posts the typed key to the connector's own route and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  input(doc, ".ck-key").value = "invented-key-5555";
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls, [
    { url: `/api/v3/connections/crm/${NAME}/test`, method: "POST", body: { key: "invented-key-5555" } }
  ]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with that reason", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the CRM tool is not set up on the server" });
  el(doc, ".ck-test").click();
  await settle();
  assert.equal(
    el(doc, ".ck-state").textContent,
    "Not connected: the test failed: the CRM tool is not set up on the server"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "the CRM tool is not set up on the server" }]);
});

test("Test with an empty key box sends no key, so the kept key is used", async () => {
  const { doc, calls } = await render({ state: "connected" });
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls[0].body, {});
});

test("the close button answers closed and removes the window", async () => {
  const { doc, done } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
