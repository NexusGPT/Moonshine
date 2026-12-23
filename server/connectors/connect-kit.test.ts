/* The Connect kit (public/app/_kit/connect-kit.js) and the fixture CRM's window, rendered in jsdom.
   The key, the state and the answers are invented test data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input } from "../page-of.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(ROOT, "server/connectors/fixtures/crm/connect-window.js");

async function render(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: RequestInfo | URL; body: unknown }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(answer);
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "crm",
    name: "fixture",
    state: { state: "not-connected", last4: "invented7abc" },
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done, dom };
}

test("the fixture CRM window is under 30 lines and uses the kit only", () => {
  const src = readFileSync(WIN, "utf8");
  assert.ok(src.trimEnd().split("\n").length < 30, `${src.trimEnd().split("\n").length} lines`);
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/, "the window draws through the kit only");
});

test("a render shows the key box with only the last 4 characters, the Test button and the state line; the backdrop blurs and darkens", async () => {
  const { doc } = await render({ state: "connected" });
  const key = doc.querySelector(".ck-key");
  assert.ok(key, "key box");
  assert.equal(key.getAttribute("type"), "password");
  assert.equal(key.getAttribute("placeholder"), "•••• 7abc");
  assert.equal(el(doc, ".ck-last4").textContent, "Kept key ends in 7abc");
  assert.ok(!doc.body.innerHTML.includes("invented7abc"), "the whole key is never in the page");
  assert.equal(el(doc, ".ck-test").textContent, "Test");
  assert.equal(el(doc, ".ck-state").textContent, "Not connected yet");
  const veil = el(doc, "[data-ck-veil]").getAttribute("style") ?? "";
  assert.match(veil, /backdrop-filter:blur\(6px\)/);
  assert.match(veil, /background:rgba\(15,17,21,\.5\)/);
});

test("Test calls the connector's own route only, shows the state in words and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  input(doc, ".ck-key").value = "invented-key";
  el(doc, ".ck-test").click();
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(calls, [{ url: "/api/v3/connections/crm/fixture/test", body: { key: "invented-key" } }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers nothing yet", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the key was refused" });
  el(doc, ".ck-test").click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the test failed: the key was refused");
  assert.deepEqual(done, []);
});
