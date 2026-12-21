// node --test ai-formula-acronym.test.mjs : the server adds "the acronym alone" to the word groups of a proposed rule, in code, after
// Pure function acronymsOf / addAcronymWords of _ai-formula.mjs, and its call in POST /api/v3/ai/write-formula against the FAKE
// step runner of _ai-fake-runner.mjs (step write-rule; no AI call). Every text and profile is invented.
import test, { before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, call, envelope } from "./_ai-fake-runner.mjs";
import {
  acronymsOf,
  addAcronymWords,
  trimWordGroups,
  validateProposal,
  loadDecide,
  LIMITS,
  EVERYDAY_WORDS,
  stampFormula
} from "./_ai-formula.mjs";
import { routes } from "./ai-write-formula.mjs";

const clone = o => JSON.parse(JSON.stringify(o));
const flag = groups => ({ type: "must", parts: [{ kind: "calc", measure: "flag", secs: ["exp"], groups }] });
const EV_SOURCE = "EV battery testing experience is required.";

/* ---- A1: which tokens of the source are acronyms ---- */
test("A1 an acronym is a token of 2 to 5 characters, capitals or capitals and digits, starting with a capital", () => {
  assert.deepEqual(acronymsOf(EV_SOURCE), ["EV"]);
  assert.deepEqual(acronymsOf("Expérience des déclarations TVA exigée."), ["TVA"]);
  assert.deepEqual(acronymsOf("Knows BIM, ML, SAP (S4) and Revit."), ["BIM", "ML", "SAP", "S4"]);
  assert.deepEqual(acronymsOf("Battery engineer (EV) with EV tools"), ["EV"], "an acronym twice is listed once");
  assert.deepEqual(
    acronymsOf("A role in ABCDEF, Ev, eV, 4G or ISO9001 work"),
    [],
    "1 or 6+ characters, mixed case or a leading digit are no acronym"
  );
});

test("A1 a text written entirely in capitals has no acronym", () => {
  assert.deepEqual(acronymsOf("EV BATTERY TESTING REQUIRED"), []);
  assert.deepEqual(acronymsOf("SAP"), []);
  assert.deepEqual(acronymsOf("SAP S4"), []);
  assert.deepEqual(acronymsOf(""), []);
  assert.deepEqual(acronymsOf(null), []);
});

/* ---- A2: where the acronym alone is added ---- */
test("A2 the acronym alone is added in lower case right after the first word that holds it", () => {
  const f = flag([{ words: ["battery testing", "ev battery testing", "ev battery test*", "battery test*"] }]);
  const r = addAcronymWords(f, EV_SOURCE);
  assert.deepEqual(r.formula.parts[0].groups[0].words, [
    "battery testing",
    "ev battery testing",
    "ev",
    "ev battery test*",
    "battery test*"
  ]);
  assert.deepEqual(r.added, [{ part: 0, group: 0, word: "ev" }]);
});

test("A2 a whole token as the engine reads it: a hyphen or an accent separates, a longer word does not hold it", () => {
  const f = flag([{ words: ["bim-coördinatie"] }, { words: ["bimetal work", "b.i.m coordination"] }]);
  const r = addAcronymWords(f, "BIM coordination experience is required.");
  assert.deepEqual(r.formula.parts[0].groups[0].words, ["bim-coördinatie", "bim"]);
  assert.deepEqual(
    r.formula.parts[0].groups[1].words,
    ["bimetal work", "b.i.m coordination"],
    "no word of this group holds bim"
  );
  assert.deepEqual(r.added, [{ part: 0, group: 0, word: "bim" }]);
  const tva = addAcronymWords(
    flag([{ words: ["déclarations tva", "vat returns"] }]),
    "Expérience des déclarations TVA exigée."
  );
  assert.deepEqual(tva.formula.parts[0].groups[0].words, ["déclarations tva", "tva", "vat returns"]);
});

