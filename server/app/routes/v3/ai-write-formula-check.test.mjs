// node --test ai-write-formula-check.test.mjs : the formula self-check of POST /api/v3/ai/write-formula
// the FAKE step runner of _ai-fake-runner.mjs (steps write-rule and check-rule): no AI call. FORMULA_ROUTE_FILE=<absolute path> tests another copy of the route (red first).
// Every text and profile is invented; no person's name.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, call, envelope } from "./_ai-fake-runner.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = "write-formula";
const ON_VAR = "APP_FORMULA_SELF_CHECK";
const WRITER = "write-rule",
  CASES = "check-rule";
const TEXT = "Works as a forklift driver in a warehouse, the forklift licence is required. Not forklift sales.";
const SOURCE = "Works as a forklift driver in a warehouse";
const rule = words => ({
  type: "must",
  parts: [{ kind: "calc", measure: "flag", secs: ["exp"], groups: [{ words }], min: 1 }]
});
const answerOf = words => ({
  proposals: [{ name: "Forklift driver", source: SOURCE, formula: rule(words) }],
  left_out: []
});
const NARROW = ["forklift driver"],
  BETTER = ["forklift driver", "heftruck*"],
  WIDE = ["forklift*"],
  LEAKY = ["forklift*", "heftruck*"];
const P = (title, description = "") => ({
  headline: title,
  positions: [{ title, description, from: 2015, to: null }],
  years_total: 8,
  skills: [],
  languages: [],
  education: []
});
const CASE_OUT = {
  must_match: [
    { label: "Forklift driver in a warehouse", profile: P("Forklift driver", "Reach trucks in a cold store") },
    { label: "Heftruck driver, Dutch wording", profile: P("Heftruckchauffeur", "Magazijn") }
  ],
  must_not_match: [
    { label: "Bookkeeper", profile: P("Bookkeeper", "Ledgers and VAT") },
    {
      label: "Forklift sales representative",
      profile: P("Forklift sales representative", "Sells forklifts to warehouses")
    }
  ]
};

let fake, routes;
/* replies per task id: { writer: [first, second], cases }, each { status, body, delayMs } */
let plan;
before(async () => {
  fake = await startFake();
  ({ routes } = await import(
    pathToFileURL(process.env.FORMULA_ROUTE_FILE || path.join(HERE, "ai-write-formula.mjs")).href
  ));
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  process.env[ON_VAR] = "1";
  fake.seen.length = 0;
  plan = {
    writer: [{ body: envelope(answerOf(NARROW)) }, { body: envelope(answerOf(BETTER)) }],
    cases: { body: envelope(CASE_OUT) }
  };
  let w = 0;
  fake.reply = req =>
    req.step === CASES
      ? { status: 200, ...plan.cases }
      : { status: 200, ...plan.writer[Math.min(w++, plan.writer.length - 1)] };
});
const calls = () => ({
  writer: fake.seen.filter(s => s.step === WRITER).length,
  cases: fake.seen.filter(s => s.step === CASES).length,
  all: fake.seen.length
});
const words = p => p.formula.parts[0].groups[0].words;

test("(a) self-check off: the answer has no check field and one task call is made", async () => {
  for (const env of [{ [ON_VAR]: "" }, { [ON_VAR]: "0" }]) {
    fake.seen.length = 0;
    Object.assign(process.env, { [ON_VAR]: "1" }, env);
    const r = await call(routes, NAME, { text: TEXT, kind: "must" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.proposals.length, 1);
    assert.ok(
      r.body.proposals.every(p => !("check" in p)),
      `check field with ${JSON.stringify(env)}`
    );
    assert.deepEqual(calls(), { writer: 1, cases: 0, all: 1 }, JSON.stringify(env));
  }
});

test("(b) a miss is found and ONE rewrite is asked, with only the cases that went wrong and their fault", async () => {
  plan.writer[1] = { body: envelope(answerOf(NARROW)) };
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.proposals[0].check, {
    ran: true,
    cases: 4,
    missed: ["Heftruck driver, Dutch wording"],
    leaked: [],
    rewritten: false
  });
  assert.deepEqual(calls(), { writer: 2, cases: 1, all: 3 });
  const cin = fake.seen.find(s => s.step === CASES).body.input;
  assert.deepEqual(Object.keys(cin).sort(), ["kind", "name", "text", "today"]);
  assert.equal(cin.text, TEXT);
  assert.equal(cin.kind, "must");
  const second = fake.seen.filter(s => s.step === WRITER)[1].body.input;
  assert.deepEqual(Object.keys(second).sort(), ["kind", "must_match", "must_not_match", "text", "today"]);
  assert.deepEqual(second.must_match, [
    { label: "Heftruck driver, Dutch wording", profile: CASE_OUT.must_match[1].profile, fault: "missed" }
  ]);
  assert.deepEqual(second.must_not_match, []);
});

test("(c) a better second rule replaces the first", async () => {
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(words(r.body.proposals[0]), BETTER);
  assert.deepEqual(r.body.proposals[0].check, { ran: true, cases: 4, missed: [], leaked: [], rewritten: true });
  assert.ok(
    r.body.proposals[0].formula.parts.every(pt => pt.match === "r2"),
    "the kept second rule carries the stamp"
  );
  assert.deepEqual(calls(), { writer: 2, cases: 1, all: 3 });
});

test("(c2) sample: false when no step answered a sample; true when only the cases step did", async () => {
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(r.body.sample, false);
  fake.seen.length = 0;
  let w = 0;
  fake.reply = req =>
    req.step === CASES ? { output: CASE_OUT, sample: true } : { status: 200, ...plan.writer[Math.min(w++, 1)] };
  const s = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.sample, true);
});

