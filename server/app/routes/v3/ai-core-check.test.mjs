// read-need and write-search go through the app's router over HTTP; the three
// AI steps (read-need, write-keywords, check-keywords) are the FAKE step runner of _ai-fake-runner.mjs: no AI call. Invented texts only.
// AI_ROUTE_FILE / CORE_CHECK_FILE=<absolute path> test other copies (beside this file, names starting with "_"; ai.mjs must import the
// copy of the check for CORE_CHECK_FILE to matter).
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, envelope, callsOf, SEARCH_STEP, CORE_CHECK_STEP } from "./_ai-fake-runner.mjs";
import { StepError } from "../../../ai/step.mjs";
import { mapNeedSearch } from "./_ai-need-search.mjs";
import { searchToFields } from "./_ai-search-fields.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AI_FILE = process.env.AI_ROUTE_FILE || path.join(HERE, "ai.mjs");
const AI = await import(pathToFileURL(AI_FILE).href);
const CC = await import(pathToFileURL(process.env.CORE_CHECK_FILE || path.join(HERE, "_ai-core-check.mjs")).href);
const WS = await import(pathToFileURL(path.join(HERE, "ai-write-search.mjs")).href);
const { createAppRouter } = await import(pathToFileURL(path.join(HERE, "../../router.mjs")).href);

const TEXT =
  "Invented job: a bid manager in Ghent who writes tenders and answers appels d'offres for public works, with BIM; French required; a young team.";
const READ_OUT = {
  noNeed: false,
  title: "Bid manager",
  criteria: [
    { text: "Speaks French", priority: "must-have", factor: "languages", origin: "stated", quote: "French required" }
  ],
  conditions: [],
  questions: []
};
const CORE = {
  concept: "Bid management",
  fr: ["appel d'offres", "Tender"],
  nl: ["aanbesteding", "tender"],
  en: ["tender", "bid", "bid manager"],
  from: "bid manager"
};
const WRITER = {
  plan: {
    reading: "Invented reading.",
    mainFunction: { en: "bid management", fr: "gestion des offres", from: "bid manager" }
  },
  noSearch: false,
  location: [{ value: "Ghent", from: "in Ghent" }],
  languages: [{ value: "French", level: null, from: "French required" }],
  keywords: [
    CORE,
    { concept: "Public works", fr: ["travaux publics"], nl: [], en: ["public works"], from: "public works" }
  ],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: null,
  notes: ["Invented note."]
};
const LISTS = AI.languageLists();
/** @import { NeedSearchAnswer } from "./_ai-need-search.mjs" */
/** @param {NeedSearchAnswer} [w] @param {string} [text] */
const writerSearch = (w = WRITER, text = TEXT) => mapNeedSearch(w, text, LISTS).search;
const V = (term, keep, reason = keep ? "ok" : "generic") => ({ term, keep, reason });