test("A2 never a NOT group, never a judged part; every calc part is looked at", () => {
  const read = {
    kind: "read",
    key: "depth",
    secs: ["exp"],
    ask: "How deep is the EV battery testing?",
    levels: [
      { s: 0, t: "none" },
      { s: 10, t: "deep" }
    ]
  };
  const f = {
    type: "must",
    parts: [
      {
        kind: "calc",
        measure: "years",
        groups: [{ words: ["ev battery testing"] }, { words: ["ev intern"], not: true }],
        min: 2
      },
      read,
      { kind: "calc", measure: "flag", secs: ["skills"], groups: [{ words: ["ev diagnostics"] }] }
    ]
  };
  const r = addAcronymWords(f, EV_SOURCE);
  assert.deepEqual(r.formula.parts[0].groups[0].words, ["ev battery testing", "ev"]);
  assert.deepEqual(r.formula.parts[0].groups[1], { words: ["ev intern"], not: true }, "a NOT group changed");
  assert.deepEqual(r.formula.parts[1], read, "a judged part changed");
  assert.deepEqual(r.formula.parts[2].groups[0].words, ["ev diagnostics", "ev"]);
  assert.deepEqual(r.added, [
    { part: 0, group: 0, word: "ev" },
    { part: 2, group: 0, word: "ev" }
  ]);
});

/* ---- A3: what is never done ---- */
test("A3 a group already at the validator's word limit gets nothing; one word below it gets the acronym", () => {
  const filler = n => Array.from({ length: n }, (_, i) => `battery word ${i}`);
  const full = flag([{ words: ["ev battery testing", ...filler(LIMITS.words - 1)] }]);
  const r = addAcronymWords(full, EV_SOURCE);
  assert.equal(r.formula.parts[0].groups[0].words.length, LIMITS.words);
  assert.deepEqual(r.added, []);
  const room = flag([{ words: ["ev battery testing", ...filler(LIMITS.words - 2)] }]);
  const r2 = addAcronymWords(room, EV_SOURCE);
  assert.equal(r2.formula.parts[0].groups[0].words.length, LIMITS.words);
  assert.equal(r2.formula.parts[0].groups[0].words[1], "ev");
});

test("A3 no duplicate, no other word changed, no group without a holder touched, the caller's formula untouched", () => {
  for (const same of ["ev", "EV", " ev ", "=ev"]) {
    const r = addAcronymWords(flag([{ words: ["ev battery testing", same] }]), EV_SOURCE);
    assert.deepEqual(
      r.formula.parts[0].groups[0].words,
      ["ev battery testing", same],
      `a second "ev" next to ${JSON.stringify(same)}`
    );
    assert.deepEqual(r.added, []);
  }
  const f = flag([{ words: ["EV Battery Testing", "Battery Test*"] }, { words: ["electric vehicle"] }]);
  const before = clone(f);
  const r = addAcronymWords(f, EV_SOURCE);
  assert.deepEqual(f, before, "the caller's formula was changed");
  assert.deepEqual(
    r.formula.parts[0].groups[0].words,
    ["EV Battery Testing", "ev", "Battery Test*"],
    "another word was changed"
  );
  assert.deepEqual(r.formula.parts[0].groups[1].words, ["electric vehicle"]);
  assert.deepEqual(
    addAcronymWords(f, "Battery testing experience is required.").added,
    [],
    "a source with no acronym added a word"
  );
});

test("A3 a formula of a wrong shape is returned as it came, for the validator to refuse", () => {
  for (const f of [
    null,
    "x",
    { type: "must" },
    { type: "must", parts: [null, { kind: "calc", groups: [null, { words: "ev x" }] }] }
  ]) {
    const r = addAcronymWords(f, EV_SOURCE);
    assert.deepEqual(r.formula, f);
    assert.deepEqual(r.added, []);
  }
});

