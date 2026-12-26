// node --test ai-read-search.test.ts : POST /api/v3/ai/read-search against the FAKE step runner of _ai-fake-runner.ts
// (no AI call, no live service). Every sentence and every name below is invented.
// S1 request and step input · S2 the step's folder and time limit · S3 the value-by-value check · S4 protected traits ·
// S5 the answer and the fall-back · S6 no sentence in a log line or an error text.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, call, envelope, echoes } from "./_ai-fake-runner.ts";
import { loadSettings } from "../../../settings/load.ts";
import { plantForTests } from "../../found/people-connector.ts";
import { StepError } from "../../../ai/step.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = "read-search";
const STEP = "read-search";
const S1_INPUT =
  process.env.READ_SEARCH_S1_FILE ||
  path.resolve(HERE, "../../../../../runs/night/prompts/sentence-search/tools/inputs/S1.json");

const SENT = "Contract manager in Brussels with at least 5 years, speaks French, no interns, under 35";
const V = (value, words, origin = "said", extra = {}) => ({
  value,
  words,
  origin,
  sure: true,
  intended_field: null,
  ...extra
});
type Crit = {
  field: string;
  include: unknown[];
  exclude: unknown[];
  range: { min: number | null; max: number | null; words: string; origin: string } | null;
  when?: string;
};
type MakeCrit = (field: string, include?: unknown[], exclude?: unknown[], range?: Crit["range"]) => Crit;
const C: MakeCrit = (field, include = [], exclude = [], range = null) => ({ field, include, exclude, range });
const PROTECTED = { words: "under 35", kind: "protected_trait", label: "age" };
const OUT = {
  criteria: [
    C("titles", [V("Contract Manager", "Contract manager"), V("Contracts Manager", "Contract manager", "added")]),
    C("loc", [V("Brussels Area, Belgium", "Brussels")]),
    C("years", [], [], { min: 5, max: null, words: "at least 5 years", origin: "said" }),
    C("lang", [V("French", "French", "said", { sure: false })]),
    C("emp", [], [V("Internship", "no interns")])
  ],
  set_aside: [PROTECTED]
};
const clone = o => JSON.parse(JSON.stringify(o));
/** The criteria as the route returns them: titles and comp carry when, "current" when the task gave none. */
const withWhen = criteria => criteria.map(c => (["titles", "comp"].includes(c.field) ? { when: "current", ...c } : c));
const reply = out => {
  fake.reply = () => ({ status: 200, body: envelope(out) });
};
const withCrit = (...extra) => ({ criteria: [...clone(OUT.criteria), ...extra], set_aside: clone(OUT.set_aside) });
const why = (r, field) => r.body.dropped.filter(d => d.field === field).map(d => [d.value, d.why]);

/* the tests' people search searches a role by its kind of employer, but where a test says it does not */
const byEmployer = () => plantForTests(loadSettings().connectors["people-search"], "employerKinds", true);
let fake, routes, mod;
before(async () => {
  fake = await startFake();
  mod = await import(pathToFileURL(process.env.READ_SEARCH_ROUTE_FILE || path.join(HERE, "ai-read-search.ts")).href);
  ({ routes } = mod);
  byEmployer();
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  reply(OUT);
});

/* ---------------- S1: the request and the task input ---------------- */

test("S1 the fields sent to the task equal the fields of the ready input S1.json, value for value", {
  skip: existsSync(S1_INPUT) ? false : `no ${S1_INPUT}`
}, async () => {
  const want = JSON.parse(readFileSync(S1_INPUT, "utf8")).fields;
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(fake.seen[0].body.input.fields, want);
});

test("S1 the 22 fields: ids, labels, kinds and bounds in order; a fixed list from the app's lists file", async () => {
  await call(routes, NAME, { sentence: SENT });
  const fields = fake.seen[0].body.input.fields;
  assert.deepEqual(
    fields.map(f => [f.id, f.kind, f.min, f.max]),
    [
      ["titles", "free", null, null],
      ["loc", "values", null, null],
      ["skills", "free", null, null],
      ["comp", "free", null, null],
      ["years", "range", 0, 30],
      ["ind", "values", null, null],
      ["key", "keywords", null, null],
      ["level", "values", null, null],
      ["func", "values", null, null],
      ["yrsco", "range", 0, 20],
      ["yrspos", "range", 0, 20],
      ["lang", "values", null, null],
      ["emp", "values", null, null],
      ["work", "values", null, null],
      ["zip", "free", null, null],
      ["pastco", "free", null, null],
      ["csize", "values", null, null],
      ["ctype", "values", null, null],
      ["school", "free", null, null],
      ["degree", "free", null, null],
      ["field", "free", null, null],
      ["grad", "range", 1985, 2025]
    ]
  );
  assert.equal(fields.find(f => f.id === "field").label, "Fields of study");
  assert.deepEqual(fields.find(f => f.id === "work").values, ["On-site", "Hybrid", "Remote"]);
  assert.ok(fields.find(f => f.id === "loc").values.length > 600, "the place list is not the app's");
  for (const f of fields)
    assert.equal(f.values === null, f.kind !== "values", `${f.id}: values only on a fixed-list field`);
});

test("S1 the step read-search gets the sentence as typed, the server's date and the fields, nothing else", async () => {
  const typed = `  ${SENT}  `;
  const r = await call(routes, NAME, { sentence: typed });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const seen = fake.seen[0];
  assert.equal(seen.step, STEP);
  assert.deepEqual(Object.keys(seen.body.input).sort(), ["fields", "sentence", "today"]);
  assert.equal(seen.body.input.sentence, typed);
  assert.equal(seen.body.input.today, new Date().toISOString().slice(0, 10));
  assert.match(seen.body.input.today, /^\d{4}-\d{2}-\d{2}$/);
});

test("S1 a missing, empty, blank or too long sentence gives 400 with the reason; 1,000 characters pass; no call", async () => {
  for (const body of [
    {},
    { sentence: null },
    { sentence: 7 },
    { sentence: "" },
    { sentence: "   " },
    { sentence: "x".repeat(1001) },
    { text: SENT }
  ]) {
    const r = await call(routes, NAME, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.body.error.field, "sentence");
    assert.ok(r.body.error.message.length > 0);
  }
  assert.match((await call(routes, NAME, { sentence: "x".repeat(1001) })).body.error.message, /1000|1,000/);
  assert.equal(fake.seen.length, 0);
  const ok = await call(routes, NAME, { sentence: `  ${"x".repeat(1000)}  ` });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test("401 with no caller, and no call", async () => {
  assert.equal((await call(routes, NAME, { sentence: SENT }, { signedIn: false })).status, 401);
  assert.equal(fake.seen.length, 0);
});

/* ---------------- S2: the step's folder, one time limit ---------------- */

test("S2 the step's folder not ready (StepError): 200 { available: false, reason } naming the step and the fault", async () => {
  fake.reply = () => ({ throws: new StepError(STEP, "no input.schema.json in its folder") });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), ["available", "reason"]);
  assert.equal(r.body.available, false);
  assert.match(
    r.body.reason,
    /the AI step read-search is not ready on this server: no input\.schema\.json in its folder/
  );
  assert.equal(fake.seen.length, 1);
});

