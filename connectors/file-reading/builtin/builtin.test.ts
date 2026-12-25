/* Tests of the built-in file reading (connectors/file-reading/builtin/): the text of the invented PDF and Word files
   of testfiles/ (made by testfiles/make.mjs, their texts in its KNOWN), the scanned PDF that answers needs-ocr, the
   refusals, nothing sent out while reading, the README's licences, the kind's contract tests and the Connect window
   rendered in jsdom with the kit. Invented data only; no network, no database, no port.
   Run: node --test connectors/file-reading/builtin/builtin.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { KNOWN, FILES, docx } from "./testfiles/make.mjs";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { el } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const b64 = name => readFileSync(path.join(HERE, "testfiles", name)).toString("base64");
const connector = async () => {
  const mod = await import(pathToFileURL(path.join(HERE, "index.ts")).href);
  return typeof mod.default === "function" ? mod.default({ env: {} }) : mod.default;
};
/** Asserts that `p` throws ConnectorError "invalid" with the given reason (the seed's code). */
async function refuses(p, reason) {
  await assert.rejects(p, e => {
    assert.ok(e instanceof Error && "code" in e && "reason" in e);
    assert.equal(e.name, "ConnectorError");
    assert.equal(e.code, "invalid");
    assert.equal(e.reason, reason);
    return true;
  });
}

test("the committed test files are the ones testfiles/make.mjs makes", () => {
  for (const [name, make] of Object.entries(FILES))
    assert.ok(make().equals(readFileSync(path.join(HERE, "testfiles", name))), name);
});

test("a PDF answers its known text, page by page, and its number of pages", async () => {
  const c = await connector();
  const out = await c.read({ name: "invented-resume.pdf", type: "pdf", base64: b64("invented-resume.pdf") });
  assert.deepEqual(out, { text: KNOWN.pdfPages.join("\n\n"), pages: 2 });
});

test("a Word file answers its known text and no pages", async () => {
  const c = await connector();
  const out = await c.read({ name: "invented-resume.docx", type: "docx", base64: b64("invented-resume.docx") });
  assert.deepEqual(out, { text: KNOWN.docx.join("\n\n"), pages: null });
});

test("a text file answers its text and no pages", async () => {
  const c = await connector();
  const out = await c.read({
    name: "invented.txt",
    type: "txt",
    base64: Buffer.from("Invented line one.\nInvented line two.").toString("base64")
  });
  assert.deepEqual(out, { text: "Invented line one.\nInvented line two.", pages: null });
});

test("a scanned PDF (pictures only, no text) answers needs-ocr, as the seed does with OCR off", async () => {
  const c = await connector();
  await refuses(
    c.read({ name: "invented-scanned.pdf", type: "pdf", base64: b64("invented-scanned.pdf") }),
    "needs-ocr"
  );
});

test("the refusals: empty, not the type it says, wrong shape", async () => {
  const c = await connector();
  await refuses(c.read({ name: "invented.pdf", type: "pdf", base64: "" }), "empty");
  await refuses(
    c.read({ name: "invented.pdf", type: "pdf", base64: Buffer.from("not a PDF at all, invented").toString("base64") }),
    "unreadable"
  );
  await refuses(
    c.read({
      name: "invented.docx",
      type: "docx",
      base64: Buffer.from("not a Word file, invented").toString("base64")
    }),
    "unreadable"
  );
  await refuses(c.read({ name: "invented.pdf", type: "docx", base64: b64("invented-resume.pdf") }), "unreadable");
  await refuses(c.read({ name: "invented.odt", type: "odt", base64: "aW52ZW50ZWQ=" }), "unsupported");
  await refuses(c.read({ name: "invented.pdf", type: "pdf" }), "bad-request");
});

test("a file over the size limit is refused before it is read", async () => {
  const { MAX_BYTES } = await import(pathToFileURL(path.join(HERE, "index.ts")).href);
  const c = await connector();
  await refuses(
    c.read({ name: "invented.txt", type: "txt", base64: Buffer.alloc(MAX_BYTES + 1, 65).toString("base64") }),
    "too-big"
  );
});

test("a small Word file that unpacks to a huge one is refused, and the app goes on meanwhile", async () => {
  const bytes = docx(Array(400_000).fill("a"), true);
  assert.ok(bytes.length < 200_000, `${bytes.length} bytes`);
  const c = await connector();
  let late = 0,
    last = performance.now();
  const beat = setInterval(() => {
    late = Math.max(late, performance.now() - last);
    last = performance.now();
  }, 20);
  await refuses(c.read({ name: "invented.docx", type: "docx", base64: bytes.toString("base64") }), "too-long");
  clearInterval(beat);
  assert.ok(late < 1000, `the main thread waited ${Math.round(late)} ms`);
});

test("nothing leaves the machine while reading: no fetch is made", async () => {
  const c = await connector();
  const real = globalThis.fetch;
  const sent: string[] = [];
  globalThis.fetch = async u => {
    sent.push(String(u));
    throw new Error("no call leaves");
  };
  try {
    await c.read({ name: "invented-resume.pdf", type: "pdf", base64: b64("invented-resume.pdf") });
    await c.read({ name: "invented-resume.docx", type: "docx", base64: b64("invented-resume.docx") });
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(sent, []);
});

test("connect.test answers connected: the readers are inside the app and need no key", async () => {
  const c = await connector();
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
  assert.equal(typeof c.label, "string");
  assert.doesNotMatch(c.label, /pdf\.js|pdfjs|mammoth/i, "the label names no library");
});

test("the README names each library and its licence, as installed", () => {
  const readme = readFileSync(path.join(HERE, "README.md"), "utf8");
  const require = createRequire(import.meta.url);
  for (const lib of ["pdfjs-dist", "mammoth"]) {
    const pkg = require(`${lib}/package.json`);
    assert.match(pkg.license, /^(MIT|BSD-[23]-Clause|Apache-2\.0)$/, `${lib} has an allowed licence`);
    assert.ok(readme.includes(`${lib} ${pkg.version}`), `README names ${lib} ${pkg.version}`);
    assert.ok(readme.includes(pkg.license), `README names ${pkg.license}`);
  }
});

test("the kind's contract tests all pass (pnpm run test:connector file-reading builtin)", async () => {
  const results = await runContract("file-reading", "builtin");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.ok(results.some(r => r.test === "connect-window" && r.ok));
});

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
    kind: "file-reading",
    name: "builtin",
    state: { state: "not-connected" },
    brand: { colour: "#336699" },
    done: a => done.push({ ...a })
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the window is built from the kit: no key box (none is needed), one Test button, a darkened and blurred backdrop", async () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key"), null);
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur\(6px\)/);
  assert.match(doc.body.textContent, /No key is needed/);
});

test("the window answers connected after a test that connects, through its own route only", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls, [{ url: "/api/v3/connections/file-reading/builtin/test", body: {} }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("the window answers failed with the reason after a test that fails", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the PDF reader did not load" });
  el(doc, ".ck-test").click();
  await settle();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the PDF reader did not load.");
  assert.deepEqual(done, [{ result: "failed", reason: "the PDF reader did not load" }]);
});

test("the window answers closed when it is closed", async () => {
  const { doc, done } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
