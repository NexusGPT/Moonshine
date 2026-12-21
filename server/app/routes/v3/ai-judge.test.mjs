// node --test ai-judge.test.mjs : POST /api/v3/ai/judge against the FAKE step runner of _ai-fake-runner.mjs (no AI call).
// JUDGE_ROUTE_FILE=<absolute path> tests another copy (red first). Every profile line is invented.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, call, envelope, echoes } from "./_ai-fake-runner.mjs";
import { StepError } from "../../../ai/step.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = "judge";
const STEP = "judge-criterion";
let JUDGE_TIMING;
const LEVELS = [
  { s: 1, t: "No sign of it" },
  { s: 5, t: "Took part in negotiations" },
  { s: 10, t: "Led negotiations alone, repeatedly" }
];
const MATCHED = [
  "Procurement lead, Example Rail, 2019 to present: led the negotiation of a supplier framework contract",
  "Buyer, Example Build, 2016 to 2019: ran tenders"
];
const NICE = {
  kind: "nice",
  question: "Has this person led a negotiation on their own?",
  levels: LEVELS,
  lines: MATCHED,
  /* a careless screen may send more: none of it may reach the task */
  profile: { lines: ["Intern, Example Shop, 2014: stock", "Cashier, Example Shop, 2013"] }
};
const MUST = {
  kind: "must",
  question: "Does this person speak French?",
  lines: ["Languages: French (C1), English (C1)"]
};

let fake, routes;
before(async () => {
  fake = await startFake();
  ({ routes, JUDGE_TIMING } = await import(
    pathToFileURL(process.env.JUDGE_ROUTE_FILE || path.join(HERE, "ai-judge.mjs")).href
  ));
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  fake.reply = () => ({ status: 200, body: envelope({ level: 8, answer: true }) });
});

test("a level question: 200 with the level and the reading decide.js reads", async () => {
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, {
    available: true,
    stated: true,
    kind: "nice",
    answer: null,
    level: 8,
    reading: 8,
    reason: null,
    sample: false
  });
  assert.equal(fake.seen[0].step, STEP);
});

test("a canned sample answer carries sample true", async () => {
  fake.reply = () => ({ output: { level: 8, answer: true }, sample: true });
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.sample, true);
});

test("a two-field answer for a must-have: 200 with answer, level null, reading 10 or 0", async () => {
  let r = await call(routes, NAME, MUST);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.answer, true);
  assert.equal(r.body.level, null);
  assert.equal(r.body.reading, 10);
  fake.reply = () => ({ status: 200, body: envelope({ level: 1, answer: false }) });
  r = await call(routes, NAME, MUST);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.answer, false);
  assert.equal(r.body.level, null);
  assert.equal(r.body.reading, 0);
});

test("a two-field answer for a nice-to-have: 200 with level, answer null", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ level: 1, answer: false }) });
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, {
    available: true,
    stated: true,
    kind: "nice",
    answer: null,
    level: 1,
    reading: 1,
    reason: null,
    sample: false
  });
});

test("a one-field answer is refused, for either kind", async () => {
  for (const [body, out] of [
    [MUST, { answer: true }],
    [NICE, { level: 7 }],
    [MUST, { level: 7 }],
    [NICE, { answer: true }]
  ]) {
    fake.reply = () => ({ status: 200, body: envelope(out) });
    const r = await call(routes, NAME, body);
    assert.equal(r.status, 503, `${body.kind} ${JSON.stringify(out)}: ${JSON.stringify(r.body)}`);
    assert.match(r.body.error.message, /exactly two fields/);
  }
});

test("a third field is refused", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ level: 7, answer: true, why: "text" }) });
  assert.equal((await call(routes, NAME, NICE)).status, 503);
});

test("a level text with s 0 is refused, the field named", async () => {
  const r = await call(routes, NAME, { ...NICE, levels: [{ s: 0, t: "No sign" }, LEVELS[2]] });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal(r.body.error.field, "levels");
  assert.match(r.body.error.message, /s, a whole number from 1 to 10/);
  assert.equal(fake.seen.length, 0);
});