test("S2 sample: false when the runner answered as the model, true when it answered a canned sample", async () => {
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.body.sample, false);
  fake.reply = () => ({ output: clone(OUT), sample: true });
  const s = await call(routes, NAME, { sentence: SENT });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.available, true);
  assert.equal(s.body.sample, true);
});

test("S2 the time limit is one constant of 15 seconds; a late task gives available false naming it", {
  timeout: 30000
}, async () => {
  assert.equal(mod.TIMEOUT_MS, 15000);
  fake.reply = () => ({ status: 200, body: envelope(OUT), delayMs: 16500 });
  const t0 = Date.now();
  const r = await call(routes, NAME, { sentence: SENT });
  const ms = Date.now() - t0;
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, false);
  assert.match(r.body.reason, /15 seconds/);
  assert.ok(ms >= 14500 && ms < 16500, `answered after ${ms} ms`);
});

/* ---------------- S3: the answer is checked value by value ---------------- */

test("S3 a clean answer passes unchanged, nothing dropped", async () => {
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.criteria, withWhen(OUT.criteria));
  assert.deepEqual(r.body.dropped, []);
});

test("S3 a field id outside the 22 is dropped; a field given twice keeps the first only", async () => {
  reply(withCrit(C("plang", [V("French", "French")]), C("lang", [V("Dutch", "French")])));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    r.body.criteria.map(c => c.field),
    ["titles", "loc", "years", "lang", "emp"]
  );
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "lang").include.map(v => v.value),
    ["French"]
  );
  assert.deepEqual(why(r, "plang"), [[null, "field not one of the 22 ids"]]);
  assert.deepEqual(why(r, "lang"), [[null, "field appears twice"]]);
});

test("S3 a fixed-list value outside its list is dropped, never corrected; a place outside the list is kept", async () => {
  reply(
    withCrit(
      C("level", [V("senior", "Contract manager"), V("Manager", "Contract manager", "added")]),
      C("work", [V("Remote-first", "Brussels")])
    )
  );
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "level").include.map(v => v.value),
    ["Manager"]
  );
  assert.ok(!r.body.criteria.some(c => c.field === "work"), "an emptied criterion stays");
  assert.deepEqual(why(r, "level"), [["senior", "not a member of the field's list"]]);
  assert.deepEqual(why(r, "work"), [["Remote-first", "not a member of the field's list"]]);
  reply({ criteria: [C("loc", [V("Brussels", "Brussels")])], set_aside: [] });
  const place = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    place.body.criteria[0].include.map(v => v.value),
    ["Brussels"]
  );
  assert.deepEqual(place.body.dropped, []);
});

test("S3 words that are not an exact piece of the sentence drop the value (case, translation, empty)", async () => {
  reply(
    withCrit(
      C("skills", [
        V("Negotiation", "negotiation"),
        V("Claims", "contract Manager"),
        V("FIDIC", ""),
        V("Drafting", "Contract manager")
      ])
    )
  );
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "skills").include.map(v => v.value),
    ["Drafting"]
  );
  assert.deepEqual(
    why(r, "skills").map(d => d[0]),
    ["Negotiation", "Claims", "FIDIC"]
  );
  assert.ok(why(r, "skills").every(d => /piece of the sentence|declared form/.test(d[1])));
});

test("S3 an origin outside said and added drops the value; so do sure and intended_field out of form", async () => {
  reply(
    withCrit(
      C("skills", [
        V("Drafting", "Contract manager", "guessed"),
        V("Claims", "Contract manager", "said", { sure: "yes" }),
        V("Tendering", "Contract manager", "said", { intended_field: "func" })
      ]),
      C("key", [
        V("rail", "Brussels", "added", { intended_field: "ind" }),
        V("tunnels", "Brussels", "added", { intended_field: "titles" }),
        V("big rail infra works", "Brussels", "added")
      ])
    )
  );
  const r = await call(routes, NAME, { sentence: SENT });
  assert.ok(!r.body.criteria.some(c => c.field === "skills"));
  assert.deepEqual(why(r, "skills"), [
    ["Drafting", "origin is not said or added"],
    ["Claims", "sure is not true or false"],
    ["Tendering", "intended_field outside the Keywords field"]
  ]);
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "key").include.map(v => v.value),
    ["rail"]
  );
  assert.deepEqual(why(r, "key"), [
    ["tunnels", "intended_field is not a fixed-list field"],
    ["big rail infra works", "keyword of more than 3 words"]
  ]);
});

test("S3 a range on a field that is not a range field is dropped; a bad range on a range field too", async () => {
  const bad = (min, max, words = "at least 5 years", origin = "said") => ({ min, max, words, origin });
  reply(
    withCrit(
      C("titles", [V("Claims Manager", "Contract manager", "added")], [], bad(5, null)),
      C("yrsco", [], [], bad(null, null)),
      C("yrspos", [], [], bad(9, 2)),
      C("grad", [], [], bad(2010, null, "since 2010"))
    )
  );
  const r = await call(routes, NAME, { sentence: SENT });
  assert.ok(!r.body.criteria.some(c => ["yrsco", "yrspos", "grad"].includes(c.field)));
  const titles = r.body.criteria.filter(c => c.field === "titles");
  assert.equal(titles.length, 1, "the second titles criterion is dropped as a repeat");
  assert.deepEqual(why(r, "yrsco"), [["at least 5 years", "range has no side"]]);
  assert.deepEqual(why(r, "yrspos"), [["at least 5 years", "range min above max"]]);
  assert.deepEqual(why(r, "grad"), [["since 2010", "range words are not a piece of the sentence"]]);
  reply({ criteria: [C("titles", [V("Contract Manager", "Contract manager")], [], bad(5, null))], set_aside: [] });
  const one = await call(routes, NAME, { sentence: SENT });
  assert.equal(one.body.criteria[0].range, null);
  assert.deepEqual(
    one.body.criteria[0].include.map(v => v.value),
    ["Contract Manager"]
  );
  assert.deepEqual(why(one, "titles"), [["at least 5 years", "range on a field that is not a range field"]]);
});

test("S3 (P6) at most 10 added job titles per answer: the rest dropped, in the task's order", async () => {
  const added = Array.from({ length: 12 }, (_, i) => V(`Contract Lead ${i + 1}`, "Contract manager", "added"));
  reply({ criteria: [C("titles", [V("Contract Manager", "Contract manager"), ...added])], set_aside: [] });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    r.body.criteria[0].include.map(v => v.value),
    ["Contract Manager", ...added.slice(0, 10).map(v => v.value)]
  );
  assert.deepEqual(why(r, "titles"), [
    ["Contract Lead 11", "more than 10 added job titles in the answer"],
    ["Contract Lead 12", "more than 10 added job titles in the answer"]
  ]);
  reply({
    criteria: [
      C("titles", [V("Contract Manager", "Contract manager"), V("Claims Manager", "Contract manager"), ...added])
    ],
    set_aside: []
  });
  assert.equal(
    (await call(routes, NAME, { sentence: SENT })).body.criteria[0].include.length,
    12,
    "the cap grew with the said titles"
  );
});