/* ---- A8: an acronym that is also an everyday word is never added alone ---- */
test("A8 'IT security is required' with a group holding 'it security' adds nothing", () => {
  const f = flag([{ words: ["it security", "cyber security"] }]);
  const r = addAcronymWords(f, "IT security is required.");
  assert.deepEqual(r.formula.parts[0].groups[0].words, ["it security", "cyber security"]);
  assert.deepEqual(r.added, []);
});

test("A8 'AI engineer' adds nothing", () => {
  const f = flag([{ words: ["ai engineer", "machine learning engineer"] }]);
  const r = addAcronymWords(f, "Experience as an AI engineer is required.");
  assert.deepEqual(r.formula.parts[0].groups[0].words, ["ai engineer", "machine learning engineer"]);
  assert.deepEqual(r.added, []);
});

test("A8 real acronyms are still added: ev, tva, ml, bim, sap; an everyday acronym next to one is skipped alone", () => {
  for (const [source, word] of [
    [EV_SOURCE, "ev"],
    ["Expérience des déclarations TVA exigée.", "tva"],
    ["ML model deployment is required.", "ml"],
    ["BIM coordination is required.", "bim"],
    ["SAP finance experience is required.", "sap"]
  ]) {
    const r = addAcronymWords(flag([{ words: [`${word} work`] }]), source);
    assert.deepEqual(r.added, [{ part: 0, group: 0, word }], source);
  }
  const both = addAcronymWords(flag([{ words: ["it sap support"] }]), "IT and SAP support is required.");
  assert.deepEqual(both.formula.parts[0].groups[0].words, ["it sap support", "sap"]);
});

test("A8 the everyday-word list holds lower-case words of 2 to 4 letters", () => {
  assert.ok(EVERYDAY_WORDS.size >= 70, `only ${EVERYDAY_WORDS.size} words`);
  for (const w of EVERYDAY_WORDS) assert.match(w, /^[a-z]{2,4}$/, `"${w}"`);
  for (const w of ["it", "ai", "et", "je", "op", "het", "uit"]) assert.ok(EVERYDAY_WORDS.has(w), `"${w}" missing`);
  for (const w of ["ev", "tva", "ml", "bim", "sap", "s4"])
    assert.ok(!EVERYDAY_WORDS.has(w), `"${w}" is an acronym, not an everyday word`);
});

/* ---- A5 at the validator: the run by decide.js sees the added word ---- */
test("A5 validateProposal with addAcronyms runs decide.js on the formula that holds the added word", () => {
  const seen = [];
  const decide = {
    crit: f => {
      seen.push(clone(f));
      return { pass: true };
    }
  };
  const out = {
    proposals: [{ name: "EV battery testing", source: EV_SOURCE, formula: flag([{ words: ["ev battery testing"] }]) }],
    left_out: []
  };
  const v = validateProposal(out, { text: EV_SOURCE, decide, addAcronyms: true });
  assert.equal(v.ok, true);
  assert.deepEqual(v.proposals[0].formula.parts[0].groups[0].words, ["ev battery testing", "ev"]);
  assert.deepEqual(v.proposals[0].added_words, [{ part: 0, group: 0, word: "ev" }]);
  assert.ok(
    seen.length > 0 && seen.every(f => f.parts[0].groups[0].words.includes("ev")),
    "decide.js ran a formula without the added word"
  );
  const plain = validateProposal(out, { text: EV_SOURCE, decide });
  assert.deepEqual(
    plain.proposals[0].formula.parts[0].groups[0].words,
    ["ev battery testing"],
    "without the option nothing is added"
  );
  assert.ok(!("added_words" in plain.proposals[0]));
});

/* ---- A4 + A5 at the route ---- */
const NAME = "write-formula";
const RULE = "APP_FORMULA_WORD_RULE";
const TEXT = "EV battery testing experience is required. Fluent French is required.";
const EV = {
  name: "EV battery testing",
  source: "EV battery testing experience is required",
  formula: flag([{ words: ["ev battery testing", "battery test*"] }])
};
const FR = {
  name: "Speaks French",
  source: "Fluent French is required",
  formula: { type: "must", parts: [{ kind: "calc", measure: "flag", secs: ["lang"], groups: [{ words: ["french"] }] }] }
};
const person = title => ({
  name: "Sample",
  positions: [{ title, company: "Example Co", from: 2019, to: 2024, description: "" }]
});

