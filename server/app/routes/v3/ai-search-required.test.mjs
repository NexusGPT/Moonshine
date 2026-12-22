// node --test server/app/routes/v3/ai-search-required.test.mjs : the required and offered keyword groups of the two routes that answer
// searchFields require 1 group, write-search's fields 3; the others are offered in key.more. Through the app's router over HTTP, both AI
// steps faked by the FAKE step runner of _ai-fake-runner.mjs (no AI call). Invented texts only.
// AI_ROUTE_FILE / WRITE_SEARCH_ROUTE_FILE=<absolute path> test another copy (beside this file, its name starting with "_").
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, envelope, STEPS, SEARCH_STEP } from "./_ai-fake-runner.mjs";
import { portOf } from "../../../port-of.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AI_FILE = process.env.AI_ROUTE_FILE || path.join(HERE, "ai.mjs");
const WS_FILE = process.env.WRITE_SEARCH_ROUTE_FILE || path.join(HERE, "ai-write-search.mjs");
const { createAppRouter } = await import(pathToFileURL(path.join(HERE, "../../router.mjs")).href);

const TEXT =
  "Invented job: a bid manager in Ghent for tenders, public procurement, BIM, rail and cost control, French required.";
const READ_OUT = {
  noNeed: false,
  title: "Bid manager",
  criteria: [
    { text: "Speaks French", priority: "must-have", factor: "languages", origin: "stated", quote: "French required" }
  ],
  conditions: [],
  questions: []
};
const kw = (concept, en, from) => ({ concept, fr: [], nl: [], en, from });
const SEARCH_OUT = {
  plan: "Invented reading.",
  noSearch: false,
  location: [{ value: "Ghent", from: "in Ghent" }],
  languages: [{ value: "French", level: null, from: "French required" }],
  keywords: [
    kw("Tender", ["tender", "bid"], "tenders"),
    kw("Public procurement", ["public procurement"], "public procurement"),
    kw("BIM", ["bim"], "BIM"),
    kw("Rail", ["rail", "railway"], "rail"),
    kw("Cost control", ["cost control"], "cost control")
  ],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: null,
  notes: []
};
const MORE = from =>
  [
    ["Tender", ["tender", "bid"]],
    ["Public procurement", ["public procurement"]],
    ["BIM", ["bim"]],
    ["Rail", ["rail", "railway"]],
    ["Cost control", ["cost control"]]
  ]
    .slice(from)
    .map(([label, words]) => ({ label, words }));

let fake, server, base, root;
before(async () => {
  fake = await startFake();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "app-required-root-"));
  fs.symlinkSync(AI_FILE, path.join(root, "ai.mjs"));
  fs.symlinkSync(WS_FILE, path.join(root, "ai-write-search.mjs"));
  const router = await createAppRouter({ db: null, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "the route files load in the router");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(r);
    });
  if (fake) await fake.close();
  if (root) fs.rmSync(root, { recursive: true, force: true });
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  fake.reply = req => ({ status: 200, body: envelope(req.step === SEARCH_STEP ? SEARCH_OUT : READ_OUT) });
});
const keep = { error: console.error, log: console.log };
const post = async (name, body) => {
  console.error = () => {};
  console.log = () => {};
  try {
    const r = await fetch(`${base}/api/v3/ai/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" },
      body: JSON.stringify(body)
    });
    return { status: r.status, body: await r.json() };
  } finally {
    Object.assign(console, keep);
  }
};

test("G5 read-need's searchFields require the first group and offer the 4 others; its search is unchanged", async () => {
  const r = await post("read-need", { text: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(
    fake.seen.some(s => s.step === STEPS["read-need"]) && fake.seen.some(s => s.step === SEARCH_STEP),
    "both steps asked"
  );
  assert.deepEqual(r.body.searchFields.key, {
    inc: ["tender", "bid"],
    groups: [["tender", "bid"]],
    labels: ["Tender"],
    more: MORE(1)
  });
  assert.deepEqual(r.body.searchFields.loc, { inc: ["Ghent"] });
  assert.equal(r.body.search.keywords.length, 5, "the writer's search keeps its 5 groups");
});

test("G5 write-search's fields require up to the first three groups and offer the 2 others", async () => {
  const r = await post("write-search", { sentence: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true);
  assert.deepEqual(r.body.fields.key, {
    inc: ["tender", "bid", "public procurement", "bim"],
    groups: [["tender", "bid"], ["public procurement"], ["bim"]],
    labels: ["Tender", "Public procurement", "BIM"],
    more: MORE(3)
  });
  assert.deepEqual(
    Object.keys(r.body),
    ["available", "search", "fields", "notes", "ms", "check", "sample"],
    "nothing else of the answer changes but check (round 4) and sample"
  );
  assert.deepEqual(
    r.body.check,
    { outcome: "no-specialty", dropped: 0, added: 0, offered: 0, ignored: 0, ms: 0 },
    "the writer names no specialty: the check is not called"
  );
});

test("G5 sample: the steps answered by the canned runner with sample true give sample true on both routes; no sample, sample false", async () => {
  assert.equal((await post("read-need", { text: TEXT })).body.sample, false);
  assert.equal((await post("write-search", { sentence: TEXT })).body.sample, false);
  fake.reply = req => ({ output: req.step === SEARCH_STEP ? SEARCH_OUT : READ_OUT, sample: true });
  assert.equal((await post("read-need", { text: TEXT })).body.sample, true);
  assert.equal((await post("write-search", { sentence: TEXT })).body.sample, true);
});