test("S3 a value both included and left out is dropped on both sides", async () => {
  reply({
    criteria: [C("lang", [V("French", "French"), V("Dutch", "French", "added")], [V("French", "French")])],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(
    r.body.criteria[0].include.map(v => v.value),
    ["Dutch"]
  );
  assert.deepEqual(r.body.criteria[0].exclude, []);
  assert.deepEqual(why(r, "lang"), [
    ["French", "both included and left out"],
    ["French", "both included and left out"]
  ]);
});

/* ---------------- S4: protected traits ---------------- */

test("S4 set_aside passes unchanged; a value or a range whose words are a protected trait's words is dropped", async () => {
  const setAside = [PROTECTED, { words: "speaks French", kind: "soft_trait", label: "communication" }];
  reply({
    criteria: [
      ...clone(OUT.criteria),
      C("key", [V("young", "under 35", "added")]),
      C("grad", [], [], { min: 1991, max: null, words: "under 35", origin: "added" })
    ],
    set_aside: setAside
  });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(r.body.set_aside, setAside);
  assert.ok(!r.body.criteria.some(c => c.field === "key" || c.field === "grad"));
  assert.deepEqual(why(r, "key"), [["young", "protected trait"]]);
  assert.deepEqual(why(r, "grad"), [["under 35", "protected trait"]]);
  assert.deepEqual(r.body.criteria, withWhen(OUT.criteria), "a value of another phrase was dropped");
});

/* ---------------- S5: the answer, and the fall-back ---------------- */

test("S5 the answer is { available: true, criteria, set_aside, dropped, ms }, ms the time of the task call", async () => {
  fake.reply = () => ({ status: 200, body: envelope(OUT), delayMs: 300 });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), [
    "available",
    "calls",
    "criteria",
    "demoted",
    "dropped",
    "evaluate",
    "ms",
    "reasons",
    "research",
    "sample",
    "set_aside",
    "shares"
  ]);
  assert.equal(r.body.calls, 1);
  assert.equal(r.body.available, true);
  assert.ok(Number.isInteger(r.body.ms) && r.body.ms >= 290 && r.body.ms < 5000, `ms ${r.body.ms}`);
});

test("S5 a task answer sent as JSON text is read the same way", async () => {
  reply(JSON.stringify(OUT));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.body.available, true);
  assert.deepEqual(r.body.criteria, withWhen(OUT.criteria));
});

test("S5 a failed step gives 200 { available: false, reason } in plain words naming the step", async () => {
  fake.reply = () => ({ status: 500, body: { error: { message: "invented runner failure" } } });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), ["available", "reason"]);
  assert.equal(r.body.available, false);
  assert.match(r.body.reason, /the AI step read-search could not be reached/);
  assert.ok(!echoes(r, SENT), "the sentence is in the answer or a log line");
});

test("S5 an answer that is not the declared form gives available false naming what is wrong", async () => {
  const cases: [unknown, RegExp][] = [
    [{ criteria: OUT.criteria }, /set_aside/],
    [{ criteria: "titles", set_aside: [] }, /criteria/],
    [{ criteria: [], set_aside: [], extra: 1 }, /criteria, set_aside/],
    [{ criteria: [], set_aside: [{ words: "under 35", kind: "too_old", label: "age" }] }, /set_aside\[0\]/],
    ["not json", /the AI step read-search answered something Moonshine cannot read/]
  ];
  for (const [out, re] of cases) {
    reply(out);
    const r = await call(routes, NAME, { sentence: SENT });
    assert.equal(r.status, 200, JSON.stringify(out));
    assert.equal(r.body.available, false, JSON.stringify(out));
    assert.match(r.body.reason, re, JSON.stringify(out));
  }
});

/* ---------------- S6: the sentence reaches no log line and no error text ---------------- */

test("S6 the sentence, with an invented person's name, is in no log line and no error text, even when the runner echoes it", async () => {
  const named = "Find someone like Orla Vesterbrandt-Quist, contract manager in Brussels";
  fake.reply = req => ({
    throws: new Error(`step failed on input ${JSON.stringify(req.input.sentence)}: ${req.input.sentence}`)
  });
  const failed = await call(routes, NAME, { sentence: named });
  assert.equal(failed.body.available, false);
  assert.ok(failed.logs.length > 0, "a failed call wrote no log line");
  assert.match(failed.body.reason, /the AI step read-search could not be reached/);
  assert.ok(!echoes(failed, "Vesterbrandt"), "the sentence is in the answer or a log line");
  fake.reply = req => ({ throws: new StepError(STEP, `bad case ${req.input.sentence}`) });
  const stepFault = await call(routes, NAME, { sentence: named });
  assert.equal(stepFault.body.available, false);
  assert.ok(!echoes(stepFault, "Vesterbrandt"), "a step fault echoing the sentence reached the answer or a log line");

  reply({
    criteria: [
      C("titles", [V("Contract Manager", "contract manager"), V("Orla", "Orla Vesterbrandt-Quist", "guessed")]),
      C("Orla Vesterbrandt", [V("x", "Orla")])
    ],
    set_aside: []
  });
  const ok = await call(routes, NAME, { sentence: named });
  assert.equal(ok.body.available, true);
  assert.ok(ok.logs.length > 0, "a call with drops wrote no log line");
  assert.ok(!ok.logs.some(l => l.includes("Vesterbrandt") || l.includes("Orla")), "a sentence piece is in a log line");

  const bad = await call(routes, NAME, { sentence: `${named} ${"y".repeat(1000)}` });
  assert.equal(bad.status, 400);
  assert.ok(!JSON.stringify(bad.body).includes("Vesterbrandt") && !bad.logs.some(l => l.includes("Vesterbrandt")));
});

/* ---------------- R-again: ask once more after a lost criterion or range ---------------- */

const EMPTY_YEARS = () => ({
  criteria: [...clone(OUT.criteria).filter(c => c.field !== "years"), C("years")],
  set_aside: clone(OUT.set_aside)
});
/** The fake answers the n-th call with replies[n] (the last one for any later call). */
const sequence = (...replies) => {
  fake.reply = () => replies[Math.min(fake.seen.length, replies.length) - 1];
};
const ok = (out, delayMs = 0) => ({ status: 200, body: envelope(out), delayMs });
const lost = r => r.body.dropped.filter(d => d.value === null || d.why.startsWith("range "));

test("R-again (a) an empty years criterion first, a complete answer second: the second goes out, calls 2, same input twice", async () => {
  sequence(ok(EMPTY_YEARS()), ok(OUT));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(fake.seen.length, 2);
  assert.deepEqual(fake.seen[1].body, fake.seen[0].body);
  assert.equal(r.body.calls, 2);
  assert.deepEqual(r.body.criteria, withWhen(OUT.criteria));
  assert.ok(!r.body.dropped.some(d => d.field === "years"), JSON.stringify(r.body.dropped));
  assert.ok(
    r.logs.some(l => /second call/.test(l) && /kept the second/.test(l)),
    r.logs.join("\n")
  );
  assert.ok(!r.logs.some(l => l.includes("Contract manager") || l.includes("Brussels")), "sentence text in a log line");
});

