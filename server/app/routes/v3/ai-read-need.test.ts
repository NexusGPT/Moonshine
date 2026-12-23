// node --test ai-read-need.test.ts : POST /api/v3/ai/read-need against a FAKE step runner (no AI call).
// Every text is invented. AI_ROUTE_FILE=<path> tests another copy of ai.ts.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, loadRoutes, call, envelope, callsOf, SEARCH_STEP } from "./_ai-fake-runner.ts";
import { SEARCH_TIMING, STEP_TIMING, languageLists } from "./ai.ts";
import { StepError, readStep } from "../../../ai/step.ts";
import { useStepRunner } from "./_ai-map.ts";
import { cannedAnswer } from "../../../../connectors/ai-steps/canned/index.ts";

const NAME = "read-need";
const BODY = {
  text: "Invented job description: a data platform engineer in Ghent, at least 5 years with Spark, French required, banking a plus."
};
const OUTPUT = {
  noNeed: false,
  title: "Data platform engineer",
  criteria: [
    {
      text: "5 years of data engineering",
      priority: "must-have",
      factor: "experience",
      origin: "stated",
      quote: "at least 5 years with Spark"
    },
    { text: "Speaks French", priority: "must-have", factor: "languages", origin: "stated", quote: "French required" },
    {
      text: "Banking background",
      priority: "nice-to-have",
      factor: "sector",
      origin: "stated",
      quote: "banking a plus"
    }
  ],
  conditions: [],
  questions: ["Is remote work allowed?"]
};
/* The second step, write-keywords (the search of the need). Its answer for BODY; every `from` stands in BODY.text. */
const SEARCH_OUT = {
  plan: "The text asks a data platform engineer in Ghent.",
  noSearch: false,
  location: [{ value: "Ghent", from: "in Ghent" }],
  languages: [{ value: "French", level: null, from: "French required" }],
  keywords: [{ concept: "Spark", fr: ["Spark"], nl: ["Spark"], en: ["Apache Spark", "Spark"], from: "Spark" }],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: { min: 5, max: null, from: "at least 5 years with Spark" },
  notes: []
};
let fake, routes;
before(async () => {
  fake = await startFake();
  routes = await loadRoutes();
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
  fake.reply = req =>
    req.step === SEARCH_STEP ? { status: 200, body: envelope(SEARCH_OUT) } : { status: 200, body: envelope(OUTPUT) };
});
const readNeedCalls = () => callsOf(fake, NAME);
const searchCalls = () => callsOf(fake, SEARCH_STEP);

test("200 with every field of the contract, through the step read-need", async () => {
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(
    Object.keys(r.body)
      .filter(k => ["title", "criteria", "fields"].includes(k))
      .sort(),
    ["criteria", "fields", "title"]
  );
  assert.equal(r.body.title, "Data platform engineer");
  assert.equal(r.body.criteria.length, 3);
  for (const c of r.body.criteria)
    for (const k of ["name", "type", "weight", "assess", "levels"]) assert.ok(k in c, `criterion field ${k}`);
  assert.deepEqual(
    r.body.criteria.map(c => c.type),
    ["hard", "hard", "soft"]
  );
  for (const k of ["location", "jobTitles", "years", "industries", "languages", "skills"])
    assert.ok(k in r.body.fields, `fields.${k}`);
  assert.equal(r.body.fields.years, 5);
  assert.equal(readNeedCalls().length, 1);
  assert.equal(readNeedCalls()[0].body.input.needText, BODY.text.trim());
  assert.equal(r.body.sample, false);
});

test("empty lists and null when the task finds no need", async () => {
  fake.reply = () => ({
    status: 200,
    body: envelope({ noNeed: true, title: null, criteria: [], conditions: [], questions: [] })
  });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200);
  assert.equal(r.body.title, null);
  assert.deepEqual(r.body.criteria, []);
  assert.deepEqual(r.body.fields, {
    location: [],
    jobTitles: [],
    years: null,
    industries: [],
    languages: [],
    skills: []
  });
});

test("sample true when the read-need step or the search answered a canned sample", async () => {
  fake.reply = req =>
    req.step === SEARCH_STEP ? { output: SEARCH_OUT, sample: false } : { output: OUTPUT, sample: true };
  let r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200);
  assert.equal(r.body.sample, true, "the read-need step's sample");
  fake.reply = req =>
    req.step === SEARCH_STEP ? { output: SEARCH_OUT, sample: true } : { output: OUTPUT, sample: false };
  r = await call(routes, NAME, BODY);
  assert.equal(r.body.sample, true, "the search's sample");
});

