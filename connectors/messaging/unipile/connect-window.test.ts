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
import { el, input } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const LINK = "https://account.invented.test/sign-in/invented-link-0001";
const tick = () => new Promise(r => setTimeout(r, 20));

/** Renders the window with the server answering `answers[path]` for each call. */
async function render(answers: { [path: string]: unknown }, mayType = true) {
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
    mayType,
    done: a => done.push({ ...a })
  });
  const doc = dom.window.document;
  const button = (words: string) => {
    const b = [...doc.querySelectorAll("button")].find(b => b.textContent === words);
    assert.ok(b, `the page draws the ${words} button`);
    return b;
  };
  return { doc, calls, opened, done, button, dom };
}

test("connect-window.js names no route: it calls through the kit only", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\/|innerHTML|fetch\(/);
});

/** Types the address and the key, and presses Connect. */
async function connect({ doc, button }: Awaited<ReturnType<typeof render>>) {
  input(doc, "[data-ck-field=address]").value = "api1.invented.test:13111";
  input(doc, "[data-ck-field=key]").value = "invented|key";
  button("Connect").click();
  await tick();
}
const TEST_URL = "/api/v3/connections/messaging/unipile/test";
const PACKED = "api1.invented.test%3A13111|invented%7Ckey";

test("the window asks for the address and the key; with one of them missing, nothing is sent", async () => {
  const w = await render({});
  w.button("Connect").click();
  await tick();
  assert.match(el(w.doc, ".ck-state").textContent, /Type the API address/);
  assert.deepEqual(w.calls, []);
});

test("an account signed in at the service already: the address and the key are sent together, and it is connected", async () => {
  const w = await render({ test: { state: "connected", account: "Invented Person" } });
  await connect(w);
  assert.deepEqual(
    w.calls.map(c => [c.url, c.body]),
    [[TEST_URL, { key: PACKED }]]
  );
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("no account signed in yet: Sign in opens the service's page in a pop-up, and Connect looks again with the kept key", async () => {
  const answers: { [path: string]: unknown } = { test: { state: "connected" }, link: { url: LINK } };
  const w = await render(answers);
  await connect(w);
  assert.deepEqual(w.done, [], "the window stays open for the sign-in");
  assert.match(el(w.doc, ".ck-state").textContent, /^Connected: now sign in/);
  w.button("Sign in").click();
  await tick();
  assert.equal(w.opened[0].url, LINK);
  assert.match(w.opened[0].features ?? "", /popup/);
  answers.test = { state: "connected", account: "Invented Person" };
  w.button("Connect").click();
  await tick();
  assert.deepEqual(w.calls.at(-1), { url: TEST_URL, method: "POST", body: {} });
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("closed before the sign-in, the kept key still makes it connected", async () => {
  const w = await render({ test: { state: "connected" } });
  await connect(w);
  el(w.doc, ".ck-close").click();
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("closed while its test runs: the page is told once the service is in use", async () => {
  const w = await render({ test: { state: "connected" } });
  input(w.doc, "[data-ck-field=address]").value = "api1.invented.test:13111";
  input(w.doc, "[data-ck-field=key]").value = "invented";
  w.button("Connect").click();
  el(w.doc, ".ck-close").click();
  await tick();
  assert.deepEqual(w.done, [{ result: "closed" }, { result: "connected" }]);
});

test("a member tests it and is done: the sign-in at the service is the administrator's", async () => {
  const w = await render({ test: { state: "connected" } }, false);
  w.button("Connect").click();
  await tick();
  assert.deepEqual(w.done, [{ result: "connected" }]);
  assert.equal([...w.doc.querySelectorAll("button")].filter(b => b.textContent === "Sign in").length, 0);
});

test("a refused key, or a sign-in link that cannot be made, says why and leaves the window open", async () => {
  const w = await render({ test: { state: "failed", reason: "the key was refused" } });
  await connect(w);
  assert.match(el(w.doc, ".ck-state").textContent, /^Not connected: the key was refused\./);
  const l = await render({ test: { state: "connected" }, link: { error: { message: "the service is down" } } });
  await connect(l);
  l.button("Sign in").click();
  await tick();
  assert.match(el(l.doc, ".ck-state").textContent, /^Not connected: the service is down\./);
  assert.equal(l.opened.length, 0);
  assert.deepEqual([w.done, l.done], [[], []]);
});

test("the close button answers closed, once", async () => {
  const { doc, done } = await render({});
  const close = el(doc, ".ck-close");
  close.click();
  close.click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
