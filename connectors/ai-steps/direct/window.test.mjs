/* The Connect window of the direct AI runner, rendered in jsdom with the kit (public/app/_kit/connect-kit.js).
   The key, the state and the answers are invented test data.
   Run: node --test connectors/ai-steps/direct/window.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer, state = { state: "not-connected", last4: "invented9d2e" }) {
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
    kind: "ai-steps",
    name: "direct",
    state,
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the window is under 30 lines, names no route and draws through the kit only", () => {
  const src = readFileSync(WIN, "utf8");
  assert.ok(src.trimEnd().split("\n").length < 30, `${src.trimEnd().split("\n").length} lines`);
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/);
});

test("it shows a key box with the last 4 characters only, one Test button and the state in words, over a blurred page", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("type"), "password");
  assert.equal(doc.querySelector(".ck-last4").textContent, "Kept key ends in 9d2e");
  assert.ok(!doc.body.innerHTML.includes("invented9d2e"));
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.equal(doc.querySelector(".ck-state").textContent, "Not connected yet");
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur/);
  assert.match(doc.querySelector(".ck-body").textContent, /common chat interface/);
});

test("Test posts the typed key to its own connector's test, says Connected and answers once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-key-4821";
  doc.querySelector(".ck-test").click();
  await settle();
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/ai-steps/direct/test", method: "POST", body: { key: "invented-key-4821" } }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason in words and leaves the window open", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the service refused the key" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.equal(
    doc.querySelector(".ck-state").textContent,
    "Not connected: the test failed: the service refused the key"
  );
  assert.deepEqual(done, []);
});
