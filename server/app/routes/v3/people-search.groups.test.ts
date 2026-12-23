// The query is built the way the run route builds it (criteriaOf, then
// widenQuery with no widen: people-run.ts queryOf) and, for the answer, through the app's router over HTTP with the vendor faked.
// Invented words only; nothing is sent to the vendor. PEOPLE_SEARCH_FILE=<absolute path> tests another copy (a mutant must go red).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
/* The key files named here do not
   exist (a test that needs a key names its own invented one); any address outside 127.0.0.1 throws. This file drives the People Data Labs path: it names it. */
process.env.APP_PEOPLE_VENDOR = "pdl";
process.env.APP_PDL_KEY_FILE = new URL("./no-such-pdl-key-file", import.meta.url).pathname;
process.env.APP_RENIDLY_KEY_FILE = new URL("./no-such-renidly-key-file", import.meta.url).pathname;
{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.PEOPLE_SEARCH_FILE || path.join(HERE, "people-search.ts");
const PS = await import(pathToFileURL(FILE).href);
const { createAppRouter } = await import(pathToFileURL(path.join(HERE, "../../router.ts")).href);

/* The fields of point 2 of the contract, written out here (not read from the module): a keyword is looked for in these and no other. */
const FIELDS = ["job_title.text", "summary", "skills", "experience.title.name.text", "experience.summary"];
const phrase = (f, w) => ({ match_phrase: { [f]: w } });
const condition = words => ({ bool: { should: words.flatMap(w => FIELDS.map(f => phrase(f, w.toLowerCase()))) } });

/* A body as the page sends it (screen-searches.js pdlBody): the old keys plus fields. */
const body = (fields, keys = {}) => ({
  criteria: {
    titles: [],
    skills: [],
    locations: [],
    companies: [],
    languages: [],
    industries: [],
    keywords: [],
    yearsMin: null,
    ...keys,
    fields
  },
  size: 5
});
/** The vendor query of a body, built as people-run.ts builds it. */
const runQuery = b => {
  const { c } = PS.criteriaOf(b);
  return PS.widenQuery(c, null, []);
};
const isKey = clause => JSON.stringify(clause).includes('"experience.summary"');
const keyMust = q => q.bool.must.filter(isKey);
const otherMust = q => q.bool.must.filter(c => !isKey(c));

const TENDER = ["tender", "appel d'offres", "aanbesteding"];
const PROCURE = ["public procurement", "marchés publics", "overheidsopdrachten"];
const PLACE_LANG = { loc: { inc: ["Belgium"] }, lang: { inc: ["Dutch", "French"] } };

test("G1 two groups send two must conditions, one per group, and every other field its condition as today", () => {
  const withGroups = runQuery(
    body(
      { ...PLACE_LANG, key: { inc: [...TENDER, ...PROCURE], groups: [TENDER, PROCURE] } },
      { keywords: [...TENDER, ...PROCURE] }
    )
  );
  assert.deepEqual(keyMust(withGroups), [condition(TENDER), condition(PROCURE)]);
  const without = runQuery(body({ ...PLACE_LANG }));
  assert.deepEqual(otherMust(withGroups), without.bool.must, "the place and language conditions are today's");
  assert.equal(withGroups.bool.must.length, without.bool.must.length + 2);
  /* a keyword given outside the groups (a word typed by hand) is one more group: today's meaning of inc */
  const loose = runQuery(body({ key: { inc: [...TENDER, "Bid manager"], groups: [TENDER] } }));
  assert.deepEqual(keyMust(loose), [condition(TENDER), condition(["Bid manager"])]);
});

test("G2 each keyword condition looks in the five fields of point 2 and in no other (groups, inc alone, left-out words)", () => {
  const leafFields = clauses => [...new Set(clauses.map(c => Object.keys(c.match_phrase)[0]))].sort();
  const q = runQuery(body({ key: { inc: ["kubernetes"], groups: [["kubernetes", "k8s"]], exc: ["helpdesk"] } }));
  for (const c of keyMust(q)) {
    for (const leaf of c.bool.should) assert.deepEqual(Object.keys(leaf), ["match_phrase"], JSON.stringify(leaf));
    assert.deepEqual(leafFields(c.bool.should), [...FIELDS].sort());
  }
  const inc = runQuery(body({ key: { inc: ["kubernetes"] } }));
  assert.deepEqual(leafFields(keyMust(inc)[0].bool.should), [...FIELDS].sort());
  assert.deepEqual(leafFields(q.bool.must_not), [...FIELDS].sort());
  assert.deepEqual(
    PS.FIELD_MAP.key.vendor.map(v => v.split(" ")[0]),
    ["job_title", "summary", "skills", "experience.title.name", "experience.summary"],
    "the field map names the same five"
  );
});

test("G3 inc alone (no groups) gives ONE condition holding every keyword over the same fields", () => {
  const q = runQuery(body({ key: { inc: ["SAP SD", "Order-to-cash", "O2C"] } }, { keywords: ["SAP SD"] }));
  assert.deepEqual(keyMust(q), [condition(["SAP SD", "Order-to-cash", "O2C"])]);
  const empty = runQuery(body({ loc: { inc: ["Belgium"] }, key: { inc: ["SAP SD"], groups: [[], ["  "]] } }));
  assert.deepEqual(keyMust(empty), [condition(["SAP SD"])], "groups that are all empty: inc keeps its meaning");
});

/* ---- G4: the limits, through the app's router (the answer) and as the run route builds the query ---- */
let server, base, root;
const sent: { query?: unknown }[] = [];
const realFetch = globalThis.fetch;
const saved: { [name: string]: string | undefined } = {};
before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "app-groups-root-"));
  fs.symlinkSync(FILE, path.join(root, "people-search.ts"));
  for (const k of ["APP_PDL_LIVE_FILE", "APP_PDL_KEY_FILE", "APP_PDL_LIVE", "APP_PDL_KEY"]) saved[k] = process.env[k];
  fs.writeFileSync(path.join(root, "pdl.live"), "");
  fs.writeFileSync(path.join(root, "pdl.key"), "invented-groups-key");
  process.env.APP_PDL_LIVE_FILE = path.join(root, "pdl.live");
  process.env.APP_PDL_KEY_FILE = path.join(root, "pdl.key");
  delete process.env.APP_PDL_LIVE;
  delete process.env.APP_PDL_KEY;
  globalThis.fetch = async (u: string | URL | Request, init: RequestInit | undefined) => {
    if (String(u) !== PS.VENDOR_URL) return realFetch(u, init);
    sent.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ status: 404, error: { type: "not_found", message: "none" } }), {
      status: 404
    });
  };
  const router = await createAppRouter({ db: null, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "people-search.ts loads in the router");
  server = http.createServer((req, res) => {
    assert.ok(req.url);
    router.handle(req, res, new URL(req.url, "http://127.0.0.1"));
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
after(async () => {
  globalThis.fetch = realFetch;
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(r);
    });
  if (root) fs.rmSync(root, { recursive: true, force: true });
});
const search = async b => {
  sent.length = 0;
  const r = await realFetch(`${base}/api/v3/people-search`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" },
    body: JSON.stringify(b)
  });
  return { status: r.status, json: await r.json(), query: sent[0] ? sent[0].query : null };
};

test("G6 titles stay a must, unchanged, beside groups; a search with groups and no title has no title condition", () => {
  const titled = runQuery(body({ titles: { inc: ["Bid manager"] }, key: { groups: [TENDER, PROCURE] } }));
  const titleOnly = runQuery(body({ titles: { inc: ["Bid manager"] } }));
  assert.deepEqual(otherMust(titled), titleOnly.bool.must, "the title condition is today's");
  assert.deepEqual(
    titled.bool.must[0],
    phrase("job_title.text", "bid manager"),
    "the title is the first must, a phrase on the title"
  );
  const untitled = runQuery(body({ key: { groups: [TENDER, PROCURE] } }));
  assert.deepEqual(untitled.bool.must, [condition(TENDER), condition(PROCURE)], "only the two keyword conditions");
});