test("(d) a worse or equal second rule does not replace the first", async () => {
  for (const second of [WIDE, NARROW]) {
    fake.seen.length = 0;
    let w = 0;
    plan.writer = [{ body: envelope(answerOf(NARROW)) }, { body: envelope(answerOf(second)) }];
    fake.reply = req =>
      req.step === CASES ? { status: 200, ...plan.cases } : { status: 200, ...plan.writer[Math.min(w++, 1)] };
    const r = await call(routes, NAME, { text: TEXT, kind: "must" });
    assert.deepEqual(words(r.body.proposals[0]), NARROW, `second ${second}`);
    assert.deepEqual(r.body.proposals[0].check, {
      ran: true,
      cases: 4,
      missed: ["Heftruck driver, Dutch wording"],
      leaked: [],
      rewritten: false
    });
    assert.deepEqual(calls(), { writer: 2, cases: 1, all: 3 });
  }
});

test("(e) a leak is found: a must_not_match that passes is named, and the rewrite gets it as leaked", async () => {
  plan.writer = [{ body: envelope(answerOf(LEAKY)) }, { body: envelope(answerOf(LEAKY)) }];
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.deepEqual(r.body.proposals[0].check, {
    ran: true,
    cases: 4,
    missed: [],
    leaked: ["Forklift sales representative"],
    rewritten: false
  });
  const second = fake.seen.filter(s => s.step === WRITER)[1].body.input;
  assert.deepEqual(second.must_not_match, [
    { label: "Forklift sales representative", profile: CASE_OUT.must_not_match[1].profile, fault: "leaked" }
  ]);
  assert.deepEqual(second.must_match, []);
});

test("(f) cases task silent, failing or of the wrong shape: the first answer with check.ran false, within the limit", {
  timeout: 60000
}, async () => {
  for (const [what, reply, reason] of [
    ["silent", { body: envelope(CASE_OUT), delayMs: 23000 }, /no answer within 20 seconds/],
    ["failing", { status: 500, body: { error: { message: "invented failure" } } }, /could not be reached/],
    ["wrong shape", { body: envelope({ cases: [] }) }, /not \{ must_match, must_not_match \}/]
  ]) {
    fake.seen.length = 0;
    plan.cases = reply;
    let w = 0;
    fake.reply = req =>
      req.step === CASES ? { status: 200, ...plan.cases } : { status: 200, ...plan.writer[Math.min(w++, 1)] };
    const t0 = Date.now();
    const r = await call(routes, NAME, { text: TEXT, kind: "must" });
    const ms = Date.now() - t0;
    assert.equal(r.status, 200, `${what}: ${JSON.stringify(r.body)}`);
    assert.deepEqual(words(r.body.proposals[0]), NARROW, what);
    const c = r.body.proposals[0].check;
    assert.equal(c.ran, false, what);
    assert.equal(c.rewritten, false);
    assert.match(c.reason, reason, what);
    assert.deepEqual(calls(), { writer: 1, cases: 1, all: 2 }, what);
    if (what === "silent") assert.ok(ms >= 19500 && ms < 22500, `silent cases task: answered after ${ms} ms`);
  }
});

test("(g) at most 3 task calls per request in every case; a failing second writer call keeps the first rule", async () => {
  plan.writer = [
    { body: envelope(answerOf(NARROW)) },
    { status: 500, body: { error: { message: "invented failure" } } }
  ];
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(words(r.body.proposals[0]), NARROW);
  assert.deepEqual(r.body.proposals[0].check, {
    ran: true,
    cases: 4,
    missed: ["Heftruck driver, Dutch wording"],
    leaked: [],
    rewritten: false
  });
  assert.deepEqual(calls(), { writer: 2, cases: 1, all: 3 });
  /* a second answer that is not { proposals, left_out } keeps the first rule too */
  fake.seen.length = 0;
  let w = 0;
  plan.writer = [{ body: envelope(answerOf(NARROW)) }, { body: envelope({ rules: [] }) }];
  fake.reply = req =>
    req.step === CASES ? { status: 200, ...plan.cases } : { status: 200, ...plan.writer[Math.min(w++, 1)] };
  const r2 = await call(routes, NAME, { text: TEXT, kind: "must" });
  assert.equal(r2.status, 200);
  assert.deepEqual(words(r2.body.proposals[0]), NARROW);
  assert.equal(r2.body.proposals[0].check.rewritten, false);
  assert.ok(calls().all <= 3, JSON.stringify(calls()));
});

test("worst case: every call answers just under its limit; the route answers under 75 seconds", {
  timeout: 100000,
  skip: process.env.SKIP_WORST === "1"
}, async () => {
  plan.writer = [
    { body: envelope(answerOf(NARROW)), delayMs: 24000 },
    { body: envelope(answerOf(BETTER)), delayMs: 24000 }
  ];
  plan.cases = { body: envelope(CASE_OUT), delayMs: 19000 };
  const t0 = Date.now();
  const r = await call(routes, NAME, { text: TEXT, kind: "must" });
  const ms = Date.now() - t0;
  console.log(`WORST CASE: ${ms} ms for writer 24 s + cases 19 s + writer 24 s`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.proposals[0].check.rewritten, true);
  assert.deepEqual(calls(), { writer: 2, cases: 1, all: 3 });
  assert.ok(ms < 75000, `${ms} ms`);
});
