// node --test ai-formula-check-today.test.mjs : the formula self-check gives decide.js the request's date (`today`, the date
// the step check-rule was given), so a role of an invented case still open ("to": null) ends at that year, not at a year written in
// the engine. Against the FAKE runner of _ai-fake-runner.mjs: no AI call. Every text and profile is invented; no person's name.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, call, envelope } from "./_ai-fake-runner.mjs";
import { faultsOf } from "./_ai-formula-check.mjs";
import { loadDecide } from "./_ai-formula.mjs";

const NAME = "write-formula";
const ON_VAR = "APP_FORMULA_SELF_CHECK";
const CASES = "check-rule";
const TEXT = "At least seven years of work experience. Any field.";
const SOURCE = "At least seven years of work experience";
const SEVEN = { type: "must", parts: [{ kind: "calc", measure: "total", min: 7 }] };
const OPEN = {
  label: "Open role since 2020",
  profile: { headline: "Planner", positions: [{ title: "Planner", description: "Plans works", from: 2020, to: null }] }
};
const CLOSED = {
  label: "Closed role 2015 to 2019",
  profile: { headline: "Planner", positions: [{ title: "Planner", description: "Plans works", from: 2015, to: 2019 }] }
};

test("faultsOf: the open role counts to the year of `today`; the closed role is the same at both dates", () => {
  const D = loadDecide();
  assert.ok(D, "decide.js loads");
  const cases = { must: [OPEN], not: [CLOSED] };
  assert.deepEqual(
    faultsOf(SEVEN, cases, D, "2027-03-15"),
    { missed: [], leaked: [] },
    "15 March 2027: 2020 to 2027 = 7 years, the must-have passes"
  );
  assert.deepEqual(
    faultsOf(SEVEN, cases, D, "2026-12-09"),
    { missed: [OPEN.label], leaked: [] },
    "9 December 2026: 2020 to 2026 = 6 years, missed"
  );
});

let fake,
  routes,
  RealDate = globalThis.Date;
const atDate = async (iso, fn) => {
  const t = new RealDate(iso).getTime();
  class Fake extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(t);
    }
    static now() {
      return t;
    }
  }
  globalThis.Date = Fake;
  try {
    return await fn();
  } finally {
    globalThis.Date = RealDate;
  }
};
before(async () => {
  fake = await startFake();
  ({ routes } = await import("./ai-write-formula.mjs"));
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  process.env[ON_VAR] = "1";
  fake.seen.length = 0;
  const answer = envelope({ proposals: [{ name: "Seven years", source: SOURCE, formula: SEVEN }], left_out: [] });
  fake.reply = req =>
    req.step === CASES
      ? { status: 200, body: envelope({ must_match: [OPEN], must_not_match: [CLOSED] }) }
      : { status: 200, body: answer };
});

test("the route, request on 15 March 2027: the cases task gets today 2027-03-15 and the engine counts the open role to 2027 (no miss)", async () => {
  const r = await atDate("2027-03-15T10:00:00Z", () => call(routes, NAME, { text: TEXT, kind: "must" }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const cin = fake.seen.find(s => s.step === CASES).body.input;
  assert.equal(cin.today, "2027-03-15");
  assert.deepEqual(r.body.proposals[0].check, { ran: true, cases: 2, missed: [], leaked: [], rewritten: false });
});

test("the route, request on 9 December 2026: the open role counts 6 years and is missed, as before the change", async () => {
  const r = await atDate("2026-12-09T10:00:00Z", () => call(routes, NAME, { text: TEXT, kind: "must" }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(fake.seen.find(s => s.step === CASES).body.input.today, "2026-12-09");
  assert.deepEqual(r.body.proposals[0].check.missed, [OPEN.label]);
  assert.deepEqual(r.body.proposals[0].check.leaked, []);
});
