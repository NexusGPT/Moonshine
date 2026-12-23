// node --test ai-score-person.test.ts : POST /api/v3/ai/score-person against a FAKE step runner (no AI call).
// Every person is invented. AI_ROUTE_FILE=<path> tests another copy of ai.ts.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, loadRoutes, call, envelope, STEPS } from "./_ai-fake-runner.ts";
import { READS, STEP_TIMING } from "./ai.ts";
import { StepError } from "../../../ai/step.ts";

const NAME = "score-person";
const PERSON = {
  name: "Mira Testova",
  headline: "Data engineer",
  location: "Ghent, Belgium",
  years_total: 7,
  positions: [
    {
      title: "Data engineer",
      company: "Examplecorp",
      industry: "Banking",
      from: "2019",
      to: null,
      description: "Spark pipelines"
    }
  ],
  skills: ["Spark"],
  languages: [{ name: "French", level: "C1" }]
};
const CRITERIA = [
  { name: "5 years of data engineering", type: "hard", weight: 0, assess: "" },
  { name: "Speaks French", type: "soft", weight: 2, assess: "" }
];
const BODY = { person: PERSON, criteria: CRITERIA };
const FACTORS = [
  "experience",
  "studies",
  "languages",
  "location",
  "certifications",
  "sector",
  "seniority",
  "availability"
];
const marksFor = input =>
  input.criteria.map((c, i) =>
    i === 0
      ? { criterionId: c.id, status: "met", profileLine: input.profileLines[0] }
      : { criterionId: c.id, status: "likely", profileLine: input.profileLines.at(-1) }
  );
const outputFor = input => ({
  marks: marksFor(input),
  traits: [],
  factorMarks: FACTORS.map(f => ({ factor: f, mark: null, basisLine: null })),
  reasonLine: "Invented reason line."
});

let fake, routes;
before(async () => {
  fake = await startFake();
  routes = await loadRoutes();
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  READS.clear();
  fake.reply = req => ({ status: 200, body: envelope(outputFor(req.body.input)) });
});

test("200 with every field of the contract, through its step", async () => {
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok("scores" in r.body && "total" in r.body);
  assert.equal(r.body.scores.length, 2);
  for (const s of r.body.scores)
    for (const k of ["name", "score", "sure", "why", "evidence"]) assert.ok(k in s, `score field ${k}`);
  assert.deepEqual(
    r.body.scores.map(s => s.name),
    CRITERIA.map(c => c.name)
  );
  assert.deepEqual(
    r.body.scores.map(s => s.sure),
    ["high", "medium"]
  );
  assert.equal(typeof r.body.total, "number");
  assert.ok(r.body.total >= 0 && r.body.total <= 100);
  assert.equal(fake.seen.length, 1);
  assert.equal(fake.seen[0].step, STEPS[NAME]);
  assert.ok(!JSON.stringify(fake.seen[0].body).includes("Mira"), "the person's name is sent to the task");
  assert.equal(r.body.sample, false);
});

test("empty evidence when the profile says nothing", async () => {
  fake.reply = req => ({
    status: 200,
    body: envelope({
      ...outputFor(req.body.input),
      marks: req.body.input.criteria.map(c => ({ criterionId: c.id, status: "not stated", profileLine: null }))
    })
  });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200);
  for (const s of r.body.scores) {
    assert.deepEqual(s.evidence, []);
    assert.equal(s.sure, "low");
  }
});

test("the same question is one AI call: asked twice at once, and again after the answer (a reloaded page)", async () => {
  const keep = fake.reply;
  fake.reply = async req => ({ ...(await keep(req)), delayMs: 30 });
  const [one, two] = await Promise.all([call(routes, NAME, BODY), call(routes, NAME, BODY)]);
  const three = await call(routes, NAME, BODY);
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.deepEqual(two.body, one.body);
  assert.deepEqual(three.body, one.body);
  assert.equal(fake.seen.length, 1);
  await call(routes, NAME, { ...BODY, person: { ...PERSON, headline: "Data analyst" } });
  assert.equal(fake.seen.length, 2, "another person is another question");
});

test("a failed, incomplete or sample answer is not kept: the next ask goes to the AI", async () => {
  const good = fake.reply;
  const bad = [
    () => ({ status: 500, body: "" }),
    req => ({ output: { ...outputFor(req.input), marks: [] } }),
    async req => ({ ...(await good(req)), sample: true })
  ];
  for (const reply of bad) {
    fake.reply = reply;
    await call(routes, NAME, BODY);
    await new Promise(r => setTimeout(r, 5));
  }
  fake.reply = good;
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.sample, false);
  assert.equal(fake.seen.length, 4);
});

test("503 when the task leaves a criterion unmarked", async () => {
  fake.reply = req => ({
    status: 200,
    body: envelope({ ...outputFor(req.body.input), marks: marksFor(req.body.input).slice(0, 1) })
  });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
});

test("sample true when the step answered a canned sample", async () => {
  const keep = fake.reply;
  fake.reply = async req => ({ ...(await keep(req)), sample: true });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.sample, true);
});

test("503 in words when the step's folder is not ready", async () => {
  fake.reply = () => ({ throws: new StepError(STEPS[NAME], "no cases folder") });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, "unavailable");
  assert.equal(r.body.error.message, `the AI step ${STEPS[NAME]} is not ready on this server: no cases folder`);
});

test("503 when the step fails; the request it echoes reaches no answer and no log line", async () => {
  fake.reply = req => ({
    throws: Object.assign(new Error(`upstream broke on ${JSON.stringify(req.input)}`), { code: "unavailable" })
  });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.ok(r.logs.length > 0, "the failure is logged");
  assert.ok(!JSON.stringify(r.body).includes("Examplecorp"), "the request is in the answer");
  assert.ok(!r.logs.some(l => l.includes("Examplecorp")), "the request body is in a log line");
});

test("401 with no caller, and no call to the task", async () => {
  const r = await call(routes, NAME, BODY, { signedIn: false });
  assert.equal(r.status, 401);
  assert.equal(fake.seen.length, 0);
});

test("400 when person or criteria is missing or over 60,000 characters as JSON", async () => {
  assert.equal((await call(routes, NAME, { criteria: CRITERIA })).status, 400);
  assert.equal((await call(routes, NAME, { person: PERSON })).status, 400);
  assert.equal((await call(routes, NAME, { person: { headline: "x".repeat(60000) }, criteria: CRITERIA })).status, 400);
  assert.equal(
    (await call(routes, NAME, { person: PERSON, criteria: [{ name: "x".repeat(60000), type: "soft" }] })).status,
    400
  );
  assert.equal(fake.seen.length, 0);
});

test("the step's limit is 45 seconds (writer-wait W6); a late step is 503 in words", async () => {
  assert.equal(STEP_TIMING.timeoutMs, 45000);
  const keep = STEP_TIMING.timeoutMs,
    reply = fake.reply;
  STEP_TIMING.timeoutMs = 300;
  try {
    fake.reply = async req => ({ ...(await reply(req)), delayMs: 1500 });
    const t0 = Date.now();
    const r = await call(routes, NAME, BODY);
    const ms = Date.now() - t0;
    assert.equal(r.status, 503);
    assert.match(r.body.error.message, /gave no answer within 0.3 seconds/);
    assert.ok(ms < 1400, `answered after ${ms} ms`);
  } finally {
    STEP_TIMING.timeoutMs = keep;
  }
});