let fake, server, base, root, checkReply;
const logs = [];
const keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
before(async () => {
  fake = await startFake();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "app-core-check-root-"));
  fs.symlinkSync(AI_FILE, path.join(root, "ai.mjs"));
  fs.symlinkSync(path.join(HERE, "ai-write-search.mjs"), path.join(root, "ai-write-search.mjs"));
  const router = await createAppRouter({ db: null, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "the route files load in the router");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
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
let writerOut, writerDelay;
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  writerOut = WRITER;
  writerDelay = 0;
  checkReply = () => ({ status: 200, body: envelope({ verdicts: [], add: [] }) });
  fake.reply = req =>
    req.step === SEARCH_STEP
      ? { status: 200, body: envelope(writerOut), delayMs: writerDelay }
      : req.step === CORE_CHECK_STEP
        ? checkReply(req)
        : { status: 200, body: envelope(READ_OUT) };
});
const post = async (name, body) => {
  logs.length = 0;
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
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
const ws = async () => {
  const r = await post("write-search", { sentence: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  return r.body;
};
const checkCalls = () => callsOf(fake, CORE_CHECK_STEP);

test("L1 the check step not ready (a StepError): the check fails open, outcome failed, the writer's search and fields whole, in both routes", async () => {
  checkReply = () => ({ throws: new StepError(CORE_CHECK_STEP, "no input.schema.json in its folder") });
  const w = await ws();
  assert.deepEqual(w.search, writerSearch());
  assert.deepEqual(w.fields, searchToFields(writerSearch(), { required: WS.SENTENCE_REQUIRED_GROUPS }));
  assert.deepEqual({ ...w.check, ms: 0 }, { outcome: "failed", dropped: 0, added: 0, offered: 0, ignored: 0, ms: 0 });
  const r = await post("read-need", { text: TEXT });
  assert.deepEqual(
    [r.body.search, r.body.searchFields, r.body.check.outcome],
    [writerSearch(), searchToFields(writerSearch(), { required: AI.NEED_REQUIRED_GROUPS }), "failed"]
  );
  assert.equal(checkCalls().length, 2);
});

test("L1 sample: a check answered by the canned runner with sample true makes both answers sample true; a model's answer sample false", async () => {
  checkReply = () => ({ output: { verdicts: [], add: [] }, sample: true });
  assert.equal((await ws()).sample, true);
  const { body } = await post("read-need", { text: TEXT });
  assert.equal(body.sample, true);
  assert.deepEqual(
    [body.criteriaSample, body.writerSample, body.searchSample],
    [false, false, true],
    "a sample check must not discard the writer's filters"
  );
  checkReply = () => ({ output: { verdicts: [], add: [] } });
  assert.equal((await ws()).sample, false);
  assert.equal((await post("read-need", { text: TEXT })).body.sample, false);
});

test('L2 the check gets { text, specialty, terms }: the text the writer got, plan.mainFunction with "" for a missing language, the core\'s distinct terms with the lists that hold them (fr, nl, en), 40 at most; no core: not called', async () => {
  await ws();
  assert.equal(checkCalls().length, 1);
  assert.deepEqual(checkCalls()[0].body.input, {
    text: TEXT,
    specialty: { fr: "gestion des offres", nl: "", en: "bid management" },
    terms: [
      { term: "appel d'offres", langs: ["fr"] },
      { term: "Tender", langs: ["fr", "nl", "en"] },
      { term: "aanbesteding", langs: ["nl"] },
      { term: "bid", langs: ["en"] },
      { term: "bid manager", langs: ["en"] }
    ]
  });
  const many = Array.from({ length: 45 }, (_, i) => `term ${i + 1}`);
  writerOut = {
    ...WRITER,
    plan: { mainFunction: { nl: "aanbestedingen" } },
    keywords: [{ ...CORE, fr: [], nl: [], en: many }]
  };
  fake.seen.length = 0;
  await ws();
  assert.deepEqual(
    checkCalls()[0].body.input.terms,
    many.slice(0, 40).map(term => ({ term, langs: ["en"] }))
  );
  assert.deepEqual(checkCalls()[0].body.input.specialty, { fr: "", nl: "aanbestedingen", en: "" });
  for (const w of [
    { ...WRITER, keywords: [] },
    { ...WRITER, noSearch: true }
  ]) {
    writerOut = w;
    fake.seen.length = 0;
    const r = await post("write-search", { sentence: TEXT });
    assert.deepEqual([r.body.check.outcome, checkCalls().length], ["no-core", 0]);
  }
});

test("L2 no specialty (plan.mainFunction absent, null, or empty in the three languages): the check is not called, the core stays, outcome no-specialty", async () => {
  for (const plan of [
    { mainFunction: null },
    { mainFunction: { fr: "", nl: " ", en: "" } },
    "a plan that is a text",
    { reading: "no main function" }
  ]) {
    writerOut = { ...WRITER, plan };
    fake.seen.length = 0;
    const w = await ws();
    assert.deepEqual([w.check.outcome, checkCalls().length], ["no-specialty", 0], JSON.stringify(plan));
    assert.deepEqual(w.search, writerSearch(writerOut));
  }
});

test("L3 L4 the answer read strictly: a verdict of a term not sent is ignored and counted; no verdict, two that differ, or keep not a boolean: kept", async () => {
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [
        V("bid", false),
        V("BID MANAGER", true),
        V("aanbesteding", false),
        V("aanbesteding", true),
        V("Tender", "no"),
        V("procurement", false),
        "not an object",
        { keep: false }
      ],
      add: []
    })
  });
  const w = await ws();
  assert.deepEqual(w.check, { ...w.check, outcome: "ok", dropped: 1, added: 0, ignored: 3 });
  assert.deepEqual(w.search.keywords[0], { ...CORE, en: ["tender", "bid manager"] }, "only bid is dropped");
  /* delta: keep is true exactly when the reason is ok; a verdict that disagrees is applied as keep says and counted */
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [
        { term: "bid", keep: true, reason: "generic" },
        { term: "aanbesteding", keep: false, reason: "ok" }
      ],
      add: []
    })
  });
  const d = await ws();
  assert.deepEqual(d.check, { ...d.check, outcome: "ok", dropped: 1, ignored: 2 });
  assert.deepEqual(
    d.search.keywords[0],
    { ...CORE, nl: ["tender"] },
    "bid kept, aanbesteding dropped: keep is trusted"
  );
});

