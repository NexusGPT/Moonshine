/* Invented needs, places and counts only. The place of a people search that names none, and the run's "why so few, why nobody":
   words.ts reads the settings' default place from the boot answer; screen-searches.ts builds the search's request body (window.O01PDL.body:
   its list of places and its place field) and says what the connector's checks left out (window.O01RUNWHY); screen-searches-crit.ts
   draws the "default" chip. The body, the field and the chip read one decision.
   Run: node --test public/app/ui/search-place.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const run = (ctx, f) => vm.runInContext(scriptOf(path.join(HERE, f)), ctx);
/* the three page files in a context whose window holds the few parts they read at a load; X: the store's needs and searches; lists: the
   people search's lists (lists.ts), when a test names them */
/** @returns the window: the globals the page files set are read as the platform gives them */
function page({
  defaultPlace,
  needs = [],
  searches = [],
  lists,
  wizard = false,
  asked = [],
  picker = false,
  off = []
}: {
  defaultPlace?: unknown;
  needs?: object[];
  searches?: object[];
  lists?: object;
  wizard?: boolean;
  asked?: unknown[];
  picker?: boolean;
  /** the parts that are not connected */
  off?: string[];
} = {}): { [global: string]: ReturnType<typeof JSON.parse> } {
  const X = { needs, searches, groups: [] };
  const win = {
    APPBOOT: { app: { words: {}, brand: {}, ...(defaultPlace != null ? { search: { defaultPlace } } : {}) } },
    O01: () => X,
    APP: { P: [] },
    O01SRC: { groups: () => [] },
    notReady: (kind: string) => off.includes(kind),
    ...(lists ? { O01LISTS: lists } : {})
  };
  const ctx = vm.createContext({
    window: win,
    document: { addEventListener() {}, querySelector: () => null },
    location: { search: "" },
    URLSearchParams,
    sessionStorage: { getItem: () => "", setItem() {} },
    localStorage: { getItem: () => null, setItem() {} },
    console,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    fetch: async (u, init) => {
      asked.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ total: null, unknown: true }) };
    }
  });
  /* picker: the page's own place list (lists.ts) and the place picker with its names (li-places.ts, place-pick.ts), as the app loads them */
  for (const f of [
    ...(picker ? ["lists.ts", "li-places.ts", "place-pick.ts"] : []),
    "words.ts",
    "screen-searches-crit.ts",
    "screen-searches.ts",
    ...(wizard ? ["screen-newneed.ts"] : [])
  ])
    run(ctx, f);
  return win;
}
const cr = (id, inc, exc: string[] = []) => ({ id, inc, exc, range: null });
const crit = (o = {}) => Object.entries(o).map(([id, inc]) => cr(id, inc));
/* the request body as it goes to the server: serialized */
const sent = (w, S) => JSON.stringify(w.O01PDL.bodyOf(S));
const placesOf = (w, S) => {
  const b = JSON.parse(sent(w, S)).criteria;
  return { locations: b.locations, loc: b.fields.loc ?? null };
};
const K = { esc: s => String(s).replace(/</g, "&lt;"), ic: n => `<i data-ic="${n}"></i>` };
const X0 = { groups: [] };
const chipOf = (w, S) =>
  (w.O01SRL.line(K, X0, S, {}).match(/data-cl="loc"[^>]*>[^]*?([^<>]+) <small class="o01sk-dflt">default/) || [])[1] ??
  null;

test("no place set, no need place and no default place: the request sends no location in either form (it looks everywhere), and no chip", () => {
  const w = page(),
    S = { crit: crit({ titles: ["Planner"] }) };
  assert.equal(w.APPSEARCH.defaultPlace, "");
  assert.equal(
    sent(w, S),
    JSON.stringify({
      criteria: {
        titles: ["Planner"],
        skills: [],
        locations: [],
        companies: [],
        languages: [],
        industries: [],
        keywords: [],
        yearsMin: null,
        fields: { titles: { inc: ["Planner"], exc: [], range: null } }
      }
    })
  );
  assert.deepEqual(
    placesOf(page({ needs: [{ need: "Invented need" }], searches: [{ need: 0 }] }), { ...S, at: 0 }),
    { locations: [], loc: null },
    "a need with no place adds none"
  );
  assert.equal(chipOf(w, S), null);
});

