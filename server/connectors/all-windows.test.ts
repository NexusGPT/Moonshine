/* Every connector's Connect window, drawn by the kit in jsdom as the Connections page opens it: one main button, a way to
   close it, the list of services, Stop using it, and no error. Invented data only; the page's fetch is a stand-in.
   Run: node --test server/connectors/all-windows.test.ts */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el } from "../page-of.ts";
import { ROOT } from "../settings/load.ts";
import { KINDS } from "./kinds.ts";

const KIT = readFileSync(path.join(ROOT, "public/app/_kit/connect-kit.js"), "utf8");
const windows = KINDS.flatMap(kind =>
  readdirSync(path.join(ROOT, "connectors", kind))
    .map(name => ({ kind, name, file: path.join(ROOT, "connectors", kind, name, "connect-window.js") }))
    .filter(w => existsSync(w.file))
);

test("every connector of the installation has a window", () => {
  const folders = KINDS.flatMap(kind =>
    readdirSync(path.join(ROOT, "connectors", kind), { withFileTypes: true }).filter(d => d.isDirectory())
  );
  assert.equal(windows.length, folders.length);
});

for (const { kind, name, file } of windows)
  test(`${kind}/${name}: one main button, a close button, its services and a way out`, async t => {
    const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
    dom.window.fetch = async () => Response.json({ state: "failed", reason: "an invented refusal" });
    dom.window.eval(KIT);
    const had = globalThis.document;
    globalThis.document = dom.window.document;
    t.after(() => {
      globalThis.document = had;
    });
    const doc = dom.window.document,
      done: unknown[] = [];
    dom.window.ConnectKit.open(await import(pathToFileURL(file).href), {
      kind,
      name,
      state: { state: "not-connected" },
      brand: {},
      done: (a: object) => done.push({ ...a }),
      pick() {},
      leave: { words: "Invented words.", go: async () => undefined },
      services: [
        { name, label: "This one", loads: true, current: false },
        { name: "invented-other", label: "Another", loads: true, current: true }
      ]
    });
    /* a window may ask one question first */
    doc.querySelector<HTMLElement>("[data-ck-pick]")?.click();
    assert.equal(doc.querySelectorAll(".ck-test").length, 1);
    assert.equal(doc.querySelectorAll("[data-ck-service]").length, 2);
    assert.ok(el(doc, "[data-ck-leave]"));
    const words = el(doc, ".ck-card").textContent;
    assert.doesNotMatch(words, /\bTest\b/, "no word names a button that is gone");
    el(doc, ".ck-close").click();
    assert.equal(doc.querySelector("[data-ck-veil]"), null);
    assert.deepEqual(done, [{ result: "closed" }]);
  });