test("R-again (s) sample is true when either call answered a canned sample", async () => {
  sequence(ok(EMPTY_YEARS()), { output: clone(OUT), sample: true });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.body.calls, 2);
  assert.equal(r.body.sample, true);
  fake.seen.length = 0;
  sequence({ output: EMPTY_YEARS(), sample: true }, ok(OUT));
  const first = await call(routes, NAME, { sentence: SENT });
  assert.equal(first.body.calls, 2);
  assert.equal(first.body.sample, true);
});

test("R-again (a2) a range dropped by a range fault also asks again", async () => {
  const first = withCrit();
  first.criteria.find(c => c.field === "years").range.words = "five years or more";
  sequence(ok(first), ok(OUT));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(fake.seen.length, 2);
  assert.equal(r.body.calls, 2);
  assert.deepEqual(r.body.dropped, []);
});

test("R-again (b) a complete first answer: one call only", async () => {
  sequence(ok(OUT), ok(EMPTY_YEARS()));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(fake.seen.length, 1);
  assert.equal(r.body.calls, 1);
  assert.deepEqual(r.body.criteria, withWhen(OUT.criteria));
});

test("R-again (c) a dropped value alone (not a list member, words not in the sentence): one call only", async () => {
  sequence(
    ok(
      withCrit(
        C("level", [V("senior", "Contract manager"), V("Manager", "Contract manager", "added")]),
        C("skills", [V("Claims", "claims")])
      )
    ),
    ok(OUT)
  );
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(fake.seen.length, 1);
  assert.equal(r.body.calls, 1);
  assert.equal(r.body.dropped.length, 2);
  assert.deepEqual(lost(r), []);
});

test("R-again (d) the second call fails: the first answer goes out with its dropped, calls 2", async () => {
  sequence(ok(EMPTY_YEARS()), { status: 500, body: { error: { message: "invented failure" } } });
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true);
  assert.equal(r.body.calls, 2);
  assert.deepEqual(lost(r), [{ field: "years", value: null, why: "criterion is empty" }]);
  fake.seen.length = 0;
  sequence(ok(EMPTY_YEARS()), ok("not json"));
  const unreadable = await call(routes, NAME, { sentence: SENT });
  assert.equal(unreadable.body.available, true);
  assert.equal(unreadable.body.calls, 2);
  assert.deepEqual(lost(unreadable), [{ field: "years", value: null, why: "criterion is empty" }]);
});

test("R-again (d2) the second call never answers: the first answer goes out inside the limit, calls 2, ms the total", {
  timeout: 30000
}, async () => {
  sequence(ok(EMPTY_YEARS(), 1000), ok(OUT, 20000));
  const t0 = Date.now();
  const r = await call(routes, NAME, { sentence: SENT });
  const ms = Date.now() - t0;
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  assert.equal(r.body.calls, 2);
  assert.deepEqual(lost(r), [{ field: "years", value: null, why: "criterion is empty" }]);
  assert.ok(ms >= 14500 && ms < 15800, `answered after ${ms} ms`);
  assert.ok(r.body.ms >= 14500 && r.body.ms < 15800, `ms ${r.body.ms}`);
});

test("R-again (e) both answers break: fewer lost criteria and ranges goes out; on a tie the first", async () => {
  const twoLost = () => {
    const o = EMPTY_YEARS();
    o.criteria = o.criteria.filter(c => c.field !== "lang");
    o.criteria.push(C("lang"));
    return o;
  };
  sequence(ok(twoLost()), ok(EMPTY_YEARS()));
  const fewer = await call(routes, NAME, { sentence: SENT });
  assert.equal(fewer.body.calls, 2);
  assert.deepEqual(
    lost(fewer).map(d => d.field),
    ["years"]
  );
  assert.ok(fewer.body.criteria.some(c => c.field === "lang"));
  fake.seen.length = 0;
  const tieSecond = EMPTY_YEARS();
  tieSecond.criteria = tieSecond.criteria.filter(c => c.field !== "loc");
  sequence(ok(EMPTY_YEARS()), ok(tieSecond));
  const tie = await call(routes, NAME, { sentence: SENT });
  assert.equal(tie.body.calls, 2);
  assert.ok(
    tie.body.criteria.some(c => c.field === "loc"),
    "on a tie the second answer went out"
  );
  assert.ok(
    tie.logs.some(l => /kept the first/.test(l)),
    tie.logs.join("\n")
  );
});

test("R-again (f) the first call took longer than the limit minus 4 seconds: no second call", {
  timeout: 30000
}, async () => {
  sequence(ok(EMPTY_YEARS(), 11500), ok(OUT));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(fake.seen.length, 1);
  assert.equal(r.body.calls, 1);
  assert.deepEqual(lost(r), [{ field: "years", value: null, why: "criterion is empty" }]);
  assert.equal(mod.SECOND_CALL_MIN_MS, 4000);
});

test("R-again (g) never more than two calls", async () => {
  sequence(ok(EMPTY_YEARS()), ok(EMPTY_YEARS()), ok(EMPTY_YEARS()));
  const r = await call(routes, NAME, { sentence: SENT });
  assert.equal(fake.seen.length, 2);
  assert.equal(r.body.calls, 2);
});

/* ---------------- R-level: an added title of another level is not sure ---------------- */

/** One call with a titles criterion: said values (their own words) and added values [value, sure] on the first said words. */
async function titles(said, added, extra: Crit[] = []) {
  const sentence = said.join(", ");
  const include = [...said.map(t => V(t, t)), ...added.map(([value, sure]) => V(value, said[0], "added", { sure }))];
  reply({ criteria: [C("titles", include), ...extra], set_aside: [] });
  const r = await call(routes, NAME, { sentence });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  const t = r.body.criteria.find(c => c.field === "titles");
  return {
    r,
    sure: Object.fromEntries(t.include.filter(v => v.origin === "added").map(v => [v.value, v.sure])),
    demoted: r.body.demoted.map(d => d.value)
  };
}

test("R-level (a) Head of Finance: Finance Director is demoted and named; Head of Accounting stays sure (title guard round: was Head of Finance & Control)", async () => {
  const { r, sure, demoted } = await titles(
    ["Head of Finance"],
    [
      ["Finance Director", true],
      ["Head of Accounting", true]
    ]
  );
  assert.deepEqual(sure, { "Finance Director": false, "Head of Accounting": true });
  assert.deepEqual(demoted, ["Finance Director"]);
  assert.equal(r.body.demoted[0].field, "titles");
  assert.ok(r.body.demoted[0].why.length > 0);
});

test("R-level (b) Account Manager: Key Account Manager demoted; Accountmanager stays sure", async () => {
  const { sure, demoted } = await titles(
    ["Account Manager"],
    [
      ["Key Accounts Manager", true],
      ["Accountmanager", true]
    ]
  );
  assert.deepEqual(sure, { "Key Accounts Manager": false, "Accountmanager": true });
  assert.deepEqual(demoted, ["Key Accounts Manager"]);
});

test("R-level (c) Responsable logistique: Logistics Manager stays sure; Logistics Supervisor demoted", async () => {
  const { sure } = await titles(
    ["Responsable logistique"],
    [
      ["Logistics Manager", true],
      ["Logistics Supervisor", true]
    ]
  );
  assert.deepEqual(sure, { "Logistics Manager": true, "Logistics Supervisor": false });
});

