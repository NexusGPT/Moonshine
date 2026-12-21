// node --test server/app/routes/v3/ai-search-fields.test.mjs : searchToFields (_ai-search-fields.mjs), bar line G7 of
// The input is an invented task answer in the writer's real shape, checked by
// mapNeedSearch first (as the routes do). SEARCH_FIELDS_FILE=<absolute path> tests another copy (a mutant must go red).
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mapNeedSearch } from "./_ai-need-search.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { searchToFields } = await import(
  pathToFileURL(process.env.SEARCH_FIELDS_FILE || path.join(HERE, "_ai-search-fields.mjs")).href
);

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
const SENTENCE =
  "Bid manager in Ghent or Antwerp, tenders and public procurement, Dutch and French, 5 to 10 years, ex Invented Rail, now at Invented Works, studied civil engineering at Invented University";
const ANSWER = {
  plan: "Invented reading.",
  noSearch: false,
  location: [
    { value: "Ghent", from: "in Ghent" },
    { value: "Antwerp", from: "Antwerp" }
  ],
  languages: [
    { value: "Dutch", level: null, from: "Dutch" },
    { value: "French", level: null, from: "French" }
  ],
  keywords: [
    {
      concept: "Tender",
      fr: ["appel d'offres", "Tender"],
      nl: ["aanbesteding", "tender"],
      en: ["tender", "bid"],
      from: "tenders"
    },
    {
      concept: "Public procurement",
      fr: ["marchés publics"],
      nl: ["overheidsopdrachten"],
      en: ["public procurement", "bid"],
      from: "public procurement"
    },
    { concept: "BIM", fr: [], nl: [], en: ["BIM"], from: "Bid manager" }
  ],
  pastCompanies: [{ value: "Invented Rail", from: "ex Invented Rail" }],
  currentCompanies: [{ value: "Invented Works", from: "now at Invented Works" }],
  schools: [{ value: "Invented University", from: "at Invented University" }],
  fieldsOfStudy: [{ value: "Civil engineering", from: "studied civil engineering" }],
  years: { min: 5, max: 10, from: "5 to 10 years" },
  notes: ["Invented note."]
};

test("G7 the writer's answer maps to exactly the criteria map of point 5", () => {
  const m = mapNeedSearch(ANSWER, SENTENCE, LISTS);
  assert.equal(m.fault, null);
  assert.deepEqual(searchToFields(m.search), {
    loc: { inc: ["Ghent", "Antwerp"] },
    lang: { inc: ["Dutch", "French"] },
    key: {
      inc: [
        "appel d'offres",
        "Tender",
        "aanbesteding",
        "bid",
        "marchés publics",
        "overheidsopdrachten",
        "public procurement",
        "BIM"
      ],
      groups: [
        ["appel d'offres", "Tender", "aanbesteding", "bid"],
        ["marchés publics", "overheidsopdrachten", "public procurement", "bid"],
        ["BIM"]
      ],
      labels: ["Tender", "Public procurement", "BIM"]
    },
    pastco: { inc: ["Invented Rail"] },
    comp: { inc: ["Invented Works"] },
    school: { inc: ["Invented University"] },
    field: { inc: ["Civil engineering"] },
    years: { inc: [], range: { min: 5, max: 10 } }
  });
});

test("G7 a null search gives {}; a field with no value is left out; an open range keeps its null end", () => {
  assert.deepEqual(searchToFields(null), {});
  assert.deepEqual(searchToFields(undefined), {});
  const m = mapNeedSearch(
    {
      ...ANSWER,
      location: [],
      languages: [],
      keywords: [],
      pastCompanies: [],
      currentCompanies: [],
      schools: [],
      fieldsOfStudy: [],
      years: { min: 5, max: null, from: "5 to 10 years" }
    },
    SENTENCE,
    LISTS
  );
  assert.deepEqual(searchToFields(m.search), { years: { inc: [], range: { min: 5, max: null } } });
  assert.deepEqual(searchToFields(mapNeedSearch({ ...ANSWER, noSearch: true }, SENTENCE, LISTS).search), {});
});