test("the need's own place, else the settings' default place, in both forms of the request; the search's own place wins", () => {
  const needs = [{ need: "Invented planner", place: "Ghent" }, { need: "Invented bid manager" }],
    searches = [{ need: 0 }, { need: 1 }];
  const w = page({ defaultPlace: " Portugal ", needs, searches }),
    S = o => ({ crit: crit({ titles: ["Planner"] }), ...o });
  assert.equal(w.APPSEARCH.defaultPlace, "Portugal");
  assert.deepEqual(
    placesOf(w, S({ at: 0 })),
    { locations: ["Ghent"], loc: { inc: ["Ghent"], exc: [], range: null } },
    "the need's place"
  );
  assert.deepEqual(
    placesOf(w, S({ at: 1 })),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: [], range: null } },
    "a need with no place: the settings' default"
  );
  assert.deepEqual(
    placesOf(w, S({})),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: [], range: null } },
    "a search of no need: the settings' default"
  );
  assert.deepEqual(
    placesOf(w, { crit: crit({ titles: ["Planner"], loc: ["Lisbon"] }), at: 0 }),
    { locations: ["Lisbon"], loc: { inc: ["Lisbon"], exc: [], range: null } },
    "the search's own place"
  );
  assert.deepEqual([chipOf(w, S({ at: 0 })), chipOf(w, S({}))], ["Ghent", "Portugal"]);
  assert.deepEqual(
    JSON.parse(JSON.stringify(w.O01PDL.body(crit({ titles: ["Planner"] }), null, 0))).criteria.locations,
    ["Ghent"],
    "a new need's first run: the need's place"
  );
});

test("'Search everywhere': no location in either form of the request and no chip, a need's place and a default place set or not", () => {
  const w = page({
    defaultPlace: "Portugal",
    needs: [{ need: "Invented planner", place: "Ghent" }],
    searches: [{ need: 0 }]
  });
  const S = { crit: crit({ titles: ["Planner"] }), at: 0, noPlace: true };
  assert.deepEqual(placesOf(w, S), { locations: [], loc: null });
  assert.doesNotMatch(sent(w, S), /Ghent|Portugal/);
  assert.equal(chipOf(w, S), null);
});

test("one decision for the list, the field and the chip: a place left out keeps the default; a place named but not on the list adds none", () => {
  const w = page({ defaultPlace: "Portugal" });
  const out = { crit: [cr("titles", ["Planner"]), cr("loc", [], ["Ghent"])] };
  assert.deepEqual(
    placesOf(w, out),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: ["Ghent"], range: null } },
    "Portugal, less Ghent"
  );
  assert.equal(chipOf(w, out), "Portugal", "the chip says what the request asks");
  const listed = page({
    defaultPlace: "Portugal",
    lists: { loc: { values: [{ v: "Belgium" }] }, lang: { values: [] } }
  });
  const named = { crit: crit({ titles: ["Planner"], loc: ["Invented Town"] }) };
  assert.deepEqual(
    placesOf(listed, named),
    { locations: [], loc: null },
    "the recruiter named a place: no default comes in its stead"
  );
  assert.equal(chipOf(listed, named), null);
});

test("a run whose connector answers its checks: the lines say what each check left out, and a run that kept nobody says why", () => {
  const w = page(),
    R = w.O01RUNWHY;
  const answer = {
    source: "inv-search",
    progress: {
      taken: 0,
      done: true,
      filtered: 17,
      leftOutBy: [
        { label: "Locations: Ghent", notMet: 14, notShown: 3 },
        { label: "Years of experience, at least: 5", notMet: 6, notShown: 0 }
      ]
    },
    notSearched: []
  };
  const p = { ...answer.progress, ...R.run(answer) };
  assert.equal(p.src, "inv-search");
  assert.deepEqual(JSON.parse(JSON.stringify(p.lb)), answer.progress.leftOutBy);
  const z = R.zero(p);
  assert.equal(z.t, "zero");
  assert.equal(
    R.text(z),
    "No new person: the people search left out the people it found for your filters: Locations: Ghent (14 not met, 3 not shown on the profile); Years of experience, at least: 5 (6 not met)."
  );
  const notes = R.notes(K, { at: 0, runP: p });
  assert.match(notes, /At least 17 left out by your filters/);
  assert.match(notes, /Locations: Ghent \(14 not met, 3 not shown on the profile\)/);
  assert.doesNotMatch(notes, /keywords and languages/, "the words of one connector's own checks are not another's");
  /* a connector that answers none of them: nothing changes (the screens as before) */
  assert.deepEqual(JSON.parse(JSON.stringify(R.run({ source: "inv-other", progress: { taken: 0, done: true } }))), {});
  assert.equal(R.zero({ taken: 0, done: true }), null);
});

test("a connector that answers its checks' lines alone, with no filtered count: the lines and the sentence still say them", () => {
  const w = page(),
    R = w.O01RUNWHY;
  const p = {
    taken: 0,
    done: true,
    ...R.run({
      source: "inv-search",
      progress: { taken: 0, done: true, leftOutBy: [{ label: "Schools: invented", notMet: 4, notShown: 2 }] }
    })
  };
  assert.equal(p.src, "inv-search");
  assert.equal(
    R.text(R.zero(p)),
    "No new person: the people search left out the people it found for your filters: Schools: invented (4 not met, 2 not shown on the profile)."
  );
  assert.match(R.notes(K, { at: 0, runP: p }), /Schools: invented \(4 not met, 2 not shown on the profile\)/);
});

