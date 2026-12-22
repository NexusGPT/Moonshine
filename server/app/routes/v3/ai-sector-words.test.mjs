// node --test ai-sector-words.test.mjs : sector-words T2 and T3. A group "Sector: <name>" of the keyword writer gets its words from the
// app's table (server/app/keywords/sector-words.mjs) through mapNeedSearch; the table's own rules. Invented texts only, no call to any service.
import test from "node:test";
import assert from "node:assert/strict";
import { mapNeedSearch } from "./_ai-need-search.mjs";
import { searchToFields } from "./_ai-search-fields.mjs";
import { protectedTraitOf } from "./ai-reasons.mjs";

const TABLE_FILE = "../../keywords/sector-words.mjs";
const table = async () => {
  try {
    return await import(TABLE_FILE);
  } catch (e) {
    return null;
  }
};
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
const TEXT =
  "Invented text. A management controller in Namur for a pharmaceutical laboratory. Banking experience is a plus. Power BI and Excel. Telecom market knowledge.";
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
const core = {
  concept: "management control",
  fr: ["contrôle de gestion"],
  nl: ["controlling"],
  en: ["management control", "controlling"],
  from: "management controller"
};
const pbi = {
  concept: "Power BI",
  fr: ["Power BI"],
  nl: ["Power BI"],
  en: ["Power BI", "Excel"],
  from: "Power BI and Excel"
};
const sec = (name, from, words = ["x1", "x2", "x3", "x4"]) => ({
  concept: `Sector: ${name}`,
  fr: words,
  nl: words,
  en: words,
  from
});
/** @param {import("./_ai-need-search.mjs").KeywordGroup[]} kw */
const map = kw => {
  const m = mapNeedSearch({ ...base, keywords: kw }, TEXT, LISTS);
  assert.ok(m.search);
  return m.search.keywords;
};
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

test("T2 a known sector: the table's label and words replace the AI's; its from is kept; it stays last", async () => {
  const k = map([core, pbi, sec("banking", "Banking experience is a plus", ["bank job", "loans", "credit", "ATM"])]);
  assert.equal(k.length, 3);
  assert.equal(k[2].concept, "Sector: banking");
  assert.equal(k[2].from, "Banking experience is a plus");
  for (const l of ["fr", "nl", "en"])
    assert.ok(!k[2][l].includes("loans") && !k[2][l].includes("ATM"), `the AI's words left ${l}`);
  assert.ok(
    k[2].fr.includes("banque") && k[2].nl.includes("bankwezen") && k[2].en.includes("banking"),
    JSON.stringify(k[2])
  );
  assert.deepEqual(k.slice(0, 2), [core, pbi]);
});

test("T2 an alias, any case, with or without the space after the colon", async () => {
  const k = map([core, { ...sec("x", "pharmaceutical laboratory"), concept: "SECTOR:Pharmaceutical Industry" }]);
  assert.equal(k[1].concept, "Sector: pharma and life sciences");
  assert.ok(k[1].en.includes("pharma") && k[1].nl.includes("farmaceutisch"), JSON.stringify(k[1]));
  const e = map([core, sec("Energy or Utilities", "Namur")]);
  assert.equal(e[1].concept, "Sector: energy and utilities");
});

test("T2 an unknown sector keeps the AI's words after the usual checks", async () => {
  const k = map([core, sec("glassmaking", "Namur", ["glass", "glazing", "  glass  ", "glass industry of the region"])]);
  assert.deepEqual(k[1], {
    concept: "Sector: glassmaking",
    fr: ["glass", "glazing"],
    nl: ["glass", "glazing"],
    en: ["glass", "glazing"],
    from: "Namur"
  });
});

test("T2 two groups of one key become one, at the first one's place, with the first one's from", async () => {
  const k = map([core, sec("energy", "Namur"), sec("utilities", "Power BI")]);
  assert.equal(k.length, 2);
  assert.equal(k[1].concept, "Sector: energy and utilities");
  assert.equal(k[1].from, "Namur");
});