let fake;
before(async () => {
  fake = await startFake();
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  delete process.env[RULE];
  fake.seen.length = 0;
  fake.reply = () => ({ status: 200, body: envelope({ proposals: [EV, FR], left_out: [] }) });
});
afterEach(() => {
  delete process.env[RULE];
});

test("A4 each proposal says what was added: added_words, an empty list when nothing was added", async () => {
  const r = await call(routes, NAME, { text: TEXT });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(
    r.body.proposals.map(p => p.added_words),
    [[{ part: 0, group: 0, word: "ev" }], []]
  );
});

test("A5 the stamped formula and ran include the added word: 'EV technician' passes, 'Event technician' fails", async () => {
  const r = await call(routes, NAME, { text: TEXT });
  const p = r.body.proposals[0];
  assert.equal(p.ran, true);
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["ev battery testing", "ev", "battery test*"]);
  assert.equal(p.formula.parts[0].match, "r2");
  const D = loadDecide();
  assert.equal(D.crit(p.formula, person("EV technician"), {}).pass, true, "EV technician fails the returned rule");
  assert.equal(D.crit(p.formula, person("Battery engineer (EV)"), {}).pass, true);
  assert.equal(
    D.crit(p.formula, person("Event technician"), {}).pass,
    false,
    "Event technician passes the returned rule"
  );
  const old = await call(routes, NAME, { sentence: TEXT });
  assert.deepEqual(
    old.body.formula.parts[0].groups[0].words,
    ["ev battery testing", "ev", "battery test*"],
    "the old formula field lacks the added word"
  );
});

/* ---- A9: a word group over the validator's limit is cut to the limit by the server, never refused ---- */
const many = (n, stem = "law word") => Array.from({ length: n }, (_, i) => `${stem} ${i}`);
const LAW = "A master's degree in law";

test("A9 a group over the limit is cut to its first LIMITS.words words, in order; the cut words are named", () => {
  const words = many(LIMITS.words + 3);
  const r = trimWordGroups(flag([{ words }, { words: ["droit"] }]), LAW);
  assert.deepEqual(r.formula.parts[0].groups[0].words, words.slice(0, LIMITS.words));
  assert.deepEqual(r.formula.parts[0].groups[1].words, ["droit"]);
  assert.deepEqual(r.trimmed, [{ part: 0, group: 0, words: words.slice(LIMITS.words) }]);
  const at = flag([{ words: many(LIMITS.words) }]);
  assert.deepEqual(trimWordGroups(at, LAW), { formula: at, trimmed: [] }, "a group at the limit was changed");
});

test("A9 a NOT group is cut too; a judged part is never touched; the caller's formula is untouched", () => {
  const read = {
    kind: "read",
    key: "depth",
    secs: ["edu"],
    ask: "How deep?",
    levels: [
      { s: 0, t: "none" },
      { s: 10, t: "deep" }
    ]
  };
  const f = {
    type: "must",
    parts: [
      {
        kind: "calc",
        measure: "years",
        groups: [{ words: ["law"] }, { words: many(LIMITS.words + 1, "intern"), not: true }],
        join: "and",
        min: 2
      },
      read
    ]
  };
  const before = clone(f);
  const r = trimWordGroups(f, LAW);
  assert.deepEqual(f, before, "the caller's formula was changed");
  assert.equal(r.formula.parts[0].groups[1].words.length, LIMITS.words);
  assert.equal(r.formula.parts[0].groups[1].not, true);
  assert.deepEqual(r.formula.parts[1], read);
  assert.deepEqual(r.trimmed, [{ part: 0, group: 1, words: [`intern ${LIMITS.words}`] }]);
});

