// node --test ai-write-message.test.mjs : POST /api/v3/ai/write-message against a FAKE step runner (no AI call).
// Every person and client is invented. AI_ROUTE_FILE=<path> tests another copy of ai.mjs.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, loadRoutes, call, envelope, STEPS } from "./_ai-fake-runner.mjs";
import { STEP_TIMING } from "./ai.mjs";
import { StepError } from "../../../ai/step.mjs";

const NAME = "write-message";
const BODY = { person: { first: "Mira", headline: "Data engineer", positions: [{ title: "Data engineer", company: "Examplecorp" }] },
  need: { title: "Data platform engineer", client: "Invented Client SA" }, step: { channel: "linkedin", intent: "reply" }, tone: "warm" };
const OUTPUT = { language: "en", subject: "A data mission", text: "Hello Mira, thank you for your message. Invented text." };

let fake, routes;
before(async () => { fake = await startFake(); routes = await loadRoutes(); });
after(async () => { await fake.close(); });
beforeEach(() => { useFake(fake); fake.seen.length = 0; fake.reply = () => ({ status: 200, body: envelope(OUTPUT) }); });

test("200 with every field of the contract, through its step", async () => {
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok("subject" in r.body && "text" in r.body);
  assert.equal(r.body.subject, "A data mission");
  assert.equal(r.body.text, OUTPUT.text);
  assert.equal(fake.seen.length, 1);
  assert.equal(fake.seen[0].step, STEPS[NAME]);
  const input = fake.seen[0].body.input;
  assert.equal(input.channel, "LinkedIn");
  assert.equal(input.person.firstName, "Mira");
  assert.ok(!JSON.stringify(input).includes("Invented Client"), "the client's name is sent to the task");
  assert.equal(r.body.sample, false);
});

test("subject null when the task gives none", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ language: "en", subject: null, text: "Hello Mira." }) });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200);
  assert.equal(r.body.subject, null);
  assert.equal(r.body.text, "Hello Mira.");
});

test("sample true when the step answered a canned sample", async () => {
  const keep = fake.reply;
  fake.reply = async (req) => ({ ...(await keep(req)), sample: true });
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
  fake.reply = (req) => ({ throws: Object.assign(new Error(`upstream broke on ${JSON.stringify(req.input)}`), { code: "unavailable" }) });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.ok(r.logs.length > 0, "the failure is logged");
  assert.ok(!JSON.stringify(r.body).includes("Examplecorp"), "the request is in the answer");
  assert.ok(!r.logs.some((l) => l.includes("Examplecorp")), "the request body is in a log line");
});

test("401 with no caller, and no call to the task", async () => {
  const r = await call(routes, NAME, BODY, { signedIn: false });
  assert.equal(r.status, 401);
  assert.equal(fake.seen.length, 0);
});

test("400 when person is missing or over 60,000 characters as JSON", async () => {
  assert.equal((await call(routes, NAME, { need: BODY.need })).status, 400);
  assert.equal((await call(routes, NAME, { ...BODY, person: { headline: "x".repeat(60000) } })).status, 400);
  assert.equal(fake.seen.length, 0);
});

/* The saved copy below is the task
   input the route sent on 4 Dec 17:14, BEFORE the switch, for BODY (no language); the date is written <today>. */
const INPUT_BEFORE = "{\"language\":\"en\",\"step\":1,\"channel\":\"LinkedIn\",\"template\":{\"case\":\"specific mission\",\"text\":\"Hello {firstName},\\n\\nThank you for your message. I would be glad to tell you more about the {role} mission for a client in {sector}. Would you have 15 minutes for a call this week?\\n\\n{signature}\"},\"person\":{\"firstName\":\"Mira\",\"lastName\":\"\",\"headline\":\"Data engineer\",\"currentRole\":\"Data engineer\",\"currentCompany\":\"Examplecorp\"},\"role\":\"Data platform engineer\",\"sector\":null,\"criteria\":[],\"signature\":\"\",\"today\":\"<today>\"}";
const inputSeen = () => JSON.stringify(fake.seen[0].body.input).split(new Date().toISOString().slice(0, 10)).join("<today>");

test("language absent: the task input is byte-equal to the saved copy of today's input", async () => {
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(inputSeen(), INPUT_BEFORE);
});

test('language "nl", "fr" and "en" reach the task input', async () => {
  for (const language of ["nl", "fr", "en"]) {
    fake.seen.length = 0;
    const r = await call(routes, NAME, { ...BODY, language });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(fake.seen[0].body.input.language, language);
  }
});

test('language "de" (or any other value) is a 400 naming the field, and no call', async () => {
  for (const language of ["de", "NL", "", 3, ["nl"]]) {
    const r = await call(routes, NAME, { ...BODY, language });
    assert.equal(r.status, 400, `${JSON.stringify(language)}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.field, "language");
  }
  assert.equal(fake.seen.length, 0);
});

test("the step's limit is 45 seconds (writer-wait W6); a late step is 503 in words", async () => {
  assert.equal(STEP_TIMING.timeoutMs, 45000);
  const keep = STEP_TIMING.timeoutMs, reply = fake.reply;
  STEP_TIMING.timeoutMs = 300;
  try {
    fake.reply = async (req) => ({ ...(await reply(req)), delayMs: 1500 });
    const t0 = Date.now();
    const r = await call(routes, NAME, BODY);
    const ms = Date.now() - t0;
    assert.equal(r.status, 503);
    assert.match(r.body.error.message, /gave no answer within 0.3 seconds/);
    assert.ok(ms < 1400, `answered after ${ms} ms`);
  } finally { STEP_TIMING.timeoutMs = keep; }
});
