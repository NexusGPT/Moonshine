/* The Connect window of the direct AI runner, rendered in jsdom with the kit (public/app/_kit/connect-kit.js).
   The key, the state and the answers are invented test data.
   Run: node --test connectors/ai-steps/direct/window.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input, fetchInto } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

const NEW = { state: "not-connected", last4: "" };
async function render(answer, state = { state: "not-connected", last4: "invented9d2e" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: string; method: string | undefined; body: ReturnType<typeof JSON.parse> }[] = [];
  dom.window.fetch = fetchInto(calls, () => answer);
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "ai-steps",
    name: "direct",
    state,
    brand: { colour: "#336699" },
    done: a => done.push({ ...a })
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the window names no route and draws through the kit only", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/);
});

test("it asks for the address, the model and the key, in a recruiter's words, and never shows a kept value", async () => {
  const first = await render({ state: "connected" }, NEW);
  assert.equal(first.doc.activeElement, el(first.doc, '[data-ck-field="key"]'), "the first box still to fill");
  assert.equal(input(first.doc, '[data-ck-field="address"]').value, "https://api.openai.com/v1");
  const { doc } = await render({ state: "connected" });
  assert.equal(el(doc, '[data-ck-field="key"]').getAttribute("type"), "password");
  assert.ok(!doc.body.innerHTML.includes("9d2e"));
  assert.match(el(doc, ".ck-last4").textContent, /^Set up already\. Leave the boxes empty to test it/);
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.doesNotMatch(el(doc, ".ck-card").textContent, /runner|interface|settings/i);
});

test("a new key typed on a service already set up never goes to another provider's address", async () => {
  const { doc, calls } = await render({ state: "connected" });
  assert.equal(
    input(doc, '[data-ck-field="address"]').value,
    "",
    "what is kept is not shown, and nothing stands in for it"
  );
  assert.equal(input(doc, '[data-ck-field="model"]').value, "");
  input(doc, '[data-ck-field="key"]').value = "invented-key-4821";
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls, []);
  assert.equal(el(doc, ".ck-state").textContent, "Type the address of the service.");
});

test("the three values go to its own connector's test as one key; it says Connected and answers once", async () => {
  const { doc, calls, done } = await render({ state: "connected" }, NEW);
  input(doc, '[data-ck-field="model"]').value = "invented model";
  input(doc, '[data-ck-field="key"]').value = "invented-key-4821";
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls, [
    {
      url: "/api/v3/connections/ai-steps/direct/test",
      method: "POST",
      body: { key: "https%3A%2F%2Fapi.openai.com%2Fv1|invented%20model|invented-key-4821" }
    }
  ]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("with nothing typed the kept connection is tested; a value missing is named and nothing is sent", async () => {
  const kept = await render({ state: "connected" });
  el(kept.doc, ".ck-test").click();
  await settle();
  assert.deepEqual(kept.calls[0].body, {});
  const fresh = await render({ state: "connected" }, { state: "not-connected", last4: "" });
  el(fresh.doc, ".ck-test").click();
  await settle();
  assert.match(el(fresh.doc, ".ck-state").textContent, /^Type the key\.$/);
  assert.deepEqual(fresh.calls, []);
});

test("a failed test shows the reason in words and leaves the window open", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the service refused the key" });
  el(doc, ".ck-test").click();
  await settle();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the service refused the key.");
  assert.deepEqual(done, []);
});