test("A9 duplicates after the engine's folding are removed first, before counting, and are not listed as cut", () => {
  const words = ["diplôme", "Diplome", " diplome ", ...many(LIMITS.words - 1)];
  const r = trimWordGroups(flag([{ words }]), LAW);
  assert.deepEqual(r.formula.parts[0].groups[0].words, ["diplôme", ...many(LIMITS.words - 1)]);
  assert.deepEqual(r.trimmed, [], "a duplicate was listed as cut");
  const over = trimWordGroups(flag([{ words: ["master", "MASTER", ...many(LIMITS.words + 1)] }]), LAW);
  assert.deepEqual(over.formula.parts[0].groups[0].words, ["master", ...many(LIMITS.words - 1)]);
  assert.deepEqual(over.trimmed, [{ part: 0, group: 0, words: many(LIMITS.words + 1).slice(LIMITS.words - 1) }]);
});

test("A9 room is kept for the acronym: the cut group holds 'ev battery testing' and not 'ev', so it is cut to the limit minus one and 'ev' is added", () => {
  const words = ["ev battery testing", ...many(LIMITS.words + 2, "battery word")];
  const r = trimWordGroups(flag([{ words }]), EV_SOURCE);
  assert.equal(r.formula.parts[0].groups[0].words.length, LIMITS.words - 1);
  assert.deepEqual(r.trimmed[0].words, words.slice(LIMITS.words - 1));
  const a = addAcronymWords(r.formula, EV_SOURCE);
  assert.equal(a.formula.parts[0].groups[0].words.length, LIMITS.words);
  assert.equal(a.formula.parts[0].groups[0].words[1], "ev");
  const alone = ["ev battery testing", "ev", ...many(LIMITS.words + 2, "battery word")];
  assert.equal(
    trimWordGroups(flag([{ words: alone }]), EV_SOURCE).formula.parts[0].groups[0].words.length,
    LIMITS.words,
    "room kept though 'ev' is there"
  );
  const it = ["it security", ...many(LIMITS.words + 2, "security word")];
  assert.equal(
    trimWordGroups(flag([{ words: it }]), "IT security is required.").formula.parts[0].groups[0].words.length,
    LIMITS.words,
    "room kept for an everyday word"
  );
});

test("A9 at the validator: a 15-word group is kept cut, not refused; trimmed_words and added_words are named; another fault is still refused with its path", () => {
  const seen = [];
  const decide = {
    crit: f => {
      seen.push(clone(f));
      return { pass: true };
    }
  };
  const long = ["ev battery testing", ...many(14, "battery word")];
  const out = { proposals: [{ name: "EV", source: EV_SOURCE, formula: flag([{ words: long }]) }], left_out: [] };
  const v = validateProposal(out, { text: EV_SOURCE, decide, addAcronyms: true, trimWords: true });
  assert.equal(v.ok, true);
  assert.deepEqual(v.failed, []);
  assert.equal(v.proposals[0].formula.parts[0].groups[0].words.length, LIMITS.words);
  assert.deepEqual(v.proposals[0].trimmed_words, [{ part: 0, group: 0, words: long.slice(LIMITS.words - 1) }]);
  assert.deepEqual(v.proposals[0].added_words, [{ part: 0, group: 0, word: "ev" }]);
  assert.ok(
    seen.length && seen.every(f => f.parts[0].groups[0].words.length === LIMITS.words),
    "decide.js ran a formula that was not cut"
  );
  const without = validateProposal(out, { text: EV_SOURCE, decide, addAcronyms: true });
  assert.match(
    without.failed[0].fault,
    /groups\[0\]\.words: at most 12 words/,
    "without the option the group is still refused"
  );
  const bad = clone(out);
  bad.proposals[0].formula.parts[0].measure = "salary";
  assert.match(
    validateProposal(bad, { text: EV_SOURCE, decide, trimWords: true }).failed[0].fault,
    /formula\.parts\[0\]\.measure/
  );
  const none = validateProposal(
    { proposals: [{ name: "Law", source: LAW, formula: flag([{ words: ["law"] }]) }], left_out: [] },
    { text: LAW, decide, trimWords: true }
  );
  assert.deepEqual(none.proposals[0].trimmed_words, []);
});

