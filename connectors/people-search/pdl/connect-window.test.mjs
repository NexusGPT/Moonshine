/* The Connect window of the People Data Labs connector (connect-window.js), drawn by the kit
   (public/app/_kit/connect-kit.js) in jsdom. The key, the state and the server's answers are invented test data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer, state = { state: "not-connected", last4: "inv9" }) {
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
    kind: "people-search",
    name: "pdl",
    state,
    brand: { colour: "#5b4bdb" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const tick = () => new Promise(r => setTimeout(r, 20));

test("the window uses the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
});

test("it draws a key box showing only the last 4 characters, words on the paid switch, one Test button and the state line", async () => {
  const { doc } = await render({ state: "connected" }, { state: "not-connected", last4: "invented-kept-9f3a" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("type"), "password");
  assert.equal(doc.querySelector(".ck-last4").textContent, "Kept key ends in 9f3a");
  assert.ok(!doc.body.innerHTML.includes("invented-kept"), "the whole key is never in the page");
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.match(doc.querySelector("[data-pdl-words]").textContent, /paid switch/);
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur/);
});

test("Test posts the typed key to the connector's own test and answers connected", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-typed-key";
  doc.querySelector(".ck-test").click();
  await tick();
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/people-search/pdl/test", method: "POST", body: { key: "invented-typed-key" } }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with the reason", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the people search refused the key" });
  doc.querySelector(".ck-test").click();
  await tick();
  assert.equal(
    doc.querySelector(".ck-state").textContent,
    "Not connected: the test failed: the people search refused the key"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "the people search refused the key" }]);
});

test("closing the window answers closed", async () => {
  const { doc, done, calls } = await render({ state: "connected" });
  doc.querySelector(".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(calls.length, 0);
});