test("searchSample is the search's own flag: read-need canned and the search real gives searchSample false; the search canned gives true", async () => {
  fake.reply = req =>
    req.step === SEARCH_STEP ? { output: SEARCH_OUT, sample: false } : { output: OUTPUT, sample: true };
  let r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200);
  assert.deepEqual(
    [r.body.sample, r.body.criteriaSample, r.body.searchSample],
    [true, true, false],
    "read-need canned, the search real"
  );
  fake.reply = req =>
    req.step === SEARCH_STEP ? { output: SEARCH_OUT, sample: true } : { output: OUTPUT, sample: false };
  r = await call(routes, NAME, BODY);
  assert.deepEqual(
    [r.body.sample, r.body.criteriaSample, r.body.searchSample],
    [true, false, true],
    "the search canned"
  );
});

test("the canned runner: a case's text answers that case's output, with sample true (the route adds the day, so no case is met)", async () => {
  const cases = [{ name: "invented-case", input: { text: BODY.text }, expected: OUTPUT }];
  fake.reply = req => (req.step === NAME ? cannedAnswer({ input: req.input, cases }) : { output: SEARCH_OUT });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.title, OUTPUT.title);
  assert.deepEqual(
    r.body.criteria.map(c => c.name),
    OUTPUT.criteria.map(c => c.text)
  );
  assert.equal(r.body.sample, true);
});

test("the real step runner (no fake): the folder ai-steps/read-need/ as it is in this tree decides the answer", async () => {
  let ready = true;
  try {
    readStep(NAME);
  } catch {
    ready = false;
  }
  useStepRunner(null);
  try {
    const r = await call(routes, NAME, BODY);
    if (ready) {
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(typeof r.body.sample, "boolean");
    } else {
      assert.equal(r.status, 503);
      assert.match(r.body.error.message, /^the AI step read-need is not ready on this server: /);
    }
  } finally {
    useFake(fake);
  }
});

test("503 in words when the step's folder is not ready", async () => {
  fake.reply = req =>
    req.step === NAME ? { throws: new StepError(NAME, "no input.schema.json in its folder") } : { output: SEARCH_OUT };
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, "unavailable");
  assert.equal(
    r.body.error.message,
    "the AI step read-need is not ready on this server: no input.schema.json in its folder"
  );
});

test("503 when the step fails; the text it echoes reaches no answer and no log line", async () => {
  fake.reply = req => ({
    throws: Object.assign(new Error(`upstream broke on ${req.input.needText ?? req.input.text}`), {
      code: "unavailable"
    })
  });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, "unavailable");
  assert.ok(r.logs.length > 0, "the failure is logged");
  assert.ok(
    !JSON.stringify(r.body).includes("Ghent") && !r.logs.some(l => l.includes("Ghent")),
    "the text is in the answer or a log line"
  );
});

test("503 when the task answers outside its schema", async () => {
  fake.reply = () => ({ status: 200, body: envelope({ something: "else" }) });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 503);
  assert.ok(!r.logs.some(l => l.includes(BODY.text)), "the request body is in a log line");
});

test("no request body in any log line", async () => {
  fake.reply = () => ({ status: 500, body: { error: { message: "down" } } });
  const r = await call(routes, NAME, BODY);
  assert.ok(!r.logs.some(l => l.includes("Ghent")), "the request body is in a log line");
});

test("401 with no caller, and no call to the task", async () => {
  const r = await call(routes, NAME, BODY, { signedIn: false });
  assert.equal(r.status, 401);
  assert.equal(fake.seen.length, 0);
});

test("400 when text is missing or over 20,000 characters", async () => {
  assert.equal((await call(routes, NAME, {})).status, 400);
  assert.equal((await call(routes, NAME, { text: "x".repeat(20001) })).status, 400);
  assert.equal(fake.seen.length, 0);
});

test("the step's limit is 45 seconds (writer-wait W6); a late step is 503 in words", async () => {
  assert.equal(STEP_TIMING.timeoutMs, 45000);
  const keep = STEP_TIMING.timeoutMs;
  STEP_TIMING.timeoutMs = 300;
  try {
    fake.reply = req => (req.step === NAME ? { output: OUTPUT, delayMs: 1500 } : { output: SEARCH_OUT });
    const t0 = Date.now();
    const r = await call(routes, NAME, BODY);
    const ms = Date.now() - t0;
    assert.equal(r.status, 503);
    assert.match(r.body.error.message, /the AI step read-need gave no answer within 0.3 seconds/);
    assert.ok(ms < 1400, `answered after ${ms} ms`);
  } finally {
    STEP_TIMING.timeoutMs = keep;
  }
});