test("R-level (d) Hoofdboekhouder (hoofd as a word start): Chief Accountant stays sure; Senior Accountant demoted", async () => {
  const { sure } = await titles(
    ["Hoofdboekhouder"],
    [
      ["Chief Accountant", true],
      ["Senior Accountant", true]
    ]
  );
  assert.deepEqual(sure, { "Chief Accountant": true, "Senior Accountant": false });
  const nurse = await titles(
    ["Hoofdverpleegkundige"],
    [
      ["Head Nurse", true],
      ["Staff Nurse", true]
    ]
  );
  assert.deepEqual(nurse.sure, { "Head Nurse": true, "Staff Nurse": false });
});

test("R-level (e) Teamleiter Kundenservice: Team Leader and Manager stay sure (both-ways word); Director demoted", async () => {
  const { sure } = await titles(
    ["Teamleiter Kundenservice"],
    [
      ["Customer Service Team Leader", true],
      ["Customer Service Manager", true],
      ["Customer Service Director", true]
    ]
  );
  assert.deepEqual(sure, {
    "Customer Service Team Leader": true,
    "Customer Service Manager": true,
    "Customer Service Director": false
  });
  const her = await titles(
    ["Abteilungsleiterin Einkauf"],
    [
      ["Purchasing Manager", true],
      ["Purchasing Supervisor", true]
    ]
  );
  assert.deepEqual(her.sure, { "Purchasing Manager": true, "Purchasing Supervisor": false });
});

test("R-level (f) an acronym said title (DRH): the expansion keeps the task's mark", async () => {
  const { sure, demoted } = await titles(["DRH"], [["Directeur des ressources humaines", true]]);
  assert.deepEqual(sure, { "Directeur des ressources humaines": true });
  assert.deepEqual(demoted, []);
});

test("R-level (g) Buyer: Purchaser and Acheteur stay sure; Purchasing Manager demoted", async () => {
  const { sure } = await titles(
    ["Buyer"],
    [
      ["Purchaser", true],
      ["Acheteur", true],
      ["Purchasing Manager", true]
    ]
  );
  assert.deepEqual(sure, { "Purchaser": true, "Acheteur": true, "Purchasing Manager": false });
});

test("R-level (h) two said titles: an added title that agrees with one of them stays sure", async () => {
  const { sure } = await titles(
    ["Sales Manager", "Directeur commercial"],
    [
      ["Sales Director", true],
      ["Sales Supervisor", true]
    ]
  );
  assert.deepEqual(sure, { "Sales Director": true, "Sales Supervisor": false });
});

test("R-level (i) an unsure value stays unsure, a said value never changes, an excluded value and func are never touched", async () => {
  const fn = C("func", [V("Finance", "Head of Finance", "added")]);
  const key = C("key", [V("head of finance", "Head of Finance"), V("finance director", "Head of Finance", "added")]);
  const { r, sure } = await titles(
    ["Head of Finance"],
    [
      ["Finance Director", false],
      ["Finance Supervisor", true]
    ],
    [fn, key]
  );
  assert.deepEqual(sure, { "Finance Director": false, "Finance Supervisor": false });
  const t = r.body.criteria.find(c => c.field === "titles");
  assert.deepEqual(t.include[0], V("Head of Finance", "Head of Finance"));
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "func"),
    fn
  );
  assert.deepEqual(
    r.body.criteria.find(c => c.field === "key"),
    key,
    "another field than titles was changed"
  );
  assert.deepEqual(
    r.body.demoted.map(d => d.value),
    ["Finance Supervisor"]
  );
  reply({
    criteria: [
      C("titles", [V("Head of Finance", "Head of Finance")], [V("Finance Director", "Head of Finance", "added")])
    ],
    set_aside: []
  });
  const excl = await call(routes, NAME, { sentence: "Head of Finance" });
  assert.equal(excl.body.criteria[0].exclude[0].sure, true);
  assert.deepEqual(excl.body.demoted, []);
  reply({ criteria: [C("titles", [V("Finance Director", "Head of Finance", "added")])], set_aside: [] });
  const noSaid = await call(routes, NAME, { sentence: "Head of Finance" });
  assert.equal(noSaid.body.criteria[0].include[0].sure, true, "no said title: the guard must do nothing");
});

test("R-level (j) the route answer carries demoted, an empty list when nothing changed; the log names a count only", async () => {
  const clean = await call(routes, NAME, { sentence: SENT });
  assert.deepEqual(clean.body.demoted, []);
  const { r } = await titles(["Head of Finance"], [["Finance Director", true]]);
  assert.deepEqual(r.body.demoted, [{ field: "titles", value: "Finance Director", why: r.body.demoted[0].why }]);
  assert.ok(
    r.logs.some(l => /1 demoted/.test(l)),
    r.logs.join("\n")
  );
  assert.ok(!r.logs.some(l => l.includes("Finance")), "a title text is in a log line");
});

test("R-level (w) level words match after folding accents and case, and as whole words only", async () => {
  const folded = await titles(
    ["Senior Accountant"],
    [
      ["Comptable Confirme", true],
      ["COMPTABLE ERVAREN", true]
    ]
  );
  assert.deepEqual(folded.sure, { "Comptable Confirme": true, "COMPTABLE ERVAREN": true });
  const whole = await titles(
    ["Purchaser"],
    [
      ["Internal Buyer", true],
      ["Keystone Buyer", true]
    ]
  );
  assert.deepEqual(whole.sure, { "Internal Buyer": true, "Keystone Buyer": true });
});

/* ---------------- R-level, Spanish, Italian and Portuguese level words ---------------- */

test("R-level (k) Jefe de ventas (jefe is head or manager): Sales Manager and Head of Sales kept; Director comercial demoted", async () => {
  const { sure, demoted } = await titles(
    ["Jefe de ventas"],
    [
      ["Sales Manager", true],
      ["Head of Sales", true],
      ["Director comercial", true]
    ]
  );
  assert.deepEqual(sure, { "Sales Manager": true, "Head of Sales": true, "Director comercial": false });
  assert.deepEqual(demoted, ["Director comercial"]);
});

test("R-level (l) Responsabile acquisti: Purchasing Manager kept, Direttore acquisti demoted; Direttore acquisti said: Purchasing Director kept", async () => {
  const { sure } = await titles(
    ["Responsabile acquisti"],
    [
      ["Purchasing Manager", true],
      ["Direttore acquisti", true]
    ]
  );
  assert.deepEqual(sure, { "Purchasing Manager": true, "Direttore acquisti": false });
  const dir = await titles(
    ["Direttore acquisti"],
    [
      ["Purchasing Director", true],
      ["Purchasing Manager", true]
    ]
  );
  assert.deepEqual(dir.sure, { "Purchasing Director": true, "Purchasing Manager": false });
});

test("R-level (m) Gerente de loja: Store Manager kept", async () => {
  const { sure } = await titles(
    ["Gerente de loja"],
    [
      ["Store Manager", true],
      ["Store Director", true]
    ]
  );
  assert.deepEqual(sure, { "Store Manager": true, "Store Director": false });
});

