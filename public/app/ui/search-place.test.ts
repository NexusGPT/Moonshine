/* Invented needs, places and counts only. The place of a people search that names none, and the run's "why so few, why nobody":
   words.ts reads the settings' default place from the boot answer; searches/body.ts builds the search's request body (its list of places
   and its place field); searches/why.ts and searches/notes.ts say what the connector's checks left out. The body, the field and the
   "default" value of the criteria read one decision (dfltPlace).
   Run: node --test public/app/ui/search-place.test.ts */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { start as places } from "./li-places.ts";
import { start as picks, O01PK } from "./place-pick.ts";
import { dfltPlace, listOut, notAsked, pdlBody } from "./searches/body.ts";
import { costOf, askCost } from "./searches/cost.ts";
import { lzEmpty, lzStart } from "./searches/loosen.ts";
import { counters, notUsed, runNotes, toRead, unsaid } from "./searches/notes.ts";
import { HELD } from "./searches/base.ts";
import { PSV, missText, rnRun, zeroOf } from "./searches/why.ts";
import { shared } from "./shared.ts";
import { APPSEARCH, start as words } from "./words.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the few parts of a page's object that a test needs */
const part = v => v;
const run = (ctx, f) => vm.runInContext(scriptOf(path.join(HERE, f)), ctx);
/* the document of the needs, one for every test as on a page: each test fills it */
const X: { needs: object[]; searches: object[]; groups: object[] } = { needs: [], searches: [], groups: [] };
const setWindow = (o: object) => Object.defineProperty(globalThis, "window", { value: o, configurable: true });
Object.assign(shared, { O01: () => X });
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });
setWindow({});
words();
/* what the module reads of the page: the settings' default place, the store's needs and searches, the people search's lists (lists.ts)
   when a test names them, the place picker when it asks for it. The settings are read by words.ts and New need's own count runs, each in
   a context whose window holds the few parts it reads. */
/** @returns the window: the globals the page files set are read as the platform gives them */
function page({
  defaultPlace,
  needs = [],
  searches = [],
  lists,
  wizard = false,
  asked = [],
  picker = false,
  typed = false,
  off = []
}: {
  defaultPlace?: unknown;
  needs?: object[];
  searches?: object[];
  lists?: object;
  wizard?: boolean;
  asked?: unknown[];
  picker?: boolean;
  typed?: boolean;
  off?: string[];
} = {}): { [global: string]: ReturnType<typeof JSON.parse> } {
  Object.assign(X, { needs, searches });
  const win: { [global: string]: ReturnType<typeof JSON.parse> } = {
    APPBOOT: { app: { words: {}, brand: {}, search: { typedPlaces: typed, defaultPlace } } },
    O01: () => X,
    APP: { P: [] },
    O01SRC: { groups: () => [] },
    notAsked,
    pdlBody,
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
    fetch: async (_url, init) => {
      asked.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ total: null, unknown: true }) };
    }
  });
  for (const f of [...(picker ? ["lists.ts"] : []), "words.ts"]) run(ctx, f);
  Object.assign(APPSEARCH, win.APPSEARCH);
  setWindow({ O01LISTS: win.O01LISTS });
  if (picker && !O01PK) {
    Object.defineProperty(globalThis, "document", { value: { addEventListener() {} }, configurable: true });
    Object.defineProperty(globalThis, "addEventListener", { value() {}, configurable: true });
    places();
    picks();
  }
  if (wizard) vm.runInContext(WIZARD, ctx);
  return win;
}
beforeEach(() => void page());
/* New need's own search (newneed/search.ts, counts.ts) on the same window: modules with no start(), so their text runs without its imports */
const WIZARD = `with (window) {
  ${["search", "counts"]
    .map(f =>
      stripTypeScriptTypes(readFileSync(path.join(HERE, "newneed", `${f}.ts`), "utf8"))
        .replace(/^import [^;]*;\n/gm, "")
        .replace(/^export (?=const|function|async)/gm, "")
    )
    .join("\n")}
  Object.assign(window, { countPeople, bodyOf, fieldsOf });
}`;
const cr = (id, inc, exc: string[] = []) => ({ id, inc, exc, range: null });
const crit = (o = {}) => Object.entries(o).map(([id, inc]) => cr(id, inc));
/* the request body as it goes to the server: serialized */
const sent = S => JSON.stringify(pdlBody(S));
const placesOf = S => {
  const b = JSON.parse(sent(S)).criteria;
  return { locations: b.locations, loc: b.fields.loc ?? null };
};
const chipOf = S => dfltPlace(S)?.place ?? null;
const said = list => list.map(n => n.text).join("\n");