/* Invented job descriptions in French,
   Dutch and English; both AI tasks are the fake Nexus above. ---- */

const FR = {
  text: "Analyste fonctionnel SAP SD (H/F)\n\nNotre client, Brasserie Orlenne, dont le siège est à Bruxelles, renforce son équipe order-to-cash.\nProfil : 3 à 6 ans d'expérience sur SAP SD, Master en économie.\nFrançais et néerlandais courants, l'anglais est un atout.\nNous cherchons une personne jeune et dynamique.\nLieu : 3 jours par semaine sur site à Wavre."
};
const NL = {
  text: "Projectleider hoogspanning – Hasselt\n\nVoor Netwerk Kempen zoeken we een projectleider voor de vernieuwing van hoogspanningsposten.\nMinimum 7 jaar ervaring in hoogspanningsprojecten.\nKennis van het AREI en ervaring met Primavera P6.\nNederlands: moedertaal; Frans: basiskennis."
};
const EN = {
  text: "Regulatory Affairs Officer, based in Leuven.\nYou bring 3 to 5 years in regulatory affairs for biologics, hands-on eCTD submissions and GMP knowledge.\nEnglish C1 and French B2. Male candidates preferred, young and dynamic team."
};
const v = (value, from) => ({ value, from });
const kw = (concept, fr, nl, en, from) => ({ concept, fr, nl, en, from });
const empty = {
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
const answerOf = out => req =>
  req.step === SEARCH_STEP ? { status: 200, body: envelope(out) } : { status: 200, body: envelope(OUTPUT) };
const asksToday = r => {
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.title, "Data platform engineer");
  assert.equal(r.body.criteria.length, 3);
  assert.equal(r.body.fields.years, 5);
};

test("search 1: both tasks are asked for the same text at the same time, and the answer holds title, criteria, fields and search", async () => {
  const sent: { search?: number; read?: number } = {};
  fake.reply = req => {
    sent[req.step === SEARCH_STEP ? "search" : "read"] = Date.now();
    return { ...answerOf(SEARCH_OUT)(req), delayMs: 400 };
  };
  const t0 = Date.now();
  const r = await call(routes, NAME, BODY);
  const ms = Date.now() - t0;
  asksToday(r);
  assert.ok(sent.search && sent.read, "both tasks are asked");
  assert.ok(
    Math.abs(sent.search - sent.read) < 200,
    `the second task was asked ${Math.abs(sent.search - sent.read)} ms after the first`
  );
  assert.ok(ms < 750, `answered after ${ms} ms: the two calls of 400 ms ran one after the other`);
  assert.equal(searchCalls()[0].body.input.text, BODY.text.trim());
  assert.deepEqual(Object.keys(r.body.search), [
    "location",
    "languages",
    "keywords",
    "pastCompanies",
    "currentCompanies",
    "schools",
    "fieldsOfStudy",
    "years",
    "notes"
  ]);
  assert.deepEqual(r.body.search.location, [v("Ghent", "in Ghent")]);
  assert.deepEqual(r.body.search.years, { min: 5, max: null, from: "at least 5 years with Spark" });
});

test("search 2: plan never reaches the answer", async () => {
  fake.reply = answerOf({ ...SEARCH_OUT, plan: "PLAN-CANARY the model's own reading" });
  const r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.ok(r.body.search, "a search");
  assert.ok(!("plan" in r.body.search) && !("plan" in r.body), "plan is a field of the answer");
  assert.ok(!JSON.stringify(r.body).includes("PLAN-CANARY"), "the plan's text is in the answer");
});

test("search 3: a keyword term over 3 words is dropped; a group left with no term in any language is dropped (French)", async () => {
  fake.reply = answerOf({
    ...SEARCH_OUT,
    ...empty,
    noSearch: false,
    keywords: [
      kw(
        "Order-to-cash",
        ["order-to-cash", "gestion du cycle order to cash"],
        ["order-to-cash"],
        ["order-to-cash", "O2C"],
        "order-to-cash"
      ),
      kw(
        "SAP SD",
        ["module SAP SD de vente"],
        ["SAP SD module voor verkoop"],
        ["SAP SD sales and distribution"],
        "SAP SD"
      )
    ]
  });
  const r = await call(routes, NAME, FR);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.search.keywords, [
    kw("Order-to-cash", ["order-to-cash"], ["order-to-cash"], ["order-to-cash", "O2C"], "order-to-cash")
  ]);
});

