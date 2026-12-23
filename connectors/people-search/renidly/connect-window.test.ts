/* The renidly Connect window (connect-window.js) in jsdom, drawn with the shared kit (public/app/_kit/connect-kit.js).
   The key, the state and the answers are invented test data. Run: node --test connectors/people-search/renidly/connect-window.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, "../../../public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const tick = () => new Promise(ok => setTimeout(ok, 0));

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
    kind: "people-search",
    name: "renidly",
    state: { state: "not-connected", last4: "inventedq8rt" },
    brand: { colour: "#336699" },
    done: a => done.push({ ...a })
  });
  const doc = dom.window.document;
  const typeAndTest = async k => {
    input(doc, ".ck-key").value = k;
    el(doc, ".ck-test").click();
    await tick();
    await tick();
  };
  return { doc, calls, done, typeAndTest };
}

test("the window uses the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/);
});

test("a render shows the key box with the last 4 characters only, one Test button and a blurred backdrop", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(el(doc, ".ck-key").getAttribute("placeholder"), "•••• q8rt");
  assert.equal(doc.body.innerHTML.includes("inventedq8rt"), false);
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.equal(
    el(doc, ".ck-cost").textContent,
    "Each page of a search costs 1 credit, up to 50 people, and so does a full profile."
  );
  assert.match(el(doc, ".ck-veil").getAttribute("style") ?? "", /blur/);
});

test("connected: the test posts the typed key to its own connector's test and answers connected", async () => {
  const { calls, done, typeAndTest } = await render({ state: "connected" });
  await typeAndTest("invented-typed-key-0001");
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/people-search/renidly/test", body: { key: "invented-typed-key-0001" } }
  ]);
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("failed with a reason: the line says why; closing then answers failed with that reason", async () => {
  const { doc, done, typeAndTest } = await render({ state: "failed", reason: "the key is refused" });
  await typeAndTest("invented-typed-key-0002");
  assert.match(el(doc, ".ck-state").textContent, /the key is refused/);
  assert.deepEqual(done, []);
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "failed", reason: "the key is refused" }]);
  assert.equal(doc.querySelector(".ck-veil"), null);
});

test("closed: closing before any test answers closed", async () => {
  const { doc, done } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
});
