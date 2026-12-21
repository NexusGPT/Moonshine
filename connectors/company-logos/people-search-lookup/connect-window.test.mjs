/* The Connect window of connectors/company-logos/people-search-lookup/, rendered in jsdom with the Connect kit
   (public/app/_kit/connect-kit.js). No server: fetch is a stand-in that answers invented test answers.
   Run: node --test connectors/company-logos/people-search-lookup/connect-window.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const tick = () => new Promise(r => setTimeout(r, 20));

async function render(answer, state = { state: "not-connected", last4: "invented9xyz" }) {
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
    kind: "company-logos",
    name: "people-search-lookup",
    state,
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}

test("the window uses the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/, "the window draws through the kit only");
});

test("a render shows the key box with only the last 4 characters, the Test button and the state line, on a blurred backdrop", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("type"), "password");
  assert.equal(doc.querySelector(".ck-last4").textContent, "Kept key ends in 9xyz");
  assert.ok(!doc.body.innerHTML.includes("invented9xyz"), "the whole key is never in the page");
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1, "one main button");
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur\(6px\)/);
});

test("Test posts to the connector's own route and answers connected", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-key";
  doc.querySelector(".ck-test").click();
  await tick();
  assert.deepEqual(calls, [
    {
      url: "/api/v3/connections/company-logos/people-search-lookup/test",
      method: "POST",
      body: { key: "invented-key" }
    }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with that reason", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the tool refused the key" });
  doc.querySelector(".ck-test").click();
  await tick();
  assert.equal(doc.querySelector(".ck-state").textContent, "Not connected: the test failed: the tool refused the key");
  assert.deepEqual(done, [{ result: "failed", reason: "the tool refused the key" }]);
});

test("a failed test with no reason still answers failed with a reason in words", async () => {
  const { doc, done } = await render({ state: "failed" });
  doc.querySelector(".ck-test").click();
  await tick();
  assert.equal(done.length, 1);
  assert.equal(done[0].result, "failed");
  assert.ok(typeof done[0].reason === "string" && done[0].reason.length > 0);
});

test("the close button answers closed, once", async () => {
  const { doc, done } = await render({ state: "connected" });
  doc.querySelector(".ck-close").click();
  doc.querySelector(".ck-close")?.click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null, "the window is gone");
});