test("search 4: every from stands in the text (case and runs of spaces aside), else the value is dropped and years become null (Dutch)", async () => {
  fake.reply = answerOf({
    ...SEARCH_OUT,
    ...empty,
    noSearch: false,
    location: [v("Hasselt", "PROJECTLEIDER  hoogspanning – hasselt"), v("Antwerp", "werkplek Antwerpen")],
    pastCompanies: [v("Netwerk Kempen", "Voor Netwerk Kempen")],
    keywords: [
      kw("AREI", ["RGIE", "AREI"], ["AREI"], ["AREI"], "Kennis van het AREI"),
      kw("Primavera P6", ["Primavera P6"], ["Primavera P6"], ["Primavera P6"], "ervaring met Primavera 6")
    ],
    years: { min: 7, max: null, from: "Minimum zeven jaar ervaring" }
  });
  const r = await call(routes, NAME, NL);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.search.location, [v("Hasselt", "PROJECTLEIDER  hoogspanning – hasselt")]);
  assert.deepEqual(r.body.search.pastCompanies, [v("Netwerk Kempen", "Voor Netwerk Kempen")]);
  assert.deepEqual(
    r.body.search.keywords.map(k => k.concept),
    ["AREI"]
  );
  assert.equal(r.body.search.years, null);
});

test("search 5: a language outside the app's list is dropped, a level outside its five becomes null, and the task gets the app's list", async () => {
  fake.reply = answerOf({
    ...SEARCH_OUT,
    ...empty,
    noSearch: false,
    languages: [
      { value: "Dutch", level: "Native or bilingual proficiency", from: "Nederlands: moedertaal" },
      { value: "Flemish", level: null, from: "Nederlands: moedertaal" },
      { value: "French", level: "basiskennis", from: "Frans: basiskennis" }
    ]
  });
  const r = await call(routes, NAME, NL);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.search.languages, [
    { value: "Dutch", level: "Native or bilingual proficiency", from: "Nederlands: moedertaal" },
    { value: "French", level: null, from: "Frans: basiskennis" }
  ]);
  const sentList = searchCalls()[0].body.input.languageList;
  const lists = languageLists();
  assert.ok(lists);
  assert.deepEqual(sentList, lists.languages);
  assert.equal(sentList.length, 25);
  assert.ok(sentList.includes("Dutch") && sentList.includes("Chinese - Simplified"));
});

test("search 6: noSearch true gives search null", async () => {
  fake.reply = answerOf({ ...SEARCH_OUT, noSearch: true });
  const r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.equal(r.body.search, null);
});

test("search 7: the second step not ready, failing, late or answering a wrong shape gives search null and the rest as today", async () => {
  fake.reply = req =>
    req.step === SEARCH_STEP ? { throws: new StepError(SEARCH_STEP, "no cases") } : answerOf(SEARCH_OUT)(req);
  let r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.equal(r.body.search, null, "not ready");

  fake.reply = req =>
    req.step === SEARCH_STEP
      ? { status: 500, body: { error: { message: "search task down" } } }
      : answerOf(SEARCH_OUT)(req);
  r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.equal(r.body.search, null, "failing");

  fake.reply = req =>
    req.step === SEARCH_STEP ? { status: 200, body: envelope({ something: "else" }) } : answerOf(SEARCH_OUT)(req);
  r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.equal(r.body.search, null, "wrong shape");

  fake.reply = req =>
    req.step === SEARCH_STEP
      ? { status: 200, body: envelope({ ...SEARCH_OUT, keywords: "Spark" }) }
      : answerOf(SEARCH_OUT)(req);
  r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.equal(r.body.search, null, "a list that is not a list");

  const keep = SEARCH_TIMING.timeoutMs;
  SEARCH_TIMING.timeoutMs = 300;
  try {
    fake.reply = req =>
      req.step === SEARCH_STEP ? { status: 200, body: envelope(SEARCH_OUT), delayMs: 1500 } : answerOf(SEARCH_OUT)(req);
    const t0 = Date.now();
    r = await call(routes, NAME, BODY);
    const ms = Date.now() - t0;
    asksToday(r);
    assert.equal(r.body.search, null, "late");
    assert.ok(ms < 1000, `the route waited ${ms} ms for a late search`);
  } finally {
    SEARCH_TIMING.timeoutMs = keep;
  }
});

