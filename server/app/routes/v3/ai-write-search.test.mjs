// node --test server/app/routes/v3/ai-write-search.test.mjs : POST /api/v3/ai/write-search (bar line G8 of
// the FAKE step runner of _ai-fake-runner.mjs (no AI call). Invented sentences only. WRITE_SEARCH_ROUTE_FILE=<absolute path> tests another copy of the route
// (it must sit in this folder, its name starting with "_", so its imports resolve); a mutant must go red.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, envelope, SEARCH_STEP } from "./_ai-fake-runner.mjs";
import { StepError } from "../../../ai/step.mjs";
import { languageLists } from "./ai.mjs";
import { searchToFields } from "./_ai-search-fields.mjs";
import { portOf } from "../../../port-of.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.WRITE_SEARCH_ROUTE_FILE || path.join(HERE, "ai-write-search.mjs");
const MOD = await import(pathToFileURL(FILE).href);
const { createAppRouter } = await import(pathToFileURL(path.join(HERE, "../../router.mjs")).href);

const SENT = "Bid manager around Ghent, tenders and public procurement, speaks Dutch, ex Invented Rail";
const ANSWER = {
  plan: "Invented reading.",
  noSearch: false,
  location: [{ value: "Ghent", from: "around Ghent" }],
  languages: [{ value: "Dutch", level: null, from: "speaks Dutch" }],
  keywords: [
    { concept: "Tender", fr: ["appel d'offres"], nl: ["aanbesteding"], en: ["tender", "bid"], from: "tenders" },
    {
      concept: "Public procurement",
      fr: ["marchés publics"],
      nl: ["overheidsopdrachten"],
      en: ["public procurement"],
      from: "public procurement"
    }
  ],
  pastCompanies: [{ value: "Invented Rail", from: "ex Invented Rail" }],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: null,
  notes: ["No years were said."]
};

let fake, server, base, root;
const logs = [];
const keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
before(async () => {
  fake = await startFake();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "app-write-search-root-"));
  fs.symlinkSync(FILE, path.join(root, "ai-write-search.mjs"));
  fs.symlinkSync(path.join(HERE, "ai-read-search.mjs"), path.join(root, "ai-read-search.mjs"));
  const router = await createAppRouter({ db: null, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "the route files load in the router");
  assert.equal(router.report().registered, 2);
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  Object.assign(console, keep);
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
  fake.reply = () => ({ status: 200, body: envelope(ANSWER) });
});

