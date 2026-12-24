/* The Connect window of the company-site logo connector, drawn by the real kit (public/app/_kit/connect-kit.js) in a
   jsdom page: it answers once, with connected, failed with a reason, or closed; it calls only its own "test" path.
   Run: node --test connectors/company-logos/site/connect-window.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { el } from "../../../server/page-of.ts";

const KIT = readFileSync(new URL("../../../public/app/_kit/connect-kit.js", import.meta.url), "utf8");

/** Opens the window in a fresh page; answer: what the server answers to the Test call. */
async function openWindow(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", url: "http://127.0.0.1/" });
  const calls: { url: string; method: string | undefined }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    return Response.json(answer);
  };
  dom.window.eval(KIT);
  globalThis.document = dom.window.document;
  const mod = await import("./connect-window.js");
  const done: unknown[] = [];
  const frame = dom.window.ConnectKit.open(mod, {
    kind: "company-logos",
    name: "site",
    state: { state: "not-connected" },
    brand: {},
    done: a => done.push({ ...a })
  });
  return { dom, doc: dom.window.document, calls, done, frame };
}
const settle = () => new Promise(r => setTimeout(r, 0));

test("connected: the Test button calls the connector's own test path and the window answers connected", async () => {
  const w = await openWindow({ state: "connected" });
  assert.ok(w.doc.querySelector("[data-ck-veil]"), "the pop-up is drawn by the kit");
  assert.match(w.doc.body.textContent, /No key is needed/);
  el(w.doc, ".ck-test").click();
  await settle();
  assert.deepEqual(w.calls, [{ url: "/api/v3/connections/company-logos/site/test", method: "POST" }]);
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("failed: the window shows the reason and answers failed with it", async () => {
  const w = await openWindow({ state: "failed", reason: "the reader is switched off" });
  el(w.doc, ".ck-test").click();
  await settle();
  assert.deepEqual(w.done, [{ result: "failed", reason: "the reader is switched off" }]);
  assert.match(el(w.doc, ".ck-state").textContent, /switched off/);
});

test("closed: the close button answers closed, once", async () => {
  const w = await openWindow({ state: "connected" });
  const close = el(w.doc, ".ck-close");
  close.click();
  close.click();
  assert.deepEqual(w.done, [{ result: "closed" }]);
  assert.equal(w.doc.querySelector("[data-ck-veil]"), null);
});