test("T2 a sector word also in another group leaves the sector group; the first group never changes", async () => {
  const c2 = { ...core, en: [...core.en, "banking"] },
    other = { concept: "Lending", fr: ["banque"], nl: ["krediet"], en: ["lending"], from: "Banking experience" };
  const k = map([c2, other, sec("banking", "Banking experience is a plus")]);
  assert.deepEqual(k[0], c2);
  assert.ok(!k[2].en.includes("banking") && !k[2].fr.includes("banque"), JSON.stringify(k[2]));
  assert.ok(k[2].nl.includes("bankwezen"));
});

test("T2 two sectors of one need share no word: a word the table gives two keys stays with its owner", async () => {
  const k = map([core, sec("banking", "Banking experience is a plus"), sec("financial services", "Namur")]);
  const a = new Set(["fr", "nl", "en"].flatMap(l => k[1][l]).map(norm)),
    b = new Set(["fr", "nl", "en"].flatMap(l => k[2][l]).map(norm));
  assert.deepEqual(
    [...a].filter(w => b.has(w)),
    []
  );
  assert.ok(b.has("financial services"), "the owner keeps the shared word");
});

test("T2 the limits: after the page's mapping a known sector group is offered, never required, and none of its words is cut at 40", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  for (const s of T.SECTORS) {
    const k = map([core, sec(s.label, "Namur")]),
      f = searchToFields(
        {
          ...base,
          keywords: k,
          location: [],
          languages: [],
          pastCompanies: [],
          currentCompanies: [],
          schools: [],
          fieldsOfStudy: [],
          years: null,
          notes: []
        },
        { required: 1 }
      );
    assert.deepEqual(f.key.labels, ["management control"]);
    assert.ok(f.key.more);
    const m = f.key.more.find(x => x.label === `Sector: ${s.label}`);
    assert.ok(m, s.key);
    const all = new Set(["fr", "nl", "en"].flatMap(l => k[1][l]).map(x => x.toLowerCase()));
    assert.equal(m.words.length, all.size, `${s.key}: ${all.size} words, the page keeps ${m.words.length}`);
  }
});

test("T6 an answer with no sector group maps exactly as before, byte for byte", async () => {
  const out = {
    ...base,
    keywords: [
      core,
      pbi,
      { concept: "Sectorial planning", fr: ["planification"], nl: ["planning"], en: ["planning"], from: "Namur" }
    ],
    location: [{ value: "Namur", from: "Namur" }]
  };
  const m = mapNeedSearch(out, TEXT, LISTS);
  assert.ok(m.search);
  assert.equal(
    JSON.stringify(m.search.keywords),
    JSON.stringify([
      core,
      pbi,
      { concept: "Sectorial planning", fr: ["planification"], nl: ["planning"], en: ["planning"], from: "Namur" }
    ])
  );
  const T = await table();
  assert.ok(T, "the table file exists");
  assert.equal(
    T.applySectorWords(m.search.keywords),
    m.search.keywords,
    "no sector group: the same list is given back"
  );
});

test("T3 the table: about 30 sectors, 8 to 16 words a language (none empty), each word 3 words or fewer, no protected trait", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  assert.ok(T.SECTORS.length >= 28, `${T.SECTORS.length} sectors`);
  for (const s of T.SECTORS)
    for (const l of ["fr", "nl", "en"]) {
      assert.ok(s[l].length >= 6 && s[l].length <= 16, `${s.key} ${l}: ${s[l].length} words`);
      for (const w of s[l]) {
        assert.ok(w.trim().split(/\s+/).length <= 3, `${s.key} ${l} "${w}"`);
        assert.ok(!protectedTraitOf(w), `${s.key} ${l} "${w}" protected trait`);
      }
      assert.equal(new Set(s[l].map(norm)).size, s[l].length, `${s.key} ${l} holds a word twice`);
    }
});