test("the criteria draw their default place from the same decision as the request", () => {
  assert.match(readFileSync(path.join(HERE, "searches/criteria.tsx"), "utf8"), /dfltPlace\(S\)/);
});

test("no place set, no need place and no default place: the request sends no location in either form (it looks everywhere), and no chip", () => {
  const w = page(),
    S = { crit: crit({ titles: ["Planner"] }) };
  assert.equal(w.APPSEARCH.defaultPlace, "");
  assert.equal(
    sent(S),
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
  page({ needs: [{ need: "Invented need" }], searches: [{ need: 0 }] });
  assert.deepEqual(placesOf({ ...S, at: 0 }), { locations: [], loc: null }, "a need with no place adds none");
  assert.equal(chipOf(S), null);
});

test("the need's own place, else the settings' default place, in both forms of the request; the search's own place wins", () => {
  const needs = [{ need: "Invented planner", place: "Ghent" }, { need: "Invented bid manager" }],
    searches = [{ need: 0 }, { need: 1 }];
  const w = page({ defaultPlace: " Portugal ", needs, searches }),
    S = o => ({ crit: crit({ titles: ["Planner"] }), ...o });
  assert.equal(w.APPSEARCH.defaultPlace, "Portugal");
  assert.deepEqual(
    placesOf(S({ at: 0 })),
    { locations: ["Ghent"], loc: { inc: ["Ghent"], exc: [], range: null } },
    "the need's place"
  );
  assert.deepEqual(
    placesOf(S({ at: 1 })),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: [], range: null } },
    "a need with no place: the settings' default"
  );
  assert.deepEqual(
    placesOf(S({})),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: [], range: null } },
    "a search of no need: the settings' default"
  );
  assert.deepEqual(
    placesOf({ crit: crit({ titles: ["Planner"], loc: ["Lisbon"] }), at: 0 }),
    { locations: ["Lisbon"], loc: { inc: ["Lisbon"], exc: [], range: null } },
    "the search's own place"
  );
  assert.deepEqual([chipOf(S({ at: 0 })), chipOf(S({}))], ["Ghent", "Portugal"]);
  assert.deepEqual(
    JSON.parse(JSON.stringify(pdlBody({ crit: part(crit({ titles: ["Planner"] })), kg: null, at: 0 }))).criteria
      .locations,
    ["Ghent"],
    "a new need's first run: the need's place"
  );
});

test("'Search everywhere': no location in either form of the request and no chip, a need's place and a default place set or not", () => {
  page({
    defaultPlace: "Portugal",
    needs: [{ need: "Invented planner", place: "Ghent" }],
    searches: [{ need: 0 }]
  });
  const S = { crit: crit({ titles: ["Planner"] }), at: 0, noPlace: true };
  assert.deepEqual(placesOf(S), { locations: [], loc: null });
  assert.doesNotMatch(sent(S), /Ghent|Portugal/);
  assert.equal(chipOf(S), null);
});

test("one decision for the list, the field and the chip: a place left out keeps the default; a place named but not on the list adds none", () => {
  page({ defaultPlace: "Portugal" });
  const out = { crit: [cr("titles", ["Planner"]), cr("loc", [], ["Ghent"])] };
  assert.deepEqual(
    placesOf(out),
    { locations: ["Portugal"], loc: { inc: ["Portugal"], exc: ["Ghent"], range: null } },
    "Portugal, less Ghent"
  );
  assert.equal(chipOf(out), "Portugal", "the chip says what the request asks");
  page({
    defaultPlace: "Portugal",
    lists: { loc: { values: [{ v: "Belgium" }] }, lang: { values: [] } }
  });
  const named = { crit: crit({ titles: ["Planner"], loc: ["Invented Town"] }) };
  assert.deepEqual(
    placesOf(named),
    { locations: [], loc: null },
    "the recruiter named a place: no default comes in its stead"
  );
  assert.equal(chipOf(named), null);
});