test("R-level (x) every new Spanish, Italian and Portuguese form agrees with its English level", async () => {
  const pairs = [
    ["Jefa de ventas", "Sales Manager"],
    ["Capo reparto", "Head of Department"],
    ["Capo reparto", "Department Manager"],
    ["Chefe de vendas", "Head of Sales"],
    ["Directora comercial", "Sales Director"],
    ["Direttrice vendite", "Sales Director"],
    ["Diretor comercial", "Sales Director"],
    ["Diretora comercial", "Sales Director"],
    ["Responsável de compras", "Purchasing Manager"],
    ["Encargado de tienda", "Store Manager"],
    ["Encargada de tienda", "Store Manager"],
    ["Supervisora de turno", "Shift Supervisor"],
    ["Supervisore di turno", "Shift Supervisor"],
    ["Capataz de obra", "Site Supervisor"],
    ["Analista sénior", "Senior Analyst"],
    ["Analista júnior", "Junior Analyst"]
  ];
  for (const [said, added] of pairs) {
    const { sure } = await titles([said], [[added, true]]);
    assert.equal(sure[added], true, `${added} was demoted next to ${said}`);
  }
  const { sure } = await titles(["Capo reparto"], [["Department Director", true]]);
  assert.equal(sure["Department Director"], false, "capo agrees with a director");
});

/* ---------------- New answer shape and the coverage guard ---------------- */

const S2 =
  "Senior consultant who studied engineering with a master, speaks Dutch but not German, at least 5 years, under 35, team player";
const SHAPE = () => ({
  criteria: [
    C("titles", [V("Consultant", "consultant")]),
    C("field", [V("Engineering", "engineering")]),
    C("degree", [V("Master", "master")]),
    C("lang", [V("Dutch", "Dutch")], [V("German", "German")]),
    C("level", [V("Senior", "Senior")]),
    C("years", [], [], { min: 5, max: null, words: "at least 5 years", origin: "said" })
  ],
  set_aside: [
    { words: "under 35", kind: "protected_trait", label: "age" },
    { words: "team player", kind: "soft_trait", label: "teamwork" }
  ]
});
const ask = async (out, sentence = S2) => {
  reply(out);
  const r = await call(routes, NAME, { sentence });
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  return r;
};
const crit = (r, f) => r.body.criteria.find(c => c.field === f);

test("P1 when on titles and comp: current, past or any; absent or another value gives current; removed on other fields", async () => {
  const out = SHAPE();
  out.criteria[0].when = "past";
  out.criteria.push({
    ...C("comp", [V("Acme Consulting", "consultant", "added", { sure: false })]),
    when: "sometimes"
  });
  out.criteria.push({ ...C("pastco", [V("Beta Partners", "consultant", "added", { sure: false })]) });
  out.criteria[1].when = "past";
  const r = await ask(out);
  assert.equal(crit(r, "titles").when, "past");
  assert.equal(crit(r, "comp").when, "current");
  assert.ok(!("when" in crit(r, "field")), "when kept on a field that is not titles or comp");
  assert.ok(!("when" in crit(r, "pastco")));
  assert.deepEqual(r.body.dropped, [], "a criterion with when was dropped");
  const any = SHAPE();
  any.criteria[0].when = "any";
  assert.equal(crit(await ask(any), "titles").when, "any");
  assert.equal(crit(await ask(SHAPE()), "titles").when, "current", "today's shape: titles without when");
});

test("P2 evaluate: kept when its words are in the sentence, label 1 to 60, why at most 120; at most 8; protected overlap removed", async () => {
  const E = (label, words, why = "a quality to check") => ({ label, words, why });
  const out = {
    ...SHAPE(),
    evaluate: [
      E("Team player", "team player"),
      E("Out of sentence", "top of the class"),
      E("", "speaks Dutch"),
      E("x".repeat(61), "speaks Dutch"),
      E("Long why", "speaks Dutch", "y".repeat(121)),
      E("Young", "under 35"),
      E("Age band", "35, team")
    ]
  };
  const r = await ask(out);
  const labels = r.body.evaluate.map(e => e.label);
  assert.ok(labels.includes("Team player"));
  for (const bad of ["Out of sentence", "", "x".repeat(61), "Long why", "Young", "Age band"])
    assert.ok(!labels.includes(bad), `kept: ${bad}`);
  const many = { ...SHAPE(), evaluate: Array.from({ length: 11 }, (_, i) => E(`Item ${i + 1}`, "team player")) };
  const m = await ask(many);
  assert.deepEqual(
    m.body.evaluate.filter(e => e.label.startsWith("Item")).map(e => e.label),
    ["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6", "Item 7", "Item 8"]
  );
});

test("P3 evaluate is always an array: built from the soft traits when the task gave none; set_aside unchanged", async () => {
  const r = await ask({ criteria: [C("titles", [V("Consultant", "consultant")])], set_aside: SHAPE().set_aside });
  assert.deepEqual(r.body.evaluate, [{ label: "teamwork", words: "team player", why: "" }]);
  assert.deepEqual(r.body.set_aside, SHAPE().set_aside);
  const none = await ask({ criteria: [C("titles", [V("Consultant", "consultant")])], set_aside: [] });
  assert.deepEqual(none.body.evaluate, []);
  const given = await ask({
    criteria: [C("titles", [V("Consultant", "consultant")])],
    set_aside: SHAPE().set_aside,
    evaluate: []
  });
  assert.deepEqual(given.body.evaluate, [], "a given empty evaluate was filled from the soft traits");
});

test("P4 reasons: { words, use, why } with use searched, widened, suggested or evaluate; at most 8; [] when absent", async () => {
  const R = (use, words = "consultant") => ({ words, use, why: "a broad role" });
  const out = {
    ...SHAPE(),
    reasons: [
      R("widened"),
      R("guessed"),
      R("searched"),
      R("suggested", "engineering"),
      R("evaluate", "team player"),
      R("searched"),
      R("searched"),
      R("searched"),
      R("searched"),
      R("searched")
    ]
  };
  const r = await ask(out);
  assert.equal(r.body.reasons.length, 8);
  assert.ok(r.body.reasons.every(x => ["searched", "widened", "suggested", "evaluate"].includes(x.use)));
  assert.deepEqual(r.body.reasons[0], {
    use: "widened",
    why: "consultant is a broad role: also searched through consulting firms, whatever the title",
    words: "consultant"
  });
  assert.deepEqual((await ask(SHAPE())).body.reasons, [
    {
      use: "widened",
      why: "consultant is a broad role: also searched through consulting firms, whatever the title",
      words: "consultant"
    }
  ]);
});

test("P5 research: { term, question }, at most 3, [] when absent", async () => {
  const Q = term => ({ term, question: `What is ${term}?` });
  const r = await ask({ ...SHAPE(), research: [Q("FDE"), Q("SAP FICO"), Q("NIS2"), Q("ISO 19650")] });
  assert.deepEqual(r.body.research, [Q("FDE"), Q("SAP FICO"), Q("NIS2")]);
  assert.deepEqual((await ask(SHAPE())).body.research, []);
});