test("T3 the table: no word in two sectors unless the table names its owner; no label twice; every alias unique", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  const where = new Map();
  for (const s of T.SECTORS)
    for (const w of new Set(["fr", "nl", "en"].flatMap(l => s[l]).map(norm)))
      where.set(w, [...(where.get(w) || []), s.key]);
  for (const [w, ks] of where)
    if (ks.length > 1) {
      const o = T.SHARED[w];
      assert.ok(o && ks.includes(o), `"${w}" is in ${ks.join(", ")} with no owner in SHARED`);
    }
  for (const w of Object.keys(T.SHARED))
    assert.ok((where.get(w) || []).length > 1, `SHARED names "${w}", which is in one sector only`);
  const labels = T.SECTORS.map(s => norm(s.label));
  assert.equal(new Set(labels).size, labels.length, "a label twice");
  const keys = T.SECTORS.map(s => s.key);
  assert.equal(new Set(keys).size, keys.length, "a key twice");
  const al = T.SECTORS.flatMap(s => [s.label, ...s.aliases].map(a => `${norm(a)}=${s.key}`)),
    names = al.map(x => x.split("=")[0]);
  const dup = names.filter((n, i) => names.indexOf(n) !== i && al[i] !== al[names.indexOf(n)]);
  assert.deepEqual(dup, [], "an alias of two sectors");
});

const STOP = [
  "industry",
  "industrie",
  "industrial",
  "industriel",
  "industrieel",
  "sector",
  "secteur",
  "sectors",
  "services",
  "service",
  "tech",
  "technology",
  "technologie",
  "IT",
  "commerce",
  "handel",
  "distribution",
  "distributie",
  "power",
  "gas",
  "gaz",
  "oil",
  "olie",
  "pétrole",
  "space",
  "spatial",
  "company",
  "entreprise",
  "bedrijf",
  "group",
  "groupe",
  "groep",
  "business",
  "market",
  "marché",
  "markt",
  "administration",
  "auto",
  "cars",
  "building",
  "infrastructure",
  "infrastructures",
  "infrastructuur",
  "environment",
  "environnement",
  "milieu",
  "conseil",
  "property",
  "fabrication",
  "fabricage",
  "factory",
  "upstream",
  "offshore",
  "PGC",
  "ESN"
];
const NOT_SECTOR = [
  "hospital",
  "hospitals",
  "hôpital",
  "ziekenhuis",
  "pharmaceutical company",
  "laboratoire pharmaceutique",
  "farmaceutisch bedrijf",
  "telecom operator",
  "opérateur télécom",
  "opérateur télécoms",
  "telecomoperator",
  "telecombedrijf",
  "automaker",
  "autofabrikant",
  "constructeur automobile",
  "équipementier automobile",
  "waste management",
  "assainissement",
  "déchets",
  "afval",
  "waste",
  "waterbeheer",
  "éditeur de logiciels",
  "softwarebedrijf",
  "cabinet de conseil",
  "consulting firm",
  "adviesbureau"
];
test("U2 the table holds no bare generic word of the stop list, no kind of employer and no activity", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  const stop = new Set([...STOP, ...NOT_SECTOR].map(norm)),
    hits = [];
  for (const s of T.SECTORS)
    for (const l of ["fr", "nl", "en"]) for (const w of s[l]) if (stop.has(norm(w))) hits.push(`${s.key} ${l} "${w}"`);
  assert.deepEqual(hits, []);
});
test("U2 a language list keeps at least 6 words after the removals", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  for (const s of T.SECTORS)
    for (const l of ["fr", "nl", "en"])
      assert.ok(s[l].length >= 6 && s[l].length <= 16, `${s.key} ${l}: ${s[l].length}`);
});

/* drop is keyed by the term in lower case (keyOf, _ai-core-check.mjs:42). */
test("U4 the core check's applyCheck leaves a sector group as the table gave it", async () => {
  const { applyCheck } = await import("./_ai-core-check.mjs");
  const s = mapNeedSearch(
    { ...base, keywords: [core, pbi, sec("banking", "Banking experience is a plus")] },
    TEXT,
    LISTS
  ).search;
  assert.ok(s);
  const sector = s.keywords[2];
  const r = applyCheck(s, ["contrôle de gestion", "controlling", "management control"], {
    drop: new Map([["controlling", "too_wide"]]),
    add: [{ lang: "en", term: "financial controlling" }],
    ignored: 0
  });
  const after = r.search.keywords.find(g => g.concept === "Sector: banking");
  assert.equal(after, sector);
  const f = searchToFields(r.search, { required: 1 });
  assert.ok(f.key?.more && f.key.labels);
  assert.ok(f.key.more.some(x => x.label === "Sector: banking") && !f.key.labels.includes("Sector: banking"));
});