test("A9 route: the answer carries trimmed_words per proposal; the cut proposal is kept and runs", async () => {
  const words = [
    "master's degree",
    "master",
    "masters",
    "msc",
    "m.sc",
    "mba",
    "m.b.a",
    "ma",
    "m.a",
    "ll.m",
    "llm",
    "master of laws",
    "master of science",
    "master en droit",
    "master in de rechten"
  ];
  const MASTER = {
    name: "Master in law",
    source: LAW,
    formula: {
      type: "nice",
      parts: [
        {
          kind: "calc",
          measure: "flag",
          secs: ["edu"],
          groups: [{ words }, { words: ["law", "rechten"] }],
          join: "and",
          steps: [{ at: 1, s: 10 }]
        }
      ]
    }
  };
  fake.reply = () => ({ status: 200, body: envelope({ proposals: [MASTER, FR], left_out: [] }) });
  const r = await call(routes, NAME, { text: `${LAW}. Fluent French is required.` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.failed, []);
  assert.deepEqual(
    r.body.proposals.map(p => p.trimmed_words),
    [[{ part: 0, group: 0, words: words.slice(LIMITS.words) }], []]
  );
  assert.equal(r.body.proposals[0].ran, true);
  const D = loadDecide();
  const llm = { name: "Sample", education: [{ degree: "LL.M.", field: "Rechten" }] };
  assert.equal(D.crit(r.body.proposals[0].formula, llm, {}).score, 10, "the cut rule lost LL.M.");
});

const PRAC = "PRINCE2 Practitioner certification is required";
const lvl = (formula, source) =>
  validateProposal(
    { proposals: [{ name: "Rule", source, formula }], left_out: [] },
    { text: source, decide: null, addAcronyms: true, trimWords: true, removeLevelled: true }
  ).proposals[0];

test("A10 (a) a lone 'prince2' is removed when the source says 'PRINCE2 Practitioner'; removed_words names it; nothing added", () => {
  const p = lvl(flag([{ words: ["prince2 practitioner", "prince2"] }]), PRAC);
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["prince2 practitioner"]);
  assert.deepEqual(p.removed_words, [{ part: 0, group: 0, word: "prince2" }]);
  assert.deepEqual(p.added_words, []);
});

test("A10 (b) the same source with ['prince2 practitioner'] adds nothing; (b') 'ITIL Expert' adds no lone 'itil'", () => {
  const p = lvl(flag([{ words: ["prince2 practitioner"] }]), PRAC);
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["prince2 practitioner"]);
  assert.deepEqual([p.added_words, p.removed_words], [[], []]);
  const itil = lvl(flag([{ words: ["itil expert", "itil v4 expert"] }]), "ITIL Expert certification is required");
  assert.deepEqual(
    itil.formula.parts[0].groups[0].words,
    ["itil expert", "itil v4 expert"],
    "a lone itil was added after a level"
  );
  assert.deepEqual(itil.added_words, []);
});

test("A10 (c) 'ISTQB Advanced Level' with ['istqb'] only: the group is never emptied, nothing reported", () => {
  const p = lvl(flag([{ words: ["istqb"] }]), "ISTQB Advanced Level");
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["istqb"]);
  assert.deepEqual([p.added_words, p.removed_words], [[], []]);
});

test("A10 (d) no level in the source: 'prince2' kept as today, 'itil' added as today", () => {
  const p = lvl(flag([{ words: ["prince2 certification", "prince2"] }]), "PRINCE2 is required");
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["prince2 certification", "prince2"]);
  assert.deepEqual(p.removed_words, []);
  const itil = lvl(flag([{ words: ["itil v4"] }]), "ITIL is required");
  assert.deepEqual(itil.formula.parts[0].groups[0].words, ["itil v4", "itil"]);
  assert.deepEqual(itil.added_words, [{ part: 0, group: 0, word: "itil" }]);
});