test("a run whose connector answers its checks: the lines say what each check left out, and a run that kept nobody says why", () => {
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
  const p = { ...answer.progress, ...rnRun(answer) };
  assert.equal(p.src, "inv-search");
  assert.deepEqual(JSON.parse(JSON.stringify(p.lb)), answer.progress.leftOutBy);
  const z = zeroOf(p);
  assert.equal(z?.t, "zero");
  assert.equal(
    missText(part(z)),
    "No new person: the people search left out the people it found for your filters: Locations: Ghent (14 not met, 3 not shown on the profile); Years of experience, at least: 5 (6 not met)."
  );
  const notes = said(runNotes(part({ at: 0, runP: p })));
  assert.match(notes, /At least 17 left out by your filters/);
  assert.match(notes, /Locations: Ghent \(14 not met, 3 not shown on the profile\)/);
  assert.doesNotMatch(notes, /keywords and languages/, "the words of one connector's own checks are not another's");
  /* a connector that answers none of them: nothing changes (the screens as before) */
  assert.deepEqual(JSON.parse(JSON.stringify(rnRun({ source: "inv-other", progress: { taken: 0, done: true } }))), {});
  assert.equal(zeroOf({ taken: 0, done: true }), null);
});

test("a connector that answers its checks' lines alone, with no filtered count: the lines and the sentence still say them", () => {
  const p = {
    taken: 0,
    done: true,
    ...rnRun({
      source: "inv-search",
      progress: { taken: 0, done: true, leftOutBy: [{ label: "Schools: invented", notMet: 4, notShown: 2 }] }
    })
  };
  assert.equal(p.src, "inv-search");
  assert.equal(
    missText(part(zeroOf(p))),
    "No new person: the people search left out the people it found for your filters: Schools: invented (4 not met, 2 not shown on the profile)."
  );
  assert.match(said(runNotes(part({ at: 0, runP: p }))), /Schools: invented \(4 not met, 2 not shown on the profile\)/);
});

test("no connector's own words: a count with no reported checks is 'your filters', whichever connector answered it", () => {
  for (const source of ["renidly", "inv-search"]) {
    const p = { taken: 0, done: true, ...rnRun({ source, progress: { taken: 0, done: true, filtered: 5 } }) };
    assert.equal(
      missText(part(zeroOf(p))),
      "No new person: the 5 people this run read were left out by your filters.",
      source
    );
    assert.match(said(runNotes(part({ at: 0, runP: p }))), /5 left out by your filters/, source);
    assert.equal(
      counters(part({ at: 0, runP: p })).find(n => n.k === "filtered")?.tip,
      "Left out by your filters",
      source
    );
  }
});

test("a field asked only loosely is said so, never as 'not searched' or 'not used'", () => {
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
    ...rnRun({ source: "inv-search", progress: { taken: 0, done: true, filtered: 0 }, notSearched: ns })
  };
  const notes = said(runNotes(part({ at: 0, runP: p })));
  assert.match(
    notes,
    /Asked loosely: Spoken languages \(Dutch, French\)\. Why: any of these is asked in the text, not as a strict filter/
  );
  assert.match(notes, /Not searched: Postal code \(9000 Ghent\)\. Why: the people search has no filter for it/);
  const used = said(
    notUsed(part({ crit: [], notSearched: ["Postal code (9000 Ghent)"], loose: ["Spoken languages (Dutch, French)"] }))
  );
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
    await w.countPeople(f, place);
    const run = JSON.parse(JSON.stringify(w.bodyOf(f, null, place)));
    assert.deepEqual(asked[0].criteria, run.criteria, `the count asks what the run asks (${want})`);
    assert.deepEqual([run.criteria.locations, run.criteria.fields.loc.inc], [[want], [want]]);
  }
});