test("no connector's own words: a count with no reported checks is 'your filters', whichever connector answered it", () => {
  const w = page(),
    R = w.O01RUNWHY;
  for (const source of ["renidly", "inv-search"]) {
    const p = { taken: 0, done: true, ...R.run({ source, progress: { taken: 0, done: true, filtered: 5 } }) };
    assert.equal(R.text(R.zero(p)), "No new person: the 5 people this run read were left out by your filters.", source);
    assert.match(R.notes(K, { at: 0, runP: p }), /5 left out by your filters/, source);
    assert.match(
      R.strip(K, { critOK: () => false }, { at: 0, runP: p }),
      /data-o01sk-c="filtered" data-tip="Left out by your filters"/,
      source
    );
  }
});

test("a field asked only loosely is said so, never as 'not searched' or 'not used'", () => {
  const w = page(),
    R = w.O01RUNWHY;
  const ns = [
    {
      id: "lang",
      label: "Spoken languages",
      values: ["Dutch", "French"],
      reason: "any of these is asked in the text, not as a strict filter",
      approximate: true
    },
    { id: "zip", label: "Postal code", values: ["9000 Ghent"], reason: "the people search has no filter for it" }
  ];
  const p = {
    taken: 0,
    done: true,
    ...R.run({ source: "inv-search", progress: { taken: 0, done: true, filtered: 0 }, notSearched: ns })
  };
  const notes = R.notes(K, { at: 0, runP: p });
  assert.match(
    notes,
    /Asked loosely: Spoken languages \(Dutch, French\)\. Why: any of these is asked in the text, not as a strict filter/
  );
  assert.match(notes, /Not searched: Postal code \(9000 Ghent\)\. Why: the people search has no filter for it/);
  assert.deepEqual(
    [R.words(ns, false), R.words(ns, true)],
    [["Postal code (9000 Ghent)"], ["Spoken languages (Dutch, French)"]]
  );
  const used = R.used(K, { crit: [], notSearched: R.words(ns, false), loose: R.words(ns, true) });
  assert.match(used, /Not used by this search: Postal code \(9000 Ghent\)\./);
  assert.match(used, /Asked loosely, not as a filter: Spoken languages \(Dutch, French\)\./);
});

test("a new need's count and its first run ask the same request, the default place in both: the need's place, else the settings' one", async () => {
  const asked: { criteria: unknown }[] = [],
    w = page({ defaultPlace: "Portugal", wizard: true, asked }),
    f = { titles: { inc: ["Planner"] } };
  for (const [place, want] of [
    ["Ghent", "Ghent"],
    ["", "Portugal"]
  ]) {
    asked.length = 0;
    await w.O01NNASK.count(f, place);
    const run = JSON.parse(JSON.stringify(w.O01NNASK.run(f, undefined, place)));
    assert.deepEqual(asked[0].criteria, run.criteria, `the count asks what the run asks (${want})`);
    assert.deepEqual([run.criteria.locations, run.criteria.fields.loc.inc], [[want], [want]]);
  }
});

test("with no people search connected a new need asks for no count, and says why there is none", async () => {
  const asked: unknown[] = [],
    w = page({ wizard: true, asked, off: ["people-search"] });
  const { n, why } = await w.O01NNASK.count({ titles: { inc: ["Planner"] } }, "Ghent");
  assert.deepEqual([n, why, asked.length], [null, "No people search is connected", 0]);
});

test("one page's answer keeps its checks' lines, a page with nobody too, and says why it holds nobody", () => {
  const w = page(),
    R = w.O01RUNWHY,
    lines = [{ label: "Locations: Ghent", notMet: 4, notShown: 1 }];
  const empty: { pdlMiss?: unknown } = {};
  assert.equal(R.page(empty, { source: "inv-search", people: [], filtered: 5, leftOutBy: lines }, 0), true);
  assert.equal(
    R.text(empty.pdlMiss),
    "No new person: the people search left out the people it found for your filters: Locations: Ghent (4 not met, 1 not shown on the profile)."
  );
  const full: { runP?: unknown } = {};
  R.page(full, { source: "inv-search", people: [{}, {}], filtered: 5, leftOutBy: lines }, 2);
  assert.match(R.notes(K, { at: 0, runP: full.runP }), /Locations: Ghent \(4 not met, 1 not shown on the profile\)/);
  assert.equal("pdlMiss" in full, false, "people on the page: no 'nobody' sentence");
  assert.equal(R.page({}, { source: "inv-other", people: [] }, 0), false, "an answer with no checks changes nothing");
});