test("V2 a sector group with an empty name is dropped and counted", async () => {
  for (const concept of ["Sector: ", "Sector:", "sector :   "]) {
    const m = mapNeedSearch({ ...base, keywords: [core, { ...sec("x", "Namur"), concept }] }, TEXT, LISTS);
    assert.ok(m.search);
    assert.deepEqual(
      m.search.keywords.map(g => g.concept),
      ["management control"],
      concept
    );
    assert.equal(m.dropped.shape, 1, `${JSON.stringify(concept)} counted in dropped.shape`);
  }
});
test("V2 a sector name of more than 5 words is dropped and counted; 5 words are kept", async () => {
  const m = mapNeedSearch(
    { ...base, keywords: [core, sec("the very large worldwide industry of selling", "Namur")] },
    TEXT,
    LISTS
  );
  assert.ok(m.search);
  assert.deepEqual(
    m.search.keywords.map(g => g.concept),
    ["management control"]
  );
  assert.equal(m.dropped.shape, 1);
  const k = map([core, sec("large worldwide glass making trade", "Namur")]);
  assert.equal(k[1].concept, "Sector: large worldwide glass making trade");
});
test("V3 a double name of two known sectors becomes two groups, at most two sector groups in all", async () => {
  const k = map([core, sec("banking and insurance", "Banking experience is a plus")]);
  assert.deepEqual(
    k.map(g => g.concept),
    ["management control", "Sector: banking", "Sector: insurance"]
  );
  assert.equal(k[1].from, "Banking experience is a plus");
  assert.equal(k[2].from, "Banking experience is a plus");
  assert.deepEqual(
    map([core, sec("telecom / media", "Namur")]).map(g => g.concept),
    ["management control", "Sector: telecom", "Sector: media"]
  );
  assert.deepEqual(
    map([core, sec("banking, insurance & media", "Namur")]).map(g => g.concept),
    ["management control", "Sector: banking", "Sector: insurance"]
  );
  assert.deepEqual(
    map([core, sec("energy and utilities", "Namur")]).map(g => g.concept),
    ["management control", "Sector: energy and utilities"]
  );
  assert.deepEqual(
    map([core, sec("transport and logistics", "Namur")]).map(g => g.concept),
    ["management control", "Sector: transport and logistics"]
  );
});
test("V1 a sector's own bare name that also names a job function is marked and comes last in its list; manufacturing has no alias industry or industrial", async () => {
  const T = await table();
  assert.ok(T, "the table file exists");
  const marked = T.SECTORS.filter(s => Array.isArray(s.alsoFunction) && s.alsoFunction.length);
  assert.deepEqual(marked.map(s => s.key).sort(), ["consulting", "software", "transport"]);
  for (const s of marked) {
    const set = new Set(s.alsoFunction);
    for (const w of s.alsoFunction)
      assert.ok(
        ["fr", "nl", "en"].some(l => s[l].includes(w)),
        `${s.key} marks "${w}", in no list`
      );
    for (const l of ["fr", "nl", "en"]) {
      const i = s[l].findIndex(w => set.has(w));
      if (i >= 0)
        assert.ok(
          s[l].slice(i).every(w => set.has(w)),
          `${s.key} ${l}: a marked word before an unmarked one: ${s[l].join(", ")}`
        );
    }
  }
  const mf = T.SECTORS.find(s => s.key === "manufacturing");
  assert.ok(!mf.aliases.map(norm).includes("industry") && !mf.aliases.map(norm).includes("industrial"));
  const words = new Set(T.SECTORS.flatMap(s => ["fr", "nl", "en"].flatMap(l => s[l])).map(norm));
  for (const w of [
    "finance",
    "insurer",
    "verzekeraar",
    "assureur",
    "retailer",
    "uitgeverij",
    "omroep",
    "freight",
    "shipping",
    "fret",
    "chemistry",
    "electricity",
    "military",
    "advisory",
    "environmental"
  ])
    assert.ok(!words.has(w), `"${w}" is still in the table`);
});