test("P7 coverage with a strong handle: sure values of fields under 30 of 100 become unsure, carry share, are named, and are to evaluate", async () => {
  assert.deepEqual(mod.COVERAGE, { field: 24, degree: 23, lang: 19, level: 14, years: 51 });
  assert.equal(mod.COVERAGE_FLOOR, 30);
  const r = await ask({
    ...SHAPE(),
    evaluate: [{ label: "Engineering studies", words: "studied engineering", why: "named in the sentence" }]
  });
  for (const [f, share] of [
    ["field", 24],
    ["degree", 23],
    ["lang", 19],
    ["level", 14]
  ]) {
    const v = crit(r, f).include[0];
    assert.equal(v.sure, false, `${f} still sure`);
    assert.equal(v.share, share);
  }
  assert.equal(crit(r, "lang").exclude[0].sure, true, "an excluded value was demoted");
  assert.ok(!("share" in crit(r, "lang").exclude[0]));
  assert.deepEqual(crit(r, "years").range, SHAPE().criteria[5].range, "a range was changed");
  assert.equal(crit(r, "titles").include[0].sure, true);
  assert.deepEqual(
    r.body.demoted.filter(d => d.why === "coverage").map(d => [d.field, d.value]),
    [
      ["field", "Engineering"],
      ["degree", "Master"],
      ["lang", "Dutch"],
      ["level", "Senior"]
    ]
  );
  const ev = r.body.evaluate.map(e => [e.label, e.words, e.why]);
  assert.deepEqual(
    ev.filter(e => e[2] === "few profiles state this"),
    [
      ["Master", "master", "few profiles state this"],
      ["Dutch", "Dutch", "few profiles state this"],
      ["Senior", "Senior", "few profiles state this"]
    ]
  );
  assert.ok(
    ev.some(e => e[0] === "Engineering studies"),
    "the overlapping item was not kept alone"
  );
  assert.deepEqual(r.body.shares, { field: 24, degree: 23, lang: 19, level: 14, years: 51 });
});

test("P7 coverage with no strong handle: nothing demoted, shares still given; an unsure title is no handle; comp, pastco or ind are", async () => {
  const noHandle = SHAPE();
  noHandle.criteria[0] = C("titles", [V("Consultant", "consultant", "added", { sure: false })]);
  const r = await ask(noHandle);
  assert.equal(crit(r, "field").include[0].sure, true);
  assert.ok(!("share" in crit(r, "field").include[0]));
  assert.deepEqual(
    r.body.demoted.filter(d => d.why === "coverage"),
    []
  );
  assert.deepEqual(r.body.shares, { field: 24, degree: 23, lang: 19, level: 14, years: 51 });
  for (const handle of [
    C("comp", [V("Acme Consulting", "consultant")]),
    C("pastco", [V("Acme Consulting", "consultant")]),
    C("ind", [V("Construction", "engineering")])
  ]) {
    const out = SHAPE();
    out.criteria[0] = handle;
    const h = await ask(out);
    assert.equal(crit(h, "field").include[0].sure, false, `${handle.field} is no handle`);
  }
  const few = await ask({ criteria: [C("titles", [V("Consultant", "consultant")])], set_aside: [] });
  assert.deepEqual(few.body.shares, {});
});

/* ---------------- Title guard: a title the search already finds through another title is removed ---------------- */