test("G7 a group with words in one language only keeps its words, in French, Dutch, English order", () => {
  const only = lang =>
    searchToFields({
      ...mapNeedSearch(ANSWER, SENTENCE, LISTS).search,
      keywords: [{ concept: "Rail", fr: [], nl: [], en: [], [lang]: ["spoorweg", "railway"], from: "x" }]
    }).key;
  for (const lang of ["fr", "nl", "en"])
    assert.deepEqual(
      only(lang),
      { inc: ["spoorweg", "railway"], groups: [["spoorweg", "railway"]], labels: ["Rail"] },
      lang
    );
  const order = searchToFields({
    keywords: [{ concept: "Rail", en: ["railway"], nl: ["spoorweg"], fr: ["chemin de fer"] }]
  }).key.groups;
  assert.deepEqual(order, [["chemin de fer", "spoorweg", "railway"]]);
});

const KW = (concept, en) => ({ concept, fr: [], nl: [], en, from: "x" });
const FIVE = {
  keywords: [
    KW("Tender", ["tender", "bid"]),
    KW("Public procurement", ["public procurement"]),
    KW("BIM", ["bim", "revit"]),
    KW("Rail", ["rail", "railway"]),
    KW("Cost control", ["cost control"])
  ]
};

test("G1 five groups with required 1: groups holds group 1, inc its words, more the 4 others with their names, in order", () => {
  assert.deepEqual(searchToFields(FIVE, { required: 1 }).key, {
    inc: ["tender", "bid"],
    groups: [["tender", "bid"]],
    labels: ["Tender"],
    more: [
      { label: "Public procurement", words: ["public procurement"] },
      { label: "BIM", words: ["bim", "revit"] },
      { label: "Rail", words: ["rail", "railway"] },
      { label: "Cost control", words: ["cost control"] }
    ]
  });
});

test("G2 required 3 with 2 groups: both required, no more key", () => {
  const k = searchToFields({ keywords: FIVE.keywords.slice(0, 2) }, { required: 3 }).key;
  assert.deepEqual(k, {
    inc: ["tender", "bid", "public procurement"],
    groups: [["tender", "bid"], ["public procurement"]],
    labels: ["Tender", "Public procurement"]
  });
  assert.ok(!("more" in k));
});

test("G3 no required (or not a whole number of 1 or more): every group required, no more: today's answer", () => {
  const all = {
    inc: ["tender", "bid", "public procurement", "bim", "revit", "rail", "railway", "cost control"],
    groups: [["tender", "bid"], ["public procurement"], ["bim", "revit"], ["rail", "railway"], ["cost control"]],
    labels: ["Tender", "Public procurement", "BIM", "Rail", "Cost control"]
  };
  for (const opt of [undefined, {}, { required: 0 }, { required: 1.5 }, { required: "1" }])
    assert.deepEqual(searchToFields(FIVE, opt).key, all, JSON.stringify(opt));
  assert.deepEqual(searchToFields(FIVE, { required: 5 }).key, all);
});

test("G4 15 offered groups and a group of 60 words: more holds 12, each of 40 words at most; a word over 60 characters is left out", () => {
  const words60 = Array.from({ length: 60 }, (_, i) => `word ${i + 1}`);
  const kws = [
    KW("Core", ["core"]),
    KW("Wide", words60),
    ...Array.from({ length: 14 }, (_, i) => KW(`Offer ${i + 2}`, [`offer ${i + 2}`, "x".repeat(61)]))
  ];
  const k = searchToFields({ keywords: kws }, { required: 1 }).key;
  assert.equal(k.more.length, 12);
  assert.deepEqual(k.more[0], { label: "Wide", words: words60.slice(0, 40) });
  assert.ok(
    k.more.every(g => g.words.length <= 40 && g.words.every(w => w.length <= 60)),
    JSON.stringify(k.more.map(g => g.words.length))
  );
  assert.deepEqual(
    k.more.map(g => g.label).slice(1),
    Array.from({ length: 11 }, (_, i) => `Offer ${i + 2}`)
  );
  assert.deepEqual([k.groups, k.inc], [[["core"]], ["core"]]);
});