test("A10 (e) two proposals of one text are each judged on their own source", () => {
  const text = "PRINCE2 Practitioner required; ITIL is a plus";
  const out = {
    proposals: [
      {
        name: "PRINCE2",
        source: "PRINCE2 Practitioner required",
        formula: flag([{ words: ["prince2 practitioner", "prince2"] }])
      },
      {
        name: "ITIL",
        source: "ITIL is a plus",
        formula: {
          type: "nice",
          parts: [
            {
              kind: "calc",
              measure: "flag",
              secs: ["skills"],
              groups: [{ words: ["itil v4", "itil"] }],
              steps: [{ at: 1, s: 10 }]
            }
          ]
        }
      }
    ],
    left_out: []
  };
  const v = validateProposal(out, { text, decide: null, addAcronyms: true, trimWords: true, removeLevelled: true });
  assert.deepEqual(v.proposals[0].formula.parts[0].groups[0].words, ["prince2 practitioner"]);
  assert.deepEqual(v.proposals[0].removed_words, [{ part: 0, group: 0, word: "prince2" }]);
  assert.deepEqual(v.proposals[1].formula.parts[0].groups[0].words, ["itil v4", "itil"]);
  assert.deepEqual(v.proposals[1].removed_words, []);
});

test("A10 (g) the level may be the second word after the acronym, or a form 'level <n>' / '<colour> belt'; a NOT group and a read part stay", () => {
  assert.deepEqual(
    lvl(flag([{ words: ["prince2 agile practitioner", "prince2"] }]), "PRINCE2 Agile Practitioner is required")
      .removed_words,
    [{ part: 0, group: 0, word: "prince2" }]
  );
  assert.deepEqual(
    lvl(flag([{ words: ["sap level 3", "sap"] }]), "SAP level 3 certification is required").removed_words,
    [{ part: 0, group: 0, word: "sap" }]
  );
  assert.deepEqual(lvl(flag([{ words: ["lss green belt", "lss"] }]), "LSS Green Belt is required").removed_words, [
    { part: 0, group: 0, word: "lss" }
  ]);
  assert.deepEqual(
    lvl(flag([{ words: ["prince2 for projects", "prince2"] }]), "PRINCE2 for large projects, Practitioner level")
      .removed_words,
    [],
    "a level three words away counted"
  );
  const read = {
    kind: "read",
    key: "depth",
    secs: ["exp"],
    ask: "How deep is the PRINCE2 use?",
    levels: [
      { s: 0, t: "none" },
      { s: 10, t: "deep" }
    ]
  };
  const f = {
    type: "must",
    parts: [
      {
        kind: "calc",
        measure: "flag",
        secs: ["exp"],
        groups: [{ words: ["prince2 practitioner"] }, { words: ["prince2 foundation", "prince2"], not: true }]
      },
      read
    ]
  };
  const p = lvl(f, PRAC);
  assert.deepEqual(
    p.formula.parts[0].groups[1],
    { words: ["prince2 foundation", "prince2"], not: true },
    "a NOT group changed"
  );
  assert.deepEqual(p.formula.parts[1], read);
  assert.deepEqual(p.removed_words, []);
});