test("no claim that people already in the search are not paid again: no connector says so", () => {
  const p = {
    taken: 0,
    done: true,
    ...rnRun({ source: "inv-search", progress: { taken: 0, done: true, filtered: 0, read: 10, excluded: 4 } })
  };
  const notes = said(runNotes(part({ at: 0, runP: p }))),
    strip = said(counters(part({ at: 0, runP: p })));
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
  page({ lists, needs, searches });
  const S = at => ({ crit: crit({ titles: ["Planner"] }), at });
  assert.deepEqual(
    placesOf(S(0)),
    { locations: ["Lyon Area, France"], loc: { inc: ["Lyon Area, France"], exc: [], range: null } },
    "the list's own value, in both forms"
  );
  assert.equal(chipOf(S(0)), "Lyon Area, France");
  assert.deepEqual(
    JSON.parse(JSON.stringify(pdlBody({ crit: part(crit({ titles: ["Planner"] })), kg: null, needPlace: "Lyon" })))
      .criteria.locations,
    ["Lyon Area, France"],
    "a new need's place too"
  );
  assert.deepEqual(placesOf(S(1)), { locations: [], loc: null }, "not on the list: no place is sent");
  assert.equal(chipOf(S(1)), null);
  assert.match(said(notUsed(part(S(1)))), /Not used by this search: Invented Town \(the need's place\)\./);
});

test("a town the list does not hold goes under the picker's name for it, written alone or with its country; the list's own value first", () => {
  page({ picker: true, needs: [{ need: "Invented planner", place: "Ghent" }], searches: [{ need: 0 }] });
  const sent = (v: string) => placesOf({ crit: crit({ titles: ["Planner"], loc: [v] }) }).locations;
  assert.deepEqual(sent("Ghent"), ["Ghent, Flemish Region"]);
  assert.deepEqual(sent("ghent, Belgium"), ["Ghent, Flemish Region"]);
  assert.deepEqual(sent("Antwerp"), ["Antwerp Area, Belgium"]);
  assert.deepEqual(sent("Invented Town"), []);
  assert.deepEqual(
    placesOf({ crit: crit({ titles: ["Planner"] }), at: 0 }).locations,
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
    O01PK.suggest("Leuven").some(s => s.name === at),
    "the picker offers it"
  );
  assert.ok(!w.O01LISTS.loc.values.some(o => o.v === at), "the page's own place list does not hold it");
  assert.deepEqual(
    placesOf(S),
    { locations: [at], loc: { inc: [at], exc: [], range: null } },
    "the Searches screen sends it, in both forms"
  );
  assert.doesNotMatch(said(notUsed(part(S))), /Not used by this search/);
  assert.deepEqual(
    JSON.parse(JSON.stringify(listOut(part(S.crit)))),
    [],
    "New search's confirm view names nothing as not searched"
  );
  const f = w.fieldsOf({
    location: [{ value: at }],
    languages: [],
    keywords: [],
    pastCompanies: [],
    currentCompanies: [],
    schools: [],
    fieldsOfStudy: []
  });
  assert.deepEqual(JSON.parse(JSON.stringify(f)), { loc: { inc: [at] } }, "New need's count and first run keep it");
  await w.countPeople(f, "");
  assert.deepEqual(asked[0].criteria.locations, [at]);
  const T = { crit: crit({ titles: ["Planner"], loc: ["Invented Town"] }) };
  assert.deepEqual(
    placesOf(T),
    { locations: [], loc: null },
    "a typed place neither the list nor the picker holds is still left out"
  );
  assert.match(said(notUsed(part(T))), /Not used by this search: Invented Town\./);
});

test("a people search that takes typed places gets the place as it was written, from every screen, and nothing is named as not used", async () => {
  const asked: { criteria: { locations: string[] } }[] = [],
    given = {
      picker: true,
      wizard: true,
      asked,
      needs: [{ need: "Invented planner", place: "Boston" }],
      searches: [{ need: 0 }]
    },
    S = v => part({ crit: crit({ titles: ["Planner"], loc: [v] }) });
  const w = page({ ...given, typed: true });
  for (const v of ["London", "Berlin", "Waterloo", "Invented Town"]) {
    assert.deepEqual(placesOf(S(v)), { locations: [v], loc: { inc: [v], exc: [], range: null } }, v);
    assert.deepEqual(notUsed(S(v)), [], v);
    await w.countPeople({ loc: { inc: [v] } }, "");
    assert.deepEqual(asked.pop()?.criteria.locations, [v], `New need: ${v}`);
  }
  const ofNeed = part({ crit: crit({ titles: ["Planner"] }), at: 0 });
  assert.deepEqual([placesOf(ofNeed).locations, chipOf(ofNeed)], [["Boston"], "Boston"], "a need's own place too");
  /* one whose places are its own list is not asked for the place, and it is named before the run */
  page(given);
  assert.deepEqual(placesOf(S("London")), { locations: [], loc: null });
  assert.deepEqual(notAsked(S("London")), ["London"]);
  assert.deepEqual(notAsked(ofNeed), ["Boston (the need's place)"]);
});

test("New need: a place named and not taken is named, and no default place comes in its stead", async () => {
  const asked: { criteria: { locations: string[] } }[] = [],
    w = page({ picker: true, wizard: true, asked, defaultPlace: "Portugal" });
  await w.countPeople({ titles: { inc: ["Planner"] }, loc: { inc: ["London"] } }, "Ghent");
  assert.deepEqual(asked[0].criteria.locations, []);
});

test("people left out only for what their profile does not mention are offered, until a run asked for them; who is never listed is said", () => {
  const ran = (progress: object, lb = [{ label: "Locations: Ghent", notMet: 4, notShown: 3 }]) =>
    part({
      at: 0,
      runP: {
        taken: 2,
        max: 100,
        done: true,
        status: "done",
        ...progress,
        ...rnRun({ source: "inv-search", progress: { taken: 2, done: true, leftOutBy: lb, ...progress } })
      }
    });
  assert.equal(unsaid(ran({ asksNotShown: true })), "3 profiles do not mention Locations: Ghent.");
  assert.equal(
    unsaid(
      ran({ asksNotShown: true }, [
        { label: "Locations: Ghent", notMet: 0, notShown: 1 },
        { label: "Schools: invented", notMet: 0, notShown: 2 }
      ])
    ),
    "At least 2 profiles do not mention everything you asked for: Locations: Ghent; Schools: invented."
  );
  assert.equal(
    unsaid(ran({ asksNotShown: true, max: 2 })),
    "",
    "a full run: a new one would bring more matches, not them"
  );
  assert.equal(unsaid(ran({ asksNotShown: true, status: "stopped" })), "");
  assert.equal(unsaid(ran({})), "", "a people search that cannot answer them offers nothing");
  assert.equal(unsaid(ran({ asksNotShown: true, notShown: true })), "", "this run has them already");
  assert.equal(unsaid(ran({ asksNotShown: true }, [{ label: "Locations: Ghent", notMet: 4, notShown: 0 }])), "");
  const notes = said(runNotes(ran({ asksNotShown: true, notShown: true, leavesOut: "People written to before" })));
  assert.match(notes, /Never listed: People written to before/);
  assert.match(notes, /does not mention a criterion are included/);
});

test("how many more a run can read: the rest of a known total, a hundred of an unknown one that has more, none otherwise", () => {
  const left = (o, runId: string | undefined = "run-invented") => toRead(part({ runId, runP: { done: true, ...o } }));
  assert.equal(left({ taken: 100, found: 130 }), 30);
  assert.equal(left({ taken: 25, found: null, more: true }), 100, "the people search gives no total, and has more");
  assert.equal(left({ taken: 9950, found: null, more: true }), 50, "never past the most a run takes");
  assert.equal(left({ taken: 25, found: null }), 0, "read to its end");
  assert.equal(left({ taken: 25, found: null, more: true, done: false }), 0, "still reading");
  assert.equal(left({ taken: 25, found: null, more: true }, ""), 0, "no run to go on with");
});

test("a people search that takes credits and gives no count: the most the run can take and cost is said before it runs", async () => {
  page();
  Object.assign(X, { count: () => 0 });
  HELD.m = part({ n: 0, real: true, L: [] });
  PSV.v = "invented";
  setWindow({ __appPdlCountAsk: true });
  const answers = [
    { total: null, unknown: true, credits: true },
    { total: null, unknown: true }
  ];
  globalThis.fetch = async () => Response.json(answers.shift());
  const price = async (o = {}) => {
    const S = part({ mine: true, src: "LinkedIn", crit: crit({ titles: ["Planner"] }), ...o });
    askCost(part({}), S);
    await new Promise(ok => setTimeout(ok, 20));
    return costOf(part({}), S)?.text ?? null;
  };
  try {
    assert.equal(await price({ max: 40 }), "A run takes up to 40 people: up to 40 credits.");
    assert.equal(await price(), null, "a search that names no price: none is said");
  } finally {
    delete HELD.m;
    PSV.v = null;
  }
});

test("what to loosen shows for a run that kept nobody, whatever its people search answered; with no counts one change is ticked and none is counted again", async () => {
  page();
  const S = part({
    ...{
      mine: true,
      src: "LinkedIn",
      people: [],
      crit: crit({ titles: ["Planner"], ind: ["Rail"], loc: ["Ghent, Belgium"] })
    },
    pdlMiss: zeroOf(rnRun(part({ source: "invented", progress: { taken: 0 }, notSearched: [] })))
  });
  assert.equal(lzEmpty(S, false), true);
  assert.equal(lzEmpty({ ...S, people: [part({})] }, false), false, "a list that holds people is not empty");
  assert.equal(lzEmpty({ ...S, pdlMiss: { t: "error" } }, false), false);
  let counted = 0;
  globalThis.fetch = async () => {
    counted++;
    return Response.json({ total: null, unknown: true, credits: true });
  };
  const z = lzStart(part({}), part({ groups: [] }), S);
  await new Promise(ok => setTimeout(ok, 20));
  assert.deepEqual([z.busy, z.list.length, [...z.tick], z.tot, counted], [false, 3, [0], null, 3]);
});