test("no claim that people already in the search are not paid again: no connector says so", () => {
  const w = page(),
    R = w.O01RUNWHY;
  const p = {
    taken: 0,
    done: true,
    ...R.run({ source: "inv-search", progress: { taken: 0, done: true, filtered: 0, read: 10, excluded: 4 } })
  };
  const notes = R.notes(K, { at: 0, runP: p }),
    strip = R.strip(K, { critOK: () => false }, { at: 0, runP: p });
  assert.match(notes, /4 already in this search/);
  assert.match(strip, /4 already here/);
  assert.doesNotMatch(notes + strip, /paid/);
});

test("the default place goes to the people search as a typed place does, a value of its list; one the list does not hold is sent nowhere and named", () => {
  const lists = { loc: { values: [{ v: "Lyon Area, France" }, { v: "Belgium" }] }, lang: { values: [] } };
  const needs = [
      { need: "Invented site manager", place: "Lyon" },
      { need: "Invented planner", place: "Invented Town" }
    ],
    searches = [{ need: 0 }, { need: 1 }];
  const w = page({ lists, needs, searches }),
    S = at => ({ crit: crit({ titles: ["Planner"] }), at });
  assert.deepEqual(
    placesOf(w, S(0)),
    { locations: ["Lyon Area, France"], loc: { inc: ["Lyon Area, France"], exc: [], range: null } },
    "the list's own value, in both forms"
  );
  assert.equal(chipOf(w, S(0)), "Lyon Area, France");
  assert.deepEqual(
    JSON.parse(JSON.stringify(w.O01PDL.body(crit({ titles: ["Planner"] }), null, undefined, "Lyon"))).criteria
      .locations,
    ["Lyon Area, France"],
    "a new need's place too"
  );
  assert.deepEqual(placesOf(w, S(1)), { locations: [], loc: null }, "not on the list: no place is sent");
  assert.equal(chipOf(w, S(1)), null);
  assert.match(w.O01RUNWHY.used(K, S(1)), /Not used by this search: Invented Town \(the need's place\)\./);
});

test("a town the list does not hold goes under the picker's name for it, written alone or with its country; the list's own value first", () => {
  const w = page({ picker: true, needs: [{ need: "Invented planner", place: "Ghent" }], searches: [{ need: 0 }] }),
    sent = (v: string) => placesOf(w, { crit: crit({ titles: ["Planner"], loc: [v] }) }).locations;
  assert.deepEqual(sent("Ghent"), ["Ghent, Flemish Region"]);
  assert.deepEqual(sent("ghent, Belgium"), ["Ghent, Flemish Region"]);
  assert.deepEqual(sent("Antwerp"), ["Antwerp Area, Belgium"]);
  assert.deepEqual(sent("Invented Town"), []);
  assert.deepEqual(
    placesOf(w, { crit: crit({ titles: ["Planner"] }), at: 0 }).locations,
    ["Ghent, Flemish Region"],
    "a need's own place"
  );
});

test("a place the picker offered is used as written, whatever the page's own place list holds: never named as not used", async () => {
  const asked: { criteria: { locations: string[] } }[] = [],
    w = page({ picker: true, wizard: true, asked }),
    at = "Leuven, Flemish Region",
    S = { crit: crit({ titles: ["Planner"], loc: [at] }) };
  assert.ok(
    w.O01PK.suggest("Leuven").some(s => s.name === at),
    "the picker offers it"
  );
  assert.ok(!w.O01LISTS.loc.values.some(o => o.v === at), "the page's own place list does not hold it");
  assert.deepEqual(
    placesOf(w, S),
    { locations: [at], loc: { inc: [at], exc: [], range: null } },
    "the Searches screen sends it, in both forms"
  );
  assert.doesNotMatch(w.O01RUNWHY.used(K, S), /Not used by this search/);
  assert.deepEqual(
    JSON.parse(JSON.stringify(w.O01LISTOUT(S.crit))),
    [],
    "New search's confirm view names nothing as not searched"
  );
  const f = w.O01NNASK.fields({
    location: [{ value: at }],
    languages: [],
    keywords: [],
    pastCompanies: [],
    currentCompanies: [],
    schools: [],
    fieldsOfStudy: []
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(f)),
    { f: { loc: { inc: [at] } }, out: [] },
    "New need's count and first run keep it"
  );
  await w.O01NNASK.count(f.f, "");
  assert.deepEqual(asked[0].criteria.locations, [at]);
  const T = { crit: crit({ titles: ["Planner"], loc: ["Invented Town"] }) };
  assert.deepEqual(
    placesOf(w, T),
    { locations: [], loc: null },
    "a typed place neither the list nor the picker holds is still left out"
  );
  assert.match(w.O01RUNWHY.used(K, T), /Not used by this search: Invented Town\./);
});