test("L4 an added term is taken only with a known lang, 3 words and 60 characters at most, not in the core, its quote in the text, no protected trait; 8 at most", async () => {
  const ok = (term, lang = "en", from = "answers appels d'offres") => ({ term, lang, from });
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [],
      add: [
        ok("appels d'offres", "fr"),
        ok("tender writing", "de"),
        ok("four words are too", "en"),
        ok("x".repeat(61)),
        ok("TENDER"),
        ok("submission", "en", "a quote not in the text"),
        ok("young engineer"),
        ok("bid writer", "en", "WHO   writes tenders"),
        ok("bid desk"),
        ok("offer manager"),
        ok("tender lead"),
        ok("proposal lead"),
        ok("bid support"),
        ok("bid office"),
        ok("one too many")
      ]
    })
  });
  const w = await ws();
  assert.equal(w.check.added, 8);
  assert.equal(w.check.ignored, 7, "six refused and one over 8");
  assert.deepEqual(w.search.keywords[0].fr, ["appel d'offres", "Tender", "appels d'offres"]);
  assert.deepEqual(w.search.keywords[0].en, [
    "tender",
    "bid",
    "bid manager",
    "bid writer",
    "bid desk",
    "offer manager",
    "tender lead",
    "proposal lead",
    "bid support",
    "bid office"
  ]);
});

test("L5 applied in the first group only: a dropped term leaves every list that holds it, an added one goes at the end of its list; nothing else changes", async () => {
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [V("tender", false, "generic")],
      add: [{ term: "aanbestedingen", lang: "nl", from: "writes tenders" }]
    })
  });
  const w = await ws(),
    before = writerSearch();
  assert.ok(before);
  assert.deepEqual(w.search.keywords[0], {
    ...CORE,
    fr: ["appel d'offres"],
    nl: ["aanbesteding", "aanbestedingen"],
    en: ["bid", "bid manager"]
  });
  assert.deepEqual(w.search.keywords[1], before.keywords[1]);
  for (const k of [
    "location",
    "languages",
    "pastCompanies",
    "currentCompanies",
    "schools",
    "fieldsOfStudy",
    "years",
    "notes"
  ])
    assert.deepEqual(w.search[k], before[k], k);
});

test("L6 dropped terms (not not_written, not protected) go to a last group Wider terms, offered: true, never required, FIRST in key.more; 12 offered at most", async () => {
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [
        V("tender", false, "generic"),
        V("bid", false, "other_specialty"),
        V("aanbesteding", false, "not_written"),
        V("appel d'offres", false, "protected")
      ],
      add: []
    })
  });
  const w = await ws();
  assert.deepEqual(w.search.keywords.at(-1), {
    concept: "Wider terms",
    fr: ["Tender"],
    nl: ["tender"],
    en: ["tender", "bid"],
    from: "",
    offered: true
  });
  assert.deepEqual(w.check, { ...w.check, outcome: "ok", dropped: 4, offered: 2 });
  assert.deepEqual(
    w.fields.key.groups,
    [["bid manager"], ["travaux publics", "public works"]],
    "write-search: the Wider terms group is never required"
  );
  assert.deepEqual(w.fields.key.more, [{ label: "Wider terms (left out of the core)", words: ["Tender", "bid"] }]);
  const r = await post("read-need", { text: TEXT });
  assert.deepEqual(r.body.searchFields.key.groups, [["bid manager"]]);
  assert.deepEqual(
    r.body.searchFields.key.more.map(g => g.label),
    ["Wider terms (left out of the core)", "Public works"]
  );
  for (const w2 of ["aanbesteding", "appel d'offres"])
    assert.ok(!JSON.stringify(r.body.searchFields).includes(w2), `${w2} is offered`);
  writerOut = {
    ...WRITER,
    keywords: [
      CORE,
      ...Array.from({ length: 12 }, (_, i) => ({
        concept: `Group ${i + 2}`,
        fr: [],
        nl: [],
        en: [`invented ${i + 2}`],
        from: "public works"
      }))
    ]
  };
  const many = await post("read-need", { text: TEXT });
  assert.equal(many.body.searchFields.key.more.length, 12);
  assert.equal(many.body.searchFields.key.more[0].label, "Wider terms (left out of the core)");
  assert.equal(many.body.searchFields.key.more[11].label, "Group 12", "the last writer group gives its place");
});

