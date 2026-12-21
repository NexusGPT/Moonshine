/* The timer's Connect window (connect-window.js) rendered in jsdom through the kit (public/app/_kit/connect-kit.js):
   it answers connected, failed with a reason, or closed, and calls only its own connector's route. Invented answers.
   Run: node --test connectors/scheduled-jobs/timer/connect-window.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { json: async () => answer };
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done = [];
  dom.window.ConnectKit.open(mod, {
    kind: "scheduled-jobs",
    name: "timer",
    state: { state: "not-connected" },
    brand: {},
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the window says no key is needed, has no key box, and its backdrop darkens and blurs", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key"), null);
  assert.match(doc.querySelector(".ck-body").textContent, /No key is needed/);
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur/);
});

test("Test calls its own route and answers connected", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.deepEqual(calls, [{ url: "/api/v3/connections/scheduled-jobs/timer/test", body: {} }]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason and answers failed with it", async () => {
  const { doc, done } = await render({ state: "failed", reason: "no database: invented reason" });
  doc.querySelector(".ck-test").click();
  await settle();
  assert.match(doc.querySelector(".ck-state").textContent, /no database: invented reason/);
  assert.deepEqual(done, [{ result: "failed", reason: "no database: invented reason" }]);
});

test("closing the window answers closed", async () => {
  const { doc, done } = await render({ state: "connected" });
  doc.querySelector(".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
