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

const KIT = ["connect-kit.js", "connect-kit-answers.js"].map(f =>
  readFileSync(path.join(ROOT, "public/app/_kit", f), "utf8")
);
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

const KEY_PAGES: { [service: string]: string } = {
  "ai-steps/direct": "https://platform.openai.com/api-keys",
  "crm/hubspot": "https://app.hubspot.com/l/private-apps",
  "email/smtp": "https://myaccount.google.com/apppasswords",
  "messaging/prism": "https://tryprism.com/developers",
  "messaging/unipile": "https://dashboard.unipile.com",
  "people-search/pdl": "https://dashboard.peopledatalabs.com/api-keys",
  "people-search/prism": "https://tryprism.com/developers",
  "people-search/renidly": "https://renidly.com/dashboard/key"
};
for (const { kind, name, file } of windows)
  test(`${kind}/${name}: one main button, a close button, its services and a way out`, async t => {
    const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
    dom.window.fetch = async () => Response.json({ state: "failed", reason: "an invented refusal" });
    for (const file of KIT) dom.window.eval(file);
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
    const at = (sel: string) => doc.querySelector(sel)?.getAttribute("href") ?? undefined;
    /* a window with steps names its page in them, checked by its own tests; the table is about the windows without */
    if (doc.querySelector(".ck-steps")) assert.match(at(".ck-steps a") ?? "", /^https:\/\//, "its steps open the page");
    else assert.equal(at(".ck-first a"), KEY_PAGES[`${kind}/${name}`], "a button opens the page where the key is");
    const words = el(doc, ".ck-card").textContent;
    assert.doesNotMatch(words, /\bTest\b/, "no word names a button that is gone");
    el(doc, ".ck-close").click();
    assert.equal(doc.querySelector("[data-ck-veil]"), null);
    assert.deepEqual(done, [{ result: "closed" }]);
  });
