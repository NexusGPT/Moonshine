// node --test ai-formula-stamp.test.mjs : the word rule R2 at POST /api/v3/ai/write-formula, against the FAKE step runner of
// _ai-fake-runner.mjs (the fake step runner; no AI call). A word ending "*" is accepted; with the setting APP_FORMULA_WORD_RULE=r2 every part of every
// returned criterion carries the stamp { match: "r2" } that decide.js reads; without it nothing is stamped. Every text is invented.
// FORMULA_ROUTE_FILE=<absolute path> tests another copy of the route (red first).
import test, { before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFake, useFake, call, envelope } from "./_ai-fake-runner.mjs";
import { loadDecide } from "./_ai-formula.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = "write-formula";
const RULE = "APP_FORMULA_WORD_RULE";
const TEXT = "At least 3 years as a tile layer. Fluent French is required.";
const TILER = {
  type: "must",
  parts: [{ kind: "calc", measure: "years", groups: [{ words: ["tile lay*", "tegelzetter"] }], min: 3 }]
};
const FRENCH = {
  type: "must",
  parts: [
    { kind: "calc", measure: "flag", secs: ["lang"], groups: [{ words: ["french"] }], min: 1 },
    {
      kind: "read",
      key: "fluency",
      secs: ["lang"],
      ask: "How fluent is the French?",
      levels: [
        { s: 0, t: "none" },
        { s: 10, t: "fluent" }
      ],
      min: 5
    }
  ]
};
const P1 = { name: "3 years as a tile layer", source: "At least 3 years as a tile layer", formula: TILER };
const P2 = { name: "Speaks French", source: "Fluent French is required", formula: FRENCH };
const clone = o => JSON.parse(JSON.stringify(o));
const tiler = {
  name: "Sample tiler",
  positions: [{ title: "Tile layer", company: "Example Build", from: 2015, to: 2024, description: "" }]
};

let fake, routes;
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
  delete process.env[RULE];
  fake.seen.length = 0;
  fake.reply = () => ({ status: 200, body: envelope({ proposals: [P1, P2], left_out: [] }) });
});
afterEach(() => {
  delete process.env[RULE];
});

test("a word ending * is accepted and returned as written", async () => {
  const r = await call(routes, NAME, { text: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.failed, []);
  assert.deepEqual(r.body.proposals[0].formula.parts[0].groups[0].words, ["tile lay*", "tegelzetter"]);
});

test("with APP_FORMULA_WORD_RULE=r2 every part of every returned criterion is stamped, the old formula field too; words unchanged", async () => {
  process.env[RULE] = "r2";
  const r = await call(routes, NAME, { text: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.proposals.length, 2);
  for (const p of r.body.proposals)
    for (const pt of p.formula.parts) assert.equal(pt.match, "r2", `${p.name}: a part has no stamp`);
  const strip = f => ({ ...f, parts: f.parts.map(({ match, ...pt }) => pt) });
  assert.deepEqual(strip(r.body.proposals[0].formula), TILER);
  assert.deepEqual(strip(r.body.proposals[1].formula), FRENCH);
  const old = await call(routes, NAME, { sentence: TEXT });
  assert.ok(
    old.body.formula && old.body.formula.parts.every(pt => pt.match === "r2"),
    "the old formula field has no stamp"
  );
});

test("the stamped criterion runs under R2 in decide.js: 'tile lay*' finds 'Tile layer'; unstamped it does not", async () => {
  process.env[RULE] = "r2";
  const r = await call(routes, NAME, { text: TEXT });
  const D = loadDecide();
  assert.equal(D.crit(r.body.proposals[0].formula, tiler, {}).pass, true, "the stamped criterion fails a tile layer");
  process.env[RULE] = "off";
  const plain = await call(routes, NAME, { text: TEXT });
  assert.equal(
    D.crit(plain.body.proposals[0].formula, tiler, {}).pass,
    false,
    "without the stamp '*' must stay text (today's rule)"
  );
});

test("the switch: no setting, or r2, stamps every part; any other value stamps nothing", async () => {
  for (const v of ["old", "r1", "off"]) {
    process.env[RULE] = v;
    const r = await call(routes, NAME, { text: TEXT });
    assert.equal(r.status, 200);
    assert.ok(
      r.body.proposals.every(p => p.formula.parts.every(pt => !("match" in pt))),
      `stamped with ${RULE}=${v}`
    );
  }
  for (const v of [undefined, "", "r2"]) {
    if (v === undefined) delete process.env[RULE];
    else process.env[RULE] = v;
    const r = await call(routes, NAME, { text: TEXT });
    assert.equal(r.status, 200);
    assert.ok(
      r.body.proposals.every(p => p.formula.parts.every(pt => pt.match === "r2")),
      `not stamped with ${RULE}=${v}`
    );
  }
});

test("a * that is not at the end of a word, or a word that is only *, is refused with its path; the good proposal is kept", async () => {
  for (const w of ["*", " * ", "ti*le", "tile **", "*tile"]) {
    const bad = clone(P1);
    bad.formula.parts[0].groups[0].words = [w];
    fake.reply = () => ({ status: 200, body: envelope({ proposals: [bad, P2], left_out: [] }) });
    const r = await call(routes, NAME, { text: TEXT });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(
      r.body.proposals.map(p => p.name),
      [P2.name],
      `word ${JSON.stringify(w)} was kept`
    );
    assert.match(r.body.failed[0].fault, /groups\[0\]\.words\[0\]: a "\*" marks a stem/, `word ${JSON.stringify(w)}`);
  }
});

test("the AI cannot set the stamp itself: a part with match is refused as an unknown field", async () => {
  const sent = clone(P1);
  sent.formula.parts[0].match = "r2";
  fake.reply = () => ({ status: 200, body: envelope({ proposals: [sent], left_out: [] }) });
  const r = await call(routes, NAME, { text: TEXT });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.proposals, []);
  assert.match(r.body.failed[0].fault, /parts\[0\]\.match: unknown field/);
});
