/* The Connect window of the People Data Labs connector (connect-window.js), drawn by the kit
   (public/app/_kit/connect-kit.js) in jsdom. The key, the state and the server's answers are invented test data. */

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

async function render(answer, state = { state: "not-connected", last4: "inv9" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: string; method: string | undefined; body: ReturnType<typeof JSON.parse> }[] = [];
  dom.window.fetch = fetchInto(calls, () => answer);
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "people-search",
    name: "pdl",
    state,
    brand: { colour: "#5b4bdb" },
    done: a => done.push({ ...a })
  });
  return { doc: dom.window.document, calls, done };
}
const tick = () => new Promise(r => setTimeout(r, 20));

test("the window uses the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
});

test("it draws a key box showing only the last 4 characters, what a search costs, one Test button and the state line", async () => {
  const { doc } = await render({ state: "connected" }, { state: "not-connected", last4: "invented-kept-9f3a" });
  assert.equal(el(doc, ".ck-key").getAttribute("type"), "password");
  assert.equal(el(doc, ".ck-last4").textContent, "Kept key ends in 9f3a");
  assert.ok(!doc.body.innerHTML.includes("invented-kept"), "the whole key is never in the page");
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.equal(el(doc, ".ck-cost").textContent, "Each person a search finds costs 1 credit of your account.");
  assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur/);
});

test("Test posts the typed key to the connector's own test and answers connected", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  input(doc, ".ck-key").value = "invented-typed-key";
  el(doc, ".ck-test").click();
  await tick();
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/people-search/pdl/test", method: "POST", body: { key: "invented-typed-key" } }
  ]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with the reason", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the people search refused the key" });
  el(doc, ".ck-test").click();
  await tick();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the people search refused the key.");
  assert.deepEqual(done, [{ result: "failed", reason: "the people search refused the key" }]);
});

test("closing the window answers closed", async () => {
  const { doc, done, calls } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(calls.length, 0);
});
