/* POST /api/v3/ai/inbox (ai-inbox.ts): the two readings of the Inbox, through the step runner.
   The canned runner (connectors/ai-steps/canned) answers from invented cases written here; no step folder, no model.
   Every reply, line, need and answer here is invented test data. */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { cannedAnswer } from "../../../../connectors/ai-steps/canned/index.ts";
import { startFake, loadRoutes, call, callsOf, envelope } from "./_ai-fake-runner.ts";

const fake = await startFake();
after(() => fake.close());
const routes = await loadRoutes(new URL("./ai-inbox.ts", import.meta.url).pathname);

const NEEDS = [
  {
    id: "n1",
    title: "Invented planner",
    criteria: [
      { id: "c1", kind: "must", question: "At least 3 years of planning", levels: [] },
      {
        id: "c2",
        kind: "nice",
        question: "Rail sector",
        levels: [
          { s: 1, t: "no rail" },
          { s: 7, t: "some rail" },
          { s: 10, t: "rail now" }
        ]
      }
    ]
  }
];
const REPLY = {
  kind: "reply",
  reply: "Yes, invented reply: tell me more.",
  thread: [{ from: "us", text: "Invented first message.", at: "2026-12-01" }],
  needs: [{ id: "n1", title: "Invented planner" }],
  channel: "email"
};
const READING = {
  kind: "interested",
  need_id: "n1",
  next_step: { action: "send_details", text: "Send the role details the person asked for", date: null },
  language: "en"
};
const FIT = {
  need_id: "n1",
  marks: [
    { criterion_id: "c1", answer: true, level: 10, line: 1 },
    { criterion_id: "c2", answer: true, level: 7, line: 2 }
  ],
  reason: "5 years planning; some rail."
};
const APPLICATION = {
  kind: "application",
  lines: ["planner at an invented firm, 2021-01 to present", "rail: one invented project"],
  needs: NEEDS
};

/** The canned runner over one invented case per step: a case's own input answers sample false, any other sample true. */
const canned = cases => seen => cannedAnswer({ input: seen.input, cases: cases[seen.step] ?? [] });

test("a reply: the read-reply step reads it; the answer is the reading and sample true with the canned runner", async () => {
  fake.seen.length = 0;
  fake.reply = canned({
    "read-reply": [{ name: "one", input: { reply: "another invented reply" }, expected: READING }]
  });
  const r = await call(routes, "inbox", REPLY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, {
    kind: "reply",
    reading: {
      kind: "interested",
      needId: "n1",
      nextStep: { action: "send_details", text: "Send the role details the person asked for", date: null },
      language: "en"
    },
    sample: true
  });
  const [one] = callsOf(fake, "read-reply");
  assert.deepEqual(Object.keys(one.input).sort(), ["channel", "files", "needs", "reply", "thread", "today"]);
  assert.equal(one.input.reply, REPLY.reply);
  assert.match(String(one.input.today), /^\d{4}-\d{2}-\d{2}$/);
});

test("a reply equal to a case's input answers sample false", async () => {
  fake.seen.length = 0;
  let input;
  fake.reply = seen => {
    input = seen.input;
    return cannedAnswer({ input, cases: [{ name: "same", input, expected: READING }] });
  };
  const r = await call(routes, "inbox", REPLY);
  assert.equal(r.status, 200);
  assert.equal(r.body.sample, false);
});

test("the canned runner's sample message greets the person asked about, not the one of its case", () => {
  const about = (firstName: string) => ({ person: { firstName } }),
    cases = [{ name: "one", input: about("Corwin"), expected: { subject: null, text: "Hello Corwin, (invented)" } }];
  assert.deepEqual(cannedAnswer({ input: about("Neliah"), cases }), {
    output: { subject: null, text: "Hello Neliah, (invented)" },
    sample: true
  });
});

test("an application: fit-application marks the criteria; the route names the need and scores it", async () => {
  fake.seen.length = 0;
  fake.reply = canned({ "fit-application": [{ name: "one", input: { lines: [] }, expected: FIT }] });
  const r = await call(routes, "inbox", APPLICATION);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.kind, "application");
  assert.deepEqual(r.body.need, { id: "n1", title: "Invented planner" });
  assert.deepEqual(r.body.marks, [
    {
      criterionId: "c1",
      question: "At least 3 years of planning",
      kind: "must",
      answer: true,
      level: 10,
      line: 1,
      reading: 10
    },
    { criterionId: "c2", question: "Rail sector", kind: "nice", answer: true, level: 7, line: 2, reading: 7 }
  ]);
  assert.equal(r.body.score, 8.5);
  assert.equal(r.body.reason, FIT.reason);
  assert.equal(r.body.sample, true);
  const [one] = callsOf(fake, "fit-application");
  assert.deepEqual(one.input.lines, [
    "1. planner at an invented firm, 2021-01 to present",
    "2. rail: one invented project"
  ]);
  assert.deepEqual(Object.keys(one.input).sort(), ["lines", "needs", "today"]);
});