test("only the given lines are sent, numbered, with the question and the level texts, and nothing else", async () => {
  await call(routes, NAME, NICE);
  assert.equal(fake.seen.length, 1);
  const input = fake.seen[0].body.input;
  assert.deepEqual(Object.keys(input).sort(), ["kind", "levels", "lines", "question"]);
  assert.deepEqual(
    input.lines,
    MATCHED.map((x, i) => `${i + 1}. ${x}`)
  );
  assert.ok(
    !JSON.stringify(fake.seen[0].body).includes("Example Shop"),
    "a line the screen did not choose reached the task"
  );
});

test("a level 11 is refused, never sent to the screen", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ level: 11, answer: true }) });
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.match(r.body.error.message, /level must be a whole number from 1 to 10/);
});

test("a level 0 and a level 6.5 are refused", async () => {
  for (const level of [0, 6.5]) {
    fake.reply = () => ({ status: 200, body: envelope({ level, answer: true }) });
    assert.equal((await call(routes, NAME, NICE)).status, 503, `level ${level}`);
  }
});

test("a boolean in the level field is refused, for either kind", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ level: true, answer: true }) });
  assert.equal((await call(routes, NAME, NICE)).status, 503);
  assert.equal((await call(routes, NAME, MUST)).status, 503);
});

test("a non-boolean answer is refused, for either kind", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ level: 7, answer: "yes" }) });
  const r = await call(routes, NAME, MUST);
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.match(r.body.error.message, /answer must be true or false/);
  assert.equal((await call(routes, NAME, NICE)).status, 503);
});

test("the step not ready (its folder): 200 with available false naming the fault, no reading", async () => {
  fake.reply = () => ({ throws: new StepError(STEP, "no input.schema.json in its folder") });
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, false);
  assert.match(r.body.reason, /judge-criterion is not ready on this server: no input\.schema\.json/);
  assert.equal(r.body.reading, null);
  assert.equal(r.body.sample, false);
});

test("no line left: not stated, and no call", async () => {
  for (const lines of [[], ["  ", ""]]) {
    const r = await call(routes, NAME, { ...NICE, lines });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.stated, false);
    assert.equal(r.body.reading, null);
    assert.match(r.body.reason, /not stated/);
  }
  assert.equal(fake.seen.length, 0);
});

test("503 when the step fails; the request text it echoes reaches no answer and no log line", async () => {
  fake.reply = () => ({ throws: Object.assign(new Error(`broke on ${MATCHED[0]}`), { code: "unavailable" }) });
  const r = await call(routes, NAME, NICE);
  assert.equal(r.status, 503);
  assert.match(r.body.error.message, /the AI step judge-criterion could not be reached/);
  assert.ok(r.logs.length > 0);
  assert.ok(!echoes(r, "Example Rail"), "the request text is in the answer or a log line");
});

test("401 with no caller; 400 on a wrong body; no call", async () => {
  assert.equal((await call(routes, NAME, NICE, { signedIn: false })).status, 401);
  assert.equal((await call(routes, NAME, { ...NICE, kind: "maybe" })).status, 400);
  assert.equal((await call(routes, NAME, { ...NICE, question: "" })).status, 400);
  assert.equal((await call(routes, NAME, { ...NICE, levels: [LEVELS[0]] })).status, 400);
  assert.equal((await call(routes, NAME, { ...NICE, levels: [{ s: 12, t: "x" }, LEVELS[0]] })).status, 400);
  assert.equal((await call(routes, NAME, { ...NICE, lines: "one line" })).status, 400);
  assert.equal((await call(routes, NAME, { ...NICE, lines: Array(301).fill("x") })).status, 400);
  assert.equal(fake.seen.length, 0);
});

test("503 when the step gives no answer within its time (25 seconds, shortened here)", async () => {
  assert.equal(JUDGE_TIMING.timeoutMs, 25000);
  JUDGE_TIMING.timeoutMs = 300;
  try {
    fake.reply = () => ({ output: { level: 5, answer: true }, delayMs: 2000 });
    const t0 = Date.now();
    const r = await call(routes, NAME, NICE);
    const ms = Date.now() - t0;
    assert.equal(r.status, 503);
    assert.match(r.body.error.message, /0\.3 seconds/);
    assert.ok(ms >= 250 && ms < 1500, `answered after ${ms} ms`);
  } finally {
    JUDGE_TIMING.timeoutMs = 25000;
  }
});