test("A10 (f) the route answer carries removed_words; the rule runs, accepts 'PRINCE2 Practitioner certified', rejects 'PRINCE2 Foundation'", async () => {
  const P = {
    name: "PRINCE2 Practitioner",
    source: "PRINCE2 Practitioner certification is required",
    formula: flag([{ words: ["prince2 practitioner", "prince2"] }])
  };
  const text = `${PRAC}. Fluent French is required.`;
  fake.reply = () => ({ status: 200, body: envelope({ proposals: [P, FR], left_out: [] }) });
  const r = await call(routes, NAME, { text });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(
    r.body.proposals.map(p => p.removed_words),
    [[{ part: 0, group: 0, word: "prince2" }], []]
  );
  assert.equal(r.body.proposals[0].ran, true);
  const D = loadDecide();
  assert.equal(D.crit(r.body.proposals[0].formula, person("PRINCE2 Practitioner certified"), {}).pass, true);
  assert.equal(
    D.crit(r.body.proposals[0].formula, person("PRINCE2 Foundation"), {}).pass,
    false,
    "PRINCE2 Foundation passes a Practitioner rule"
  );
});

/* ---- A10b: the lone code stays when another positive group of the same part, joined by "and" (decide.js reads part.join:
   "or" means any group, anything else means every group), carries the level the source names after that code ---- */
const twoGroups = (g1, g2, join) => ({
  type: "must",
  parts: [
    { kind: "calc", measure: "flag", secs: ["exp"], groups: [{ words: g1 }, { words: g2 }], ...(join ? { join } : {}) }
  ]
});

test("A10b (h) code group + level group joined by 'and': unchanged, nothing reported; accepts 'PRINCE2® Foundation & Practitioner', rejects 'PRINCE2 Foundation'", () => {
  for (const join of ["and", undefined]) {
    const p = lvl(twoGroups(["prince2", "prince 2"], ["practitioner"], join), PRAC);
    assert.deepEqual(
      p.formula.parts[0].groups.map(g => g.words),
      [["prince2", "prince 2"], ["practitioner"]],
      `join ${join}`
    );
    assert.deepEqual([p.removed_words, p.added_words], [[], []]);
    const f = stampFormula(p.formula),
      D = loadDecide();
    assert.equal(
      D.crit(f, person("PRINCE2® Foundation & Practitioner"), {}).pass,
      true,
      "the reviewer's accepted profile fails"
    );
    assert.equal(D.crit(f, person("PRINCE2 Practitioner certified"), {}).pass, true);
    assert.equal(D.crit(f, person("PRINCE2 Foundation"), {}).pass, false, "PRINCE2 Foundation passes");
  }
});

test("A10b (i) the same two groups joined by 'or': the lone code is removed as in A10", () => {
  const p = lvl(twoGroups(["prince2", "prince 2"], ["practitioner"], "or"), PRAC);
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["prince 2"]);
  assert.deepEqual(p.removed_words, [{ part: 0, group: 0, word: "prince2" }]);
});

test("A10b (j) the other 'and' group carries no level: 'prince2' removed as in A10", () => {
  const p = lvl(twoGroups(["prince2 practitioner", "prince2"], ["project management"], "and"), PRAC);
  assert.deepEqual(p.formula.parts[0].groups[0].words, ["prince2 practitioner"]);
  assert.deepEqual(p.removed_words, [{ part: 0, group: 0, word: "prince2" }]);
});

test("A10b (k) the lead's example: level group ['practitioner', 'praticien'] protects the code; a NOT group with the level does not", () => {
  const p = lvl(twoGroups(["prince2", "prince 2"], ["practitioner", "praticien"], "and"), PRAC);
  assert.deepEqual(p.removed_words, []);
  const f = {
    type: "must",
    parts: [
      {
        kind: "calc",
        measure: "flag",
        secs: ["exp"],
        groups: [{ words: ["prince2", "prince 2"] }, { words: ["practitioner"], not: true }]
      }
    ]
  };
  assert.deepEqual(
    lvl(f, PRAC).removed_words,
    [{ part: 0, group: 0, word: "prince2" }],
    "a NOT group protected the code"
  );
  const other = lvl(twoGroups(["prince2", "prince 2"], ["foundation"], "and"), PRAC);
  assert.deepEqual(
    other.removed_words,
    [{ part: 0, group: 0, word: "prince2" }],
    "a level the source does not name protected the code"
  );
});