test("L7 fail open: a failed, malformed or dropping-all check keeps the writer's core whole, no Wider terms group; check.outcome says which", async () => {
  const cases = [
    ["failed", () => ({ status: 500, body: { error: { message: "invented failure" } } })],
    ["shape", () => ({ status: 200, body: envelope({ verdicts: "all" }) })],
    /* an answer that is not JSON never reaches the check's reading: the runner's answer holds no output object (_ai-map.mjs askStep) */
    ["failed", () => ({ status: 200, body: envelope("not json") })],
    [
      "dropped-all",
      () => ({
        status: 200,
        body: envelope({
          verdicts: ["appel d'offres", "Tender", "aanbesteding", "bid", "bid manager"].map(t => V(t, false)),
          add: [{ term: "bids", lang: "en", from: "writes tenders" }]
        })
      })
    ]
  ];
  for (const [outcome, reply] of cases) {
    checkReply = reply;
    const w = await ws();
    assert.equal(w.check.outcome, outcome);
    assert.deepEqual(w.search, writerSearch(), outcome + ": the writer's search is whole");
    assert.ok(!w.search.keywords.some(g => g.offered), outcome + ": no Wider terms group");
  }
});

test("L8 time: the check has its own limit; it never passes the caller's limit; under 1,500 ms left it is not called (late)", async () => {
  assert.deepEqual(CC.CORE_CHECK_TIMING, { timeoutMs: 8000, marginMs: 500, minLeftMs: 1500 });
  const keepWs = WS.WRITE_SEARCH_TIMING.timeoutMs,
    keepCc = { ...CC.CORE_CHECK_TIMING };
  try {
    /* its own limit: shortened to 300 ms, a check of 1,500 ms is late at about 300 ms */
    CC.CORE_CHECK_TIMING.timeoutMs = 300;
    checkReply = () => ({ status: 200, body: envelope({ verdicts: [V("bid", false)], add: [] }), delayMs: 1500 });
    let t0 = Date.now(),
      w = await ws();
    assert.deepEqual([w.check.outcome, w.search], ["late", writerSearch()]);
    assert.ok(Date.now() - t0 < 1200, `waited ${Date.now() - t0} ms`);
    /* the caller's limit: 3,000 ms, the writer 800 ms: the check gets at most 3,000 - 800 - 500 */
    Object.assign(CC.CORE_CHECK_TIMING, keepCc);
    WS.WRITE_SEARCH_TIMING.timeoutMs = 3000;
    writerDelay = 800;
    checkReply = () => ({ status: 200, body: envelope({ verdicts: [], add: [] }), delayMs: 2600 });
    fake.seen.length = 0;
    t0 = Date.now();
    w = await ws();
    const ms = Date.now() - t0;
    assert.deepEqual([w.check.outcome, checkCalls().length], ["late", 1]);
    assert.ok(ms < 3000, `the two calls took ${ms} ms, over the caller's 3,000`);
    /* under 1,500 ms left: not called */
    writerDelay = 1800;
    fake.seen.length = 0;
    w = await ws();
    assert.deepEqual([w.check.outcome, w.check.ms, checkCalls().length], ["late", 0, 0]);
  } finally {
    WS.WRITE_SEARCH_TIMING.timeoutMs = keepWs;
    Object.assign(CC.CORE_CHECK_TIMING, keepCc);
  }
});

test("L9 check is numbers only, passed through by both routes; the log line gains check=, dropped=, added=, ms= and holds no term and no text", async () => {
  checkReply = () => ({
    status: 200,
    body: envelope({
      verdicts: [V("bid", false), V("nope", true)],
      add: [{ term: "bid writer", lang: "en", from: "writes tenders" }]
    })
  });
  const w = await ws();
  assert.deepEqual(Object.keys(w.check), ["outcome", "dropped", "added", "offered", "ignored", "ms"]);
  assert.deepEqual({ ...w.check, ms: 0 }, { outcome: "ok", dropped: 1, added: 1, offered: 1, ignored: 1, ms: 0 });
  assert.ok(Number.isInteger(w.check.ms) && w.check.ms >= 0);
  assert.ok(
    logs.some(l => / check=ok dropped=1 added=1 ms=\d+$/.test(l)),
    logs.join(" | ")
  );
  const r = await post("read-need", { text: TEXT });
  assert.deepEqual({ ...r.body.check, ms: 0 }, { outcome: "ok", dropped: 1, added: 1, offered: 1, ignored: 1, ms: 0 });
  assert.ok(
    logs.some(l => /need-to-search: req=\S+ ok .* check=ok dropped=1 added=1 ms=\d+$/.test(l)),
    logs.join(" | ")
  );
  for (const word of ["bid writer", "Ghent", "tender", "Invented job", "gestion des offres"])
    assert.ok(
      !logs.some(l => l.toLowerCase().includes(word.toLowerCase())),
      `a log line holds "${word}": ${logs.join(" | ")}`
    );
});