test("T1 title guard: equal titles (case, accents, spaces, hyphens) and added titles holding another title as a phrase are removed and named", async () => {
  const sentence = "Developer or veterinary nurse, logistics coördinator, engineer";
  const said = (v, w) => V(v, w);
  const add = (v, w = "Developer") => V(v, w, "added");
  reply({
    criteria: [
      C("titles", [
        said("Developer", "Developer"),
        said("Veterinary Nurse", "veterinary nurse"),
        said("Logistics Coördinator", "logistics coördinator"),
        said("Engineer", "engineer"),
        add("Software Developer"),
        add("Full-Stack  Developer"),
        add("Registered Veterinary Nurse", "veterinary nurse"),
        add("Veterinary-Nurse", "veterinary nurse"),
        add("logistics coordinator", "logistics coördinator"),
        add("Developers"),
        add("Engineering Manager", "engineer"),
        add("Senior Software Developer"),
        add("Backend Engineer", "engineer")
      ])
    ],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const kept = r.body.criteria[0].include.map(v => v.value);
  assert.deepEqual(kept, [
    "Developer",
    "Veterinary Nurse",
    "Logistics Coördinator",
    "Engineer",
    "Developers",
    "Engineering Manager"
  ]);
  assert.deepEqual(why(r, "titles"), [
    ["Software Developer", "found through Developer"],
    ["Full-Stack  Developer", "found through Developer"],
    ["Registered Veterinary Nurse", "found through Veterinary Nurse"],
    ["Veterinary-Nurse", "found through Veterinary Nurse"],
    ["logistics coordinator", "found through Logistics Coördinator"],
    ["Senior Software Developer", "found through Developer"],
    ["Backend Engineer", "found through Engineer"]
  ]);
  assert.equal(r.body.calls, 1, "a removed title started a second call");
});

test("T2 title guard: a said title is never removed for holding another; an equal said title is; removed titles do not count toward the 10", async () => {
  const sentence = "Developer, Software Developer";
  const added = Array.from({ length: 10 }, (_, i) => V(`Programmer ${i + 1}`, "Developer", "added"));
  reply({
    criteria: [
      C("titles", [
        V("Developer", "Developer"),
        V("Software Developer", "Software Developer"),
        V("developer", "Developer"),
        V("Java Developer", "Developer", "added"),
        V("Web Developer", "Developer", "added"),
        ...added
      ])
    ],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence });
  const kept = r.body.criteria[0].include.map(v => v.value);
  assert.deepEqual(kept, ["Developer", "Software Developer", ...added.map(v => v.value)]);
  assert.deepEqual(why(r, "titles"), [
    ["developer", "found through Developer"],
    ["Java Developer", "found through Developer"],
    ["Web Developer", "found through Developer"]
  ]);
});

/* ---------------- Rule 1: an industry or company type the recruiter did not say is never searched ---------------- */

const REVIEW6 =
  process.env.READ_SEARCH_REVIEW6 || path.resolve(HERE, "../../../../../runs/night/prompts/sentence-search/_review6");

test("I1 the review's S09-r2: the added industry Business Consulting and Services becomes a suggestion named 'not said'", {
  skip: existsSync(path.join(REVIEW6, "answers/S09-r2.json")) ? false : `no ${REVIEW6}`
}, async () => {
  const input = JSON.parse(readFileSync(path.join(REVIEW6, "inputs/S09.json"), "utf8"));
  reply(JSON.parse(readFileSync(path.join(REVIEW6, "answers/S09-r2.json"), "utf8")));
  const r = await call(routes, NAME, { sentence: input.sentence });
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  const ind = r.body.criteria.find(c => c.field === "ind").include[0];
  assert.deepEqual([ind.value, ind.origin, ind.sure], ["Business Consulting and Services", "added", false]);
  assert.deepEqual(
    r.body.demoted.filter(d => d.why === "not said"),
    [{ field: "ind", value: "Business Consulting and Services", why: "not said" }]
  );
});

test("I2 a said industry stays searched; an added company type becomes a suggestion; an excluded added value is untouched; no industry: unchanged", async () => {
  const sentence = "Contract manager in construction at a listed company, not public sector";
  reply({
    criteria: [
      C("titles", [V("Contract Manager", "Contract manager")]),
      C(
        "ind",
        [V("Construction", "construction"), V("Civil Engineering", "construction", "added")],
        [V("Government Administration", "not public sector", "added")]
      ),
      C(
        "ctype",
        [V("Public company", "listed company", "added")],
        [V("Government agency", "not public sector", "added")]
      )
    ],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence });
  const ind = crit(r, "ind");
  assert.deepEqual(
    ind.include.map(v => [v.value, v.sure]),
    [
      ["Construction", true],
      ["Civil Engineering", false]
    ]
  );
  assert.equal(ind.exclude[0].sure, true, "an excluded value was changed");
  assert.deepEqual(
    crit(r, "ctype").include.map(v => [v.value, v.sure]),
    [["Public company", false]]
  );
  assert.equal(crit(r, "ctype").exclude[0].sure, true);
  assert.deepEqual(
    r.body.demoted.filter(d => d.why === "not said"),
    [
      { field: "ind", value: "Civil Engineering", why: "not said" },
      { field: "ctype", value: "Public company", why: "not said" }
    ]
  );
  const plain = await ask(SHAPE());
  assert.deepEqual(
    plain.body.demoted.filter(d => d.why === "not said"),
    []
  );
});

test("I3 an added industry no longer counts as a strong handle for the coverage guard (it runs first)", async () => {
  const out = SHAPE();
  out.criteria[0] = C("ind", [V("Construction", "engineering", "added")]);
  const r = await ask(out);
  assert.equal(crit(r, "ind").include[0].sure, false);
  assert.equal(crit(r, "field").include[0].sure, true, "an unsaid industry acted as a handle");
});

/* ---------------- Rule 2: a same-level title in another language stays searched ---------------- */

test("L2 the review's four same-level names in French and Dutch stay searched", async () => {
  for (const [said, added] of [
    ["Junior Payroll Officer", "Gestionnaire paie junior"],
    ["Head of Legal", "Responsable juridique"],
    ["Project Manager", "Chef de projet"],
    ["Sales Director", "Verkoopdirecteur"]
  ]) {
    const { sure } = await titles([said], [[added, true]]);
    assert.equal(sure[added], true, `${added} was demoted next to ${said}`);
  }
});

test("L3 the other same-level names of the review stay searched", async () => {
  for (const [said, added] of [
    ["Head of Legal", "Leiter Rechtsabteilung"],
    ["Project Manager", "Projectleider"],
    ["Head of Procurement", "Responsable des achats"],
    ["Chef de projet", "Project Manager"],
    ["Chef de projet", "Projectleider"],
    ["Chef de projet", "Projectmanager"],
    ["Teamleider logistiek", "Chef d'équipe logistique"],
    ["Teamleider logistiek", "Logistics Team Lead"],
    ["Teamleider logistiek", "Team Leader Logistics"],
    ["Teamleider logistiek", "Teamleader logistiek"],
    ["Hoofd IT", "Responsable informatique"],
    ["Hoofd IT", "Responsable IT"]
  ]) {
    const { sure } = await titles([said], [[added, true]]);
    assert.equal(sure[added], true, `${added} was demoted next to ${said}`);
  }
});

test("L4 a title of another level is still demoted", async () => {
  for (const [said, added] of [
    ["Head of Compliance", "Chief Compliance Officer"],
    ["Head of Legal", "General Counsel"],
    ["IT Director", "IT Manager"],
    ["Marketing Manager", "Marketing Lead"],
    ["Lead UX Designer", "UX designer principal"],
    ["Responsable RH junior", "Junior HR Officer"],
    ["Hoofd IT", "IT Manager"],
    ["Head of Finance", "CFO"]
  ]) {
    const { sure } = await titles([said], [[added, true]]);
    assert.equal(sure[added], false, `${added} stayed sure next to ${said}`);
  }
});

/* The added titles that are not a form of the role go; a role outside the table is unchanged. */
const EMP = {
  concept: "consultant",
  industries: ["management consulting"],
  subroles: ["consulting", "business_analyst", "strategy", "advisor", "project_management"],
  label: "Any consulting job at a consulting firm",
  why: "consultant is a broad role: also searched through consulting firms, whatever the title"
};
test('R5 "worked as a consultant", past or current: the titles criterion carries the employer kind; Business Analyst is no longer added', async () => {
  const sentence =
    "Studied engineering and worked as a consultant in Belgium or France and has 1 to 5 years of experience";
  for (const when of ["any", "past", null]) {
    const tc = {
      field: "titles",
      ...(when ? { when } : {}),
      include: [
        V("Consultant", "consultant"),
        V("Conseiller", "consultant", "added"),
        V("Business Analyst", "consultant", "added"),
        V("Engagement Manager", "consultant", "added")
      ],
      exclude: [],
      range: null
    };
    reply({ criteria: [tc, C("loc", [V("Belgium", "Belgium")])], set_aside: [] });
    const r = await call(routes, NAME, { sentence });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.available, true, JSON.stringify(r.body));
    const t = r.body.criteria.find(c => c.field === "titles");
    assert.deepEqual(t.employer, EMP, `employer for when ${when}`);
    assert.equal(t.when, when || "current");
    assert.deepEqual(
      t.include.map(v => v.value),
      ["Consultant", "Conseiller"],
      `titles for when ${when}`
    );
    for (const v of ["Business Analyst", "Engagement Manager"])
      assert.ok(
        r.body.dropped.some(
          d => d.field === "titles" && d.value === v && d.why === "searched through the employer kind"
        ),
        `${v} named in dropped`
      );
    assert.equal(r.body.reasons[0].why, EMP.why);
    assert.equal(r.body.reasons[0].words, "consultant");
  }
});
test("R5 on a people search that cannot search by the kind of employer, the added titles stay and nothing says it was widened", async () => {
  plantForTests();
  try {
    const added = ["Conseiller", "Business Analyst", "Engagement Manager"];
    const r = await ask(
      {
        criteria: [C("titles", [V("Consultant", "consultant"), ...added.map(t => V(t, "consultant", "added"))])],
        set_aside: []
      },
      "Worked as a consultant"
    );
    const t = crit(r, "titles");
    assert.deepEqual(
      t.include.map(v => v.value),
      ["Consultant", ...added]
    );
    assert.equal(Object.hasOwn(t, "employer"), false);
    assert.deepEqual([r.body.reasons, r.body.dropped], [[], []]);
  } finally {
    byEmployer();
  }
});
test("R5 a role outside the table is unchanged: no employer kind, its added titles stay", async () => {
  reply({
    criteria: [
      C("titles", [V("Contract manager", "Contract manager"), V("Contract Administrator", "Contract manager", "added")])
    ],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence: "Contract manager in Brussels" });
  const t = r.body.criteria.find(c => c.field === "titles");
  assert.equal(Object.hasOwn(t, "employer"), false, JSON.stringify(t));
  assert.deepEqual(
    t.include.map(v => v.value),
    ["Contract manager", "Contract Administrator"]
  );
  assert.equal(r.body.reasons.length, 0);
});