test("a sample naming needs and criteria not asked is mapped onto the request's first need and answers 200 with sample true", async () => {
  const OTHER = {
    need_id: "n9",
    marks: [{ criterion_id: "c8", answer: true, level: 10, line: 7 }],
    reason: "Invented sample reason."
  };
  fake.reply = canned({
    "fit-application": [{ name: "one", input: { lines: [] }, expected: OTHER }],
    "read-reply": [{ name: "one", input: { reply: "x" }, expected: { ...READING, need_id: "n9" } }]
  });
  const fit = await call(routes, "inbox", APPLICATION);
  assert.equal(fit.status, 200, JSON.stringify(fit.body));
  assert.deepEqual(fit.body.need, { id: "n1", title: "Invented planner" });
  assert.deepEqual(
    fit.body.marks.map(m => [m.criterionId, m.answer, m.level, m.line]),
    [
      ["c1", true, 10, null],
      ["c2", true, 10, null]
    ]
  );
  assert.equal(fit.body.sample, true);
  const none = await call(routes, "inbox", { ...APPLICATION, needs: [] });
  assert.deepEqual(none.body, {
    kind: "application",
    need: null,
    marks: [],
    score: null,
    reason: OTHER.reason,
    sample: true
  });
  const reply = await call(routes, "inbox", REPLY);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  assert.equal(reply.body.reading.needId, "n1");
  assert.equal(reply.body.sample, true);
  const replyNone = await call(routes, "inbox", { ...REPLY, needs: [] });
  assert.equal(replyNone.body.reading.needId, null);
});

test("an application no need fits: need null, no marks, score null, the step's reason", async () => {
  fake.reply = () => ({ output: { need_id: null, marks: [], reason: "Invented planner: no planning stated." } });
  const r = await call(routes, "inbox", APPLICATION);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    kind: "application",
    need: null,
    marks: [],
    score: null,
    reason: "Invented planner: no planning stated.",
    sample: false
  });
});

test("a must-have marked false reads 0 in the score", async () => {
  fake.reply = () => ({
    output: {
      ...FIT,
      marks: [
        { criterion_id: "c1", answer: false, level: 2, line: null },
        { criterion_id: "c2", answer: true, level: 10, line: 2 }
      ]
    }
  });
  const r = await call(routes, "inbox", APPLICATION);
  assert.equal(r.body.score, 5);
  assert.equal(r.body.marks[0].reading, 0);
});

test("an answer outside the step's form is 503: a need not asked, a criterion missing", async () => {
  fake.reply = () => ({ output: { ...FIT, need_id: "n9" } });
  assert.equal((await call(routes, "inbox", APPLICATION)).status, 503);
  fake.reply = () => ({ output: { ...FIT, marks: FIT.marks.slice(0, 1) } });
  assert.equal((await call(routes, "inbox", APPLICATION)).status, 503);
  fake.reply = () => ({ output: { ...READING, kind: "invented-kind" } });
  assert.equal((await call(routes, "inbox", REPLY)).status, 503);
});

test("the runner failing is 503 unavailable in words; the reply's text is in no answer and no log line", async () => {
  fake.reply = () => ({ status: 500, body: { error: { message: REPLY.reply } } });
  const r = await call(routes, "inbox", REPLY);
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, "unavailable");
  assert.match(r.body.error.message, /the AI step read-reply/);
  assert.ok(!JSON.stringify(r.body).includes(REPLY.reply) && !r.logs.some(l => l.includes(REPLY.reply)));
  fake.reply = () => ({ status: 200, body: envelope("not json {") });
  assert.equal((await call(routes, "inbox", REPLY)).status, 503);
});

test("400 on a wrong body, 401 with no caller; no call", async () => {
  fake.seen.length = 0;
  assert.equal((await call(routes, "inbox", REPLY, { signedIn: false })).status, 401);
  for (const b of [
    {},
    { kind: "other" },
    { kind: "reply" },
    { kind: "reply", reply: 5 },
    { kind: "application", lines: "x", needs: NEEDS },
    { kind: "application", lines: ["x"], needs: "x" },
    {
      kind: "application",
      lines: ["x"],
      needs: [{ id: "n1", title: "t", criteria: [{ id: "c1", kind: "odd", question: "q" }] }]
    },
    { kind: "reply", reply: "x".repeat(20001) }
  ]) {
    const r = await call(routes, "inbox", b);
    assert.equal(r.status, 400, JSON.stringify(b).slice(0, 80));
  }
  assert.equal(fake.seen.length, 0);
});

test("a person's picture or birth date in the body never reaches the step", async () => {
  fake.seen.length = 0;
  fake.reply = () => ({ output: FIT });
  await call(routes, "inbox", { ...APPLICATION, photo: "data:image/png;base64,AAAA", birthDate: "1990-01-01" });
  const s = JSON.stringify(fake.seen);
  assert.ok(!s.includes("base64") && !s.includes("1990-01-01"));
});