test("search 8: no value, keyword or note that holds an age, a gender, an origin, a religion, health or family word reaches the answer (English)", async () => {
  fake.reply = answerOf({
    ...SEARCH_OUT,
    ...empty,
    noSearch: false,
    location: [v("Leuven", "based in Leuven"), v("Leuven", "young and dynamic team")],
    languages: [{ value: "English", level: "Full professional proficiency", from: "English C1" }],
    keywords: [
      kw(
        "Regulatory affairs",
        ["affaires réglementaires"],
        ["regulatory affairs"],
        ["regulatory affairs"],
        "regulatory affairs for biologics"
      ),
      kw(
        "Young professional",
        ["jeune professionnel"],
        ["jonge professional"],
        ["young professional"],
        "young and dynamic team"
      ),
      kw("eCTD", ["eCTD", "jeune talent eCTD"], ["eCTD"], ["eCTD"], "eCTD submissions"),
      kw("Gender", ["candidats masculins"], ["mannelijke kandidaten"], ["male candidates"], "Male candidates preferred")
    ],
    years: { min: 3, max: 5, from: "3 to 5 years in regulatory affairs for biologics" },
    notes: [
      "Male candidates preferred by the client.",
      "The client wants a young team.",
      "Nationality not stated.",
      "English is asked at C1."
    ]
  });
  const r = await call(routes, NAME, EN);
  assert.equal(r.status, 200);
  const s = r.body.search;
  assert.deepEqual(s.location, [v("Leuven", "based in Leuven")]);
  assert.deepEqual(s.keywords, [
    kw(
      "Regulatory affairs",
      ["affaires réglementaires"],
      ["regulatory affairs"],
      ["regulatory affairs"],
      "regulatory affairs for biologics"
    ),
    kw("eCTD", ["eCTD"], ["eCTD"], ["eCTD"], "eCTD submissions")
  ]);
  assert.deepEqual(s.notes, ["English is asked at C1."]);
  assert.ok(
    !/young|jeune|jonge|male|mannelijke|masculin|nationality/i.test(JSON.stringify(s)),
    "a protected word is in the search"
  );
});

test("search 9: no log line holds the job description's text: codes, counts and times only", async () => {
  const echo = req =>
    req.step === SEARCH_STEP
      ? { status: 500, body: { error: { message: `cannot read: ${req.input.text}` } } }
      : answerOf(SEARCH_OUT)(req);
  const words = ["Brasserie Orlenne", "order-to-cash", "sur site à Wavre", "jeune et dynamique"];
  fake.reply = echo;
  let r = await call(routes, NAME, FR);
  assert.equal(r.status, 200);
  assert.ok(r.logs.length > 0, "the failed search is logged");
  for (const w of words) assert.ok(!r.logs.some(l => l.includes(w)), `a log line holds "${w}": ${r.logs.join(" | ")}`);

  fake.reply = answerOf({
    ...SEARCH_OUT,
    ...empty,
    noSearch: false,
    location: [v("Wavre", "sur site à Wavre")],
    keywords: [kw("Order-to-cash", ["order-to-cash"], ["order-to-cash"], ["order-to-cash"], "order-to-cash")]
  });
  r = await call(routes, NAME, FR);
  assert.equal(r.body.search.location.length, 1);
  assert.ok(
    r.logs.some(l =>
      /need-to-search: req=test-req ok location=1 languages=0 keywords=1 years=0 dropped=none ms=\d+/.test(l)
    ),
    r.logs.join(" | ")
  );
  for (const w of words) assert.ok(!r.logs.some(l => l.includes(w)), `a log line holds "${w}"`);
});

/* Its name is searchFields: `fields` is read-need's own answer and stays as it was. ---- */
test("G9 read-need answers searchFields (the search as criteria) next to search; fields stays read-need's own", async () => {
  const r = await call(routes, NAME, BODY);
  asksToday(r);
  assert.deepEqual(r.body.searchFields, {
    loc: { inc: ["Ghent"] },
    lang: { inc: ["French"] },
    key: { inc: ["Spark", "Apache Spark"], groups: [["Spark", "Apache Spark"]], labels: ["Spark"] },
    years: { inc: [], range: { min: 5, max: null } }
  });
  for (const k of ["location", "jobTitles", "years", "industries", "languages", "skills"])
    assert.ok(k in r.body.fields, `fields.${k} is still read-need's`);
  fake.reply = answerOf({ ...SEARCH_OUT, noSearch: true });
  const none = await call(routes, NAME, BODY);
  assert.equal(none.body.search, null);
  assert.deepEqual(none.body.searchFields, {});
  fake.reply = req =>
    req.step === SEARCH_STEP ? { throws: new StepError(SEARCH_STEP, "no cases") } : answerOf(SEARCH_OUT)(req);
  const unset = await call(routes, NAME, BODY);
  assert.deepEqual([unset.body.search, unset.body.searchFields], [null, {}]);
});
