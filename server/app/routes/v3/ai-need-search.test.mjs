// node --test ai-need-search.test.mjs : the pure checks of _ai-need-search.mjs (the search of read-need). Invented texts only.
import test from "node:test";
import assert from "node:assert/strict";
import { mapNeedSearch, shapeFault, loose, KEYWORD_MAX_WORDS } from "./_ai-need-search.mjs";

const LISTS = {
  languages: ["English", "Dutch", "French"],
  levels: [
    "Elementary proficiency",
    "Limited working proficiency",
    "Professional working proficiency",
    "Full professional proficiency",
    "Native or bilingual proficiency"
  ]
};
const TEXT = "Ingénieur  data à Namur.\nAu moins 4 ans sur Databricks. Néerlandais courant.";
const base = {
  plan: "x",
  noSearch: false,
  location: [],
  languages: [],
  keywords: [],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: null,
  notes: []
};

/** A value as the AI's answer arrives: JSON, whatever its shape. @param {unknown} o */
const wire = o => JSON.parse(JSON.stringify(o));

test("the word limit of a keyword term is 3", () => assert.equal(KEYWORD_MAX_WORDS, 3));

test("a from is compared without case and without runs of spaces, never without accents", () => {
  assert.equal(loose("  INGÉNIEUR   Data\nà  namur "), "ingénieur data à namur");
  const m = mapNeedSearch(
    {
      ...base,
      location: [
        { value: "Namur", from: "INGÉNIEUR DATA à namur" },
        { value: "Namur", from: "Ingenieur data a Namur" }
      ]
    },
    TEXT,
    LISTS
  );
  assert.ok(m.search);
  assert.deepEqual(m.search.location, [{ value: "Namur", from: "INGÉNIEUR DATA à namur" }]);
  assert.equal(m.dropped.from, 1);
});

test("the declared form: a wrong top level is a fault and no search", () => {
  assert.equal(shapeFault(null), "the answer is not an object");
  assert.equal(shapeFault({ ...base, noSearch: "no" }), "noSearch is not true or false");
  assert.equal(shapeFault({ ...base, notes: null }), "notes is not a list");
  assert.equal(shapeFault({ ...base, years: 4 }), "years is neither an object nor null");
  assert.equal(mapNeedSearch(wire({ ...base, schools: {} }), TEXT, LISTS).search, null);
});

test("years: kept as stated; a range upside down, two nulls or a broken number gives null", () => {
  /** @param {{ min: number | null, max: number | null, from: string }} years */
  const y = years => {
    const m = mapNeedSearch({ ...base, years }, TEXT, LISTS);
    assert.ok(m.search);
    return m.search.years;
  };
  assert.deepEqual(y({ min: 4, max: null, from: "Au moins 4 ans" }), { min: 4, max: null, from: "Au moins 4 ans" });
  assert.equal(y({ min: 6, max: 4, from: "Au moins 4 ans" }), null);
  assert.equal(y({ min: null, max: null, from: "Au moins 4 ans" }), null);
  assert.equal(y({ min: 4.5, max: null, from: "Au moins 4 ans" }), null);
});

test("keyword terms: spaces made single, doubles removed, a missing language list stays an empty list", () => {
  const m = mapNeedSearch(
    wire({
      ...base,
      keywords: [
        { concept: "Databricks", fr: ["Databricks", " Databricks "], nl: ["Azure  Databricks"], from: "Databricks" }
      ]
    }),
    TEXT,
    LISTS
  );
  assert.ok(m.search);
  assert.deepEqual(m.search.keywords, [
    { concept: "Databricks", fr: ["Databricks"], nl: ["Azure Databricks"], en: [], from: "Databricks" }
  ]);
});