/** One POST through the router; the server's log lines of that call are kept in `logs`. */
async function post(name, body, { signedIn = true } = {}) {
  logs.length = 0;
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
  try {
    const r = await fetch(`${base}/api/v3/ai/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(signedIn ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" } : {})
      },
      body: JSON.stringify(body)
    });
    return { status: r.status, body: await r.json() };
  } finally {
    Object.assign(console, keep);
  }
}
const off = r => {
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), ["available", "reason", "sample"]);
  assert.equal(r.body.available, false);
  assert.equal(r.body.sample, false);
  return r.body.reason;
};

test("G8 a good step answer gives available true with search, fields, notes, ms, check and sample; the step write-keywords gets { text, title: null, languageList }", async () => {
  const r = await post("write-search", { sentence: `  ${SENT}  ` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body), ["available", "search", "fields", "notes", "ms", "check", "sample"]);
  assert.equal(r.body.sample, false);
  assert.deepEqual(r.body.check, { outcome: "no-specialty", dropped: 0, added: 0, offered: 0, ignored: 0, ms: 0 });
  assert.equal(r.body.available, true);
  assert.deepEqual(
    r.body.search.keywords.map(k => k.concept),
    ["Tender", "Public procurement"]
  );
  assert.deepEqual(r.body.fields, searchToFields(r.body.search));
  assert.deepEqual(r.body.fields.key.groups, [
    ["appel d'offres", "aanbesteding", "tender", "bid"],
    ["marchés publics", "overheidsopdrachten", "public procurement"]
  ]);
  assert.deepEqual(r.body.notes, ["No years were said."]);
  assert.ok(Number.isInteger(r.body.ms) && r.body.ms >= 0);
  assert.equal(fake.seen.length, 1);
  assert.equal(fake.seen[0].step, SEARCH_STEP);
  const lists = languageLists();
  assert.ok(lists);
  assert.deepEqual(fake.seen[0].body.input, { text: SENT, title: null, languageList: lists.languages });
  assert.ok(
    logs.some(l =>
      /write-search: ok location=1 languages=1 keywords=2 years=0 dropped=none fields=4 groups=2 ms=\d+/.test(l)
    ),
    logs.join(" | ")
  );
});

test("G8 the task finding nothing to search gives available true, search null, fields {} and notes []", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ ...ANSWER, noSearch: true }) });
  const r = await post("write-search", { sentence: SENT });
  assert.deepEqual(r.body, {
    available: true,
    search: null,
    fields: {},
    notes: [],
    ms: r.body.ms,
    check: { outcome: "no-core", dropped: 0, added: 0, offered: 0, ignored: 0, ms: 0 },
    sample: false
  });
});

test("G8 the step not ready (a StepError: its folder lacks a file): available false naming the fault in words", async () => {
  fake.reply = () => ({ throws: new StepError(SEARCH_STEP, "no input.schema.json in its folder") });
  assert.equal(
    off(await post("write-search", { sentence: SENT })),
    "the AI step write-keywords is not ready on this server: no input.schema.json in its folder"
  );
  assert.ok(
    logs.some(l => /write-search: failed not-ready ms=\d+$/.test(l)),
    logs.join(" | ")
  );
  assert.equal(fake.seen.length, 1);
});

test("G8 a failed call: available false with the real reason, the sentence cut out of it and out of every log line", async () => {
  fake.reply = req => ({
    throws: Object.assign(new Error(`upstream broke on "${req.input.text}"`), { code: "unavailable" })
  });
  const reason = off(await post("write-search", { sentence: SENT }));
  assert.match(reason, /^the AI step write-keywords failed: /);
  assert.ok(!reason.includes(SENT), reason);
  for (const w of [SENT, "Ghent", "public procurement", "Invented Rail"])
    assert.ok(!logs.some(l => l.includes(w)), `a log line holds "${w}": ${logs.join(" | ")}`);
  assert.ok(
    logs.some(l => /write-search: failed \S+/.test(l)),
    logs.join(" | ")
  );
});

test("G8 sample: the canned runner's sample answer gives sample true", async () => {
  fake.reply = () => ({ output: ANSWER, sample: true });
  const r = await post("write-search", { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true);
  assert.equal(r.body.sample, true);
});

test("G8 a late call (the time limit): available false; the limit is 40,000 ms (writer-wait W6: the larger model answers in 19 to 25 s)", async () => {
  assert.equal(MOD.WRITE_SEARCH_TIMING.timeoutMs, 40000);
  const keepMs = MOD.WRITE_SEARCH_TIMING.timeoutMs;
  MOD.WRITE_SEARCH_TIMING.timeoutMs = 300;
  try {
    fake.reply = () => ({ status: 200, body: envelope(ANSWER), delayMs: 1500 });
    const t0 = Date.now();
    const reason = off(await post("write-search", { sentence: SENT }));
    const ms = Date.now() - t0;
    assert.match(reason, /gave no answer within 0\.3 seconds/);
    assert.ok(ms < 1200, `the route waited ${ms} ms`);
  } finally {
    MOD.WRITE_SEARCH_TIMING.timeoutMs = keepMs;
  }
});

test("G8 a malformed answer: available false naming the fault (never a value)", async () => {
  for (const out of [{ something: "else" }, { ...ANSWER, keywords: "Tender" }]) {
    fake.reply = () => ({ status: 200, body: envelope(out) });
    assert.match(
      off(await post("write-search", { sentence: SENT })),
      /answered something that is not its declared form: /,
      JSON.stringify(out)
    );
  }
  /* an answer that is not JSON holds no output object: the step runner refuses it before the form is read (_ai-map.mjs askStep) */
  fake.reply = () => ({ status: 200, body: envelope("not json at all") });
  assert.equal(
    off(await post("write-search", { sentence: SENT })),
    "the AI step write-keywords failed: the answer holds no output object"
  );
});

test("G8 an empty or missing sentence is refused as read-search refuses it; 1,000 pass; no call (long-text F1: 1,001 is no longer refused by write-search)", async () => {
  for (const body of [{}, { sentence: "" }, { sentence: "   " }, { sentence: 7 }]) {
    const w = await post("write-search", body),
      r = await post("read-search", body);
    assert.equal(w.status, 400, JSON.stringify(body));
    assert.deepEqual(w.body, r.body, "the same refusal as read-search: " + JSON.stringify(body));
    assert.equal(w.body.error.field, "sentence");
  }
  assert.equal(fake.seen.length, 0);
  const ok = await post("write-search", { sentence: "x".repeat(1000) });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test("G8 no sign-in is refused (401) as read-search refuses it, and no call", async () => {
  const w = await post("write-search", { sentence: SENT }, { signedIn: false }),
    r = await post("read-search", { sentence: SENT }, { signedIn: false });
  assert.equal(w.status, 401);
  assert.deepEqual(w.body, r.body);
  assert.equal(fake.seen.length, 0);
});

/* Invented texts only; the step is faked. */
const LONG = (
  "Invented Harbour Logistics looks for a bid manager around Ghent who speaks Dutch and French, leads public tenders, writes offers and " +
  "works with the sales team on railway and port projects; five years in procurement are asked. "
)
  .repeat(8)
  .trim()
  .slice(0, 1700);

test("F1 a 1,700-character text reaches the faked step and answers 200 available true", async () => {
  assert.equal(LONG.length, 1700);
  const r = await post("write-search", { sentence: LONG });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true);
  assert.equal(fake.seen.length, 1);
  assert.equal(fake.seen[0].body.input.text, LONG);
});

test("F1 the limit is WRITE_SENTENCE_MAX = 12,000: 12,000 characters pass, 12,001 answer 400 naming the limit, no call", async () => {
  assert.equal(MOD.WRITE_SENTENCE_MAX, 12000);
  const ok = await post("write-search", { sentence: "  " + "x".repeat(12000) + "  " });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(fake.seen.length, 1);
  fake.seen.length = 0;
  const no = await post("write-search", { sentence: "x".repeat(12001) });
  assert.equal(no.status, 400, JSON.stringify(no.body));
  assert.equal(no.body.error.field, "sentence");
  assert.equal(no.body.error.message, "sentence is at most 12000 characters");
  assert.equal(fake.seen.length, 0);
});

test("F1 read-search still refuses 1,001 characters with its own limit of 1,000", async () => {
  const r = await post("read-search", { sentence: "x".repeat(1001) });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal(r.body.error.message, "sentence is at most 1000 characters");
});
