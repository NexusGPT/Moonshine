/* The Connect window of the messaging connector "unipile" (connect-window.js), drawn by the kit
   (public/app/_kit/connect-kit.js) in jsdom. The answers of the server are invented test data; no request leaves:
   the page's fetch is a stand-in that keeps each call.
   Run: node --test connectors/messaging/unipile/connect-window.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const LINK = "https://account.invented.test/sign-in/invented-link-0001";
const tick = () => new Promise(r => setTimeout(r, 20));

/** Renders the window with the server answering `answers[path]` for each call. */
async function render(answers: { [path: string]: unknown }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: string; method: string | undefined; body: unknown }[] = [],
    opened: { url: string | URL | undefined; features: string | undefined }[] = [],
    done: unknown[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body)) });
    const p = String(url).split("/").pop() ?? "";
    return Response.json(answers[p]);
  };
  /* a fake pop-up window: only what the kit reads of it */
  Object.defineProperty(dom.window, "open", {
    value: (url: string | URL | undefined, _name: string | undefined, features: string | undefined) => {
      opened.push({ url, features });
      return { closed: false, close() {} };
    },
    writable: true,
    configurable: true,
    enumerable: true
  });
  dom.window.eval(readFileSync(KIT, "utf8"));
  /* the window's module runs as in a page: its document and window are this page's, until the next render */
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, "window", {
    value: dom.window,
    writable: true,
    configurable: true,
    enumerable: true
  });
  const mod = await import(pathToFileURL(WIN).href);
  dom.window.ConnectKit.open(mod, {
    kind: "messaging",
    name: "unipile",
    state: { state: "not-connected" },
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  const doc = dom.window.document;
  const button = (words: string) => {
    const b = [...doc.querySelectorAll("button")].find(b => b.textContent === words);
    assert.ok(b, `the page draws the ${words} button`);
    return b;
  };
  return { doc, calls, opened, done, button, dom };
}

test("connect-window.js is beside index.mjs, names no route and reads no key", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//, "the window names no route: it calls through the kit only");
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
  assert.doesNotMatch(src, /keyBox/, "the messaging account is signed in on the provider's page: no key box");
});

test("the window is the kit's pop-up: the page behind is darkened and blurred; one main button", async () => {
  const { doc, button } = await render({});
  const veil = el(doc, "[data-ck-veil]").getAttribute("style") ?? "";
  assert.match(veil, /backdrop-filter:blur\(6px\)/);
  assert.match(veil, /background:rgba\(15,17,21,\.5\)/);
  assert.ok(button("Sign in"), "the Sign in button");
  assert.ok(button("Test"), "the Test button");
  assert.equal(doc.querySelectorAll("[data-main]").length, 1, "one main button");
  assert.equal(el(doc, ".ck-state").textContent, "Not connected yet");
});

test("Sign in asks the connector's own link route and opens the hosted sign-in in a pop-up", async () => {
  const { calls, opened, button, done } = await render({ link: { url: LINK, expiresAt: "2026-12-09T12:30:00.000Z" } });
  button("Sign in").click();
  await tick();
  assert.deepEqual(
    calls.map(c => [c.url, c.method]),
    [["/api/v3/connections/messaging/unipile/link", "POST"]]
  );
  assert.equal(opened.length, 1);
  assert.equal(opened[0].url, LINK);
  assert.match(opened[0].features ?? "", /popup/);
  assert.deepEqual(done, [], "the window answers only after the test");
});

test("after the sign-in, Test answers connected", async () => {
  const { doc, calls, button, done } = await render({ test: { state: "connected" } });
  button("Test").click();
  await tick();
  assert.deepEqual(
    calls.map(c => c.url),
    ["/api/v3/connections/messaging/unipile/test"]
  );
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test answers failed with the reason, in words", async () => {
  const { doc, button, done } = await render({
    test: { state: "failed", reason: "no messaging account is signed in yet" }
  });
  button("Test").click();
  await tick();
  assert.equal(
    el(doc, ".ck-state").textContent,
    "Not connected: the test failed: no messaging account is signed in yet"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "no messaging account is signed in yet" }]);
});

test("a link the server could not make answers failed with the reason, and opens nothing", async () => {
  const { opened, button, done } = await render({
    link: { error: { code: "unavailable", message: "the address of the messaging service is not set" } }
  });
  button("Sign in").click();
  await tick();
  assert.equal(opened.length, 0);
  assert.deepEqual(done, [{ result: "failed", reason: "the address of the messaging service is not set" }]);
});

test("the close button answers closed, once", async () => {
  const { doc, done } = await render({});
  const close = el(doc, ".ck-close");
  close.click();
  close.click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
