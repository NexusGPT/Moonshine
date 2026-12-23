// POST /api/v3/person/full reads the pay-once store first and pays at most one profile
// read. renidly is the FAKE on a free local port (adapters/renidly/fixtures/fake-renidly.mjs) and every call to it is counted; the key file named
// here holds an invented key; any fetch outside 127.0.0.1 throws. Invented people only.
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { ApiError, ERROR_STATUS } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const PS = await import(pathToFileURL(path.join(here, "people-search.ts")).href);
/* the route file is NEW in this round: on a commit without it, every test below fails on its first assertion, not on an import */
/** What the route answers, as the tests read it. */
type Full = {
  credits?: number;
  stored?: boolean;
  readAt?: string | null;
  person?: {
    headline?: string;
    title?: string;
    company?: string;
    location?: string;
    experience: unknown[];
    education: unknown[];
    skills: string[];
    languages: string[];
  };
  code?: string;
  message?: string;
};
let PF: { routes: { method: string; path: string; handler: (ctx: object) => Promise<Full> }[] } | null = null;
try {
  PF = await import(pathToFileURL(path.join(here, "person-full.ts")).href);
} catch (e) {
  PF = null;
}
const FIX = path.join(here, "../../../../connectors/people-search/renidly/lib/fixtures");
const { startFake, record } = await import(pathToFileURL(path.join(FIX, "fake-renidly.ts")).href);

const PATH = "/api/v3/person/full";
const STORE = "@server/people-full.",
  ASK = "@server/people.ask.";
/** The state table as Postgres answers it: one winner for a claim, merged parts, the store read by key and by handle. */
function fakeDb() {
  const rows = new Map();
  return {
    rows,
    query: async (sql, params) => {
      const s = sql.replace(/\s+/g, " ").trim(),
        k = params && params[0],
        now = new Date(Date.now()).toISOString(),
        one = { rows: [{ "?column?": 1 }] };
      const cur = () => (rows.has(k) ? JSON.parse(rows.get(k)) : null);
      if (
        s ===
        "insert into app_state (key, value) values ($1, jsonb_build_object('holder', $2::text, 'at', now())) on conflict (key) do nothing returning 1"
      ) {
        if (rows.has(k)) return { rows: [] };
        rows.set(k, JSON.stringify({ holder: params[1], at: now }));
        return one;
      }
      if (
        s ===
        "update app_state set value = jsonb_build_object('holder', $2::text, 'at', now()) where key = $1 and (value->>'at')::timestamptz < now() - interval '180 seconds' returning 1"
      ) {
        const v = cur();
        if (v && typeof v.at === "string" && Date.parse(v.at) < Date.now() - 180000) {
          rows.set(k, JSON.stringify({ holder: params[1], at: now }));
          return one;
        }
        return { rows: [] };
      }
      if (
        s ===
        "update app_state set value = jsonb_set(value, '{at}', to_jsonb(now())) where key = $1 and value->>'holder' = $2 returning 1"
      ) {
        const v = cur();
        if (v && v.holder === params[1]) {
          rows.set(k, JSON.stringify({ ...v, at: now }));
          return one;
        }
        return { rows: [] };
      }
      if (s === "delete from app_state where key = $1 and value->>'holder' = $2") {
        const v = cur();
        if (v && v.holder === params[1]) rows.delete(k);
        return { rows: [] };
      }
      if (s === "select key, value from app_state where key = any($1::text[])")
        return { rows: k.filter(x => rows.has(x)).map(key => ({ key, value: JSON.parse(rows.get(key)) })) };
      if (
        s ===
        "select key, value from app_state where left(key, length($1)) = $1 and lower(value->'person'->>'handle') = $2 limit 1"
      ) {
        return {
          rows: [...rows]
            .filter(
              ([x, v]) =>
                x.startsWith(k) && String((JSON.parse(v).person || {}).handle || "").toLowerCase() === params[1]
            )
            .slice(0, 1)
            .map(([key, v]) => ({ key, value: JSON.parse(v) }))
        };
      }
      if (s === "select count(*) as n from unnest($1::text[]) t where to_regclass(t) is not null")
        return { rows: [{ n: k.length }] }; /* the copy's tables are made */
      if (s === "select p.linkedin_url from crm_person p where p.id = $1 and p.removed_at is null")
        return { rows: COPY.has(k) ? [{ linkedin_url: COPY.get(k) }] : [] };
      if (/^select value from app_state where key = \$1/.test(s))
        return { rows: rows.has(k) ? [{ value: JSON.parse(rows.get(k)) }] : [] };
      if (/insert into app_state/.test(s) && /app_state\.value \|\| excluded\.value/.test(s)) {
        const c = rows.has(k) ? JSON.parse(rows.get(k)) : {};
        rows.set(k, JSON.stringify({ ...c, ...JSON.parse(params[1]) }));
        return { rows: [] };
      }
      if (/insert into app_state/.test(s) && /excluded\.value/.test(s)) {
        rows.set(k, params[1]);
        return { rows: [] };
      }
      if (/insert into app_state/.test(s)) {
        const c = rows.has(k) ? JSON.parse(rows.get(k)) : { records: [] };
        c.records.push(JSON.parse(params[1]));
        rows.set(k, JSON.stringify(c));
        return { rows: [] };
      }
      throw new Error("the fake database does not know: " + s.slice(0, 80));
    }
  };
}
let db, F;
/* the copy of CRM, invented: person id -> CRM's own LinkedIn link (null: CRM has none; the person may have a link read from a file) */
const COPY = new Map([
  ["candidate:101", "https://www.linkedin.com/in/inv-handle-1"],
  ["candidate:102", null]
]);
const SIGNED = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-pf" };
async function http(
  body: unknown,
  headers: { [name: string]: string } = SIGNED
): Promise<{ status: number; json: Full }> {
  const r = PF && PF.routes.find(x => x.method === "POST" && x.path === PATH);
  assert.ok(r, "the route POST /api/v3/person/full exists");
  const ctx = {
    req: { headers },
    res: {},
    requestId: "pf",
    twin: false,
    params: {},
    query: new URLSearchParams(""),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  try {
    return { status: 200, json: await r.handler(ctx) };
  } catch (e) {
    if (e instanceof ApiError) return { status: ERROR_STATUS[e.code], json: { code: e.code, message: e.message } };
    throw e;
  }
}
const ENV = [
  "APP_PEOPLE_VENDOR",
  "APP_RENIDLY_BASE",
  "APP_RENIDLY_KEY_FILE",
  "APP_RENIDLY_API_KEY",
  "APP_PDL_LIVE",
  "APP_PDL_LIVE_FILE",
  "APP_PDL_KEY_FILE",
  "APP_PDL_KEY",
  "CRM_MODE",
  "APP_KEYS_SECRET"
];
const saved: { [name: string]: string | undefined } = {};
const realFetch = globalThis.fetch;
before(async () => {
  for (const k of ENV) saved[k] = process.env[k];
  F = await startFake();
});
after(async () => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await F.stop();
});
beforeEach(() => {
  db = fakeDb();
  F.calls.length = 0;
  F.script.length = 0;
  F.records.clear();
  for (const k of ENV) delete process.env[k];
  process.env.APP_PEOPLE_VENDOR = "renidly";
  process.env.APP_RENIDLY_BASE = F.base;
  process.env.APP_RENIDLY_KEY_FILE = path.join(FIX, "invented-renidly.key");
  process.env.APP_PDL_LIVE = "1";
  process.env.APP_PDL_LIVE_FILE = path.join(FIX, "no-such-switch-file");
  process.env.APP_PDL_KEY_FILE = path.join(FIX, "no-such-pdl-key");
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
    throw new Error("an outside call in a test: refused");
  };
  for (let i = 0; i < 6; i++) F.records.set("inv-handle-" + i, record(i));
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const LI = i => "https://www.linkedin.com/in/inv-handle-" + i + "/";
const RECORD = /\/people\/profile$/;
const calls = () => F.calls.filter(c => RECORD.test(c.path)).length;
const usage = () => (db.rows.has(PS.usageKey()) ? JSON.parse(db.rows.get(PS.usageKey())).records : []);
const storedOf = id => (db.rows.has(STORE + id) ? JSON.parse(db.rows.get(STORE + id)) : null);
const body = (i, extra = {}) => ({ personId: "sample:" + i, linkedin: LI(i), ...extra });
const NEVER = /pics\.invalid|"gender"|"birthYear"|"birthDate"|"age"|"raw"|"photo"/;

test("G3 not stored: ONE profile call by handle, credits 1, the record stored in the pay-once store, one usage record", async () => {
  const r = await http(body(3));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(calls(), 1, "one paid read");
  assert.equal(F.calls[0].q.handle, "inv-handle-3", "asked by handle");
  assert.equal(r.json.credits, 1);
  assert.equal(r.json.stored, false);
  const s = storedOf("rn-inv-3");
  assert.ok(s && s.full === true && s.person && s.person.handle === "inv-handle-3", "kept under the vendor's id");
  assert.ok(typeof s.readAt === "string" && s.readAt === r.json.readAt, "the read time is kept and answered");
  const u = usage();
  assert.equal(u.length, 1);
  assert.equal(u[0].kind, "record");
  assert.equal(u[0].credits, 1);
});
test("G4 what the answer holds: headline, role, company, place, experience, education, skills, languages; never a picture, a gender, a birth date, an age, the raw record", async () => {
  const r = await http(body(2)),
    p = r.json.person;
  assert.equal(r.status, 200);
  assert.ok(p);
  assert.equal(p.headline, "Invented engineer 2");
  assert.ok(p.title && p.company && p.location);
  assert.equal(p.experience.length, 3);
  assert.equal(p.education.length, 1);
  assert.deepEqual(p.skills, ["Invented Skill A", "Invented Skill B"]);
  assert.deepEqual(p.languages, ["Dutch", "English"]);
  assert.doesNotMatch(JSON.stringify(r.json), NEVER);
});
test("G3 stored by vendor id: 0 calls, credits 0, no usage record", async () => {
  await http(body(1));
  F.calls.length = 0;
  db.rows.delete(PS.usageKey());
  const r = await http(body(1, { personId: "rn-inv-1" }));
  assert.equal(r.status, 200);
  assert.equal(calls(), 0, "no paid read");
  assert.equal(r.json.credits, 0);
  assert.equal(r.json.stored, true);
  assert.equal(usage().length, 0);
});
test("G3 stored by the search list (vendor id unknown here): found by LinkedIn handle, 0 calls, credits 0", async () => {
  db.rows.set(
    STORE + "rn-inv-4",
    JSON.stringify({
      full: true,
      person: {
        id: "rn-inv-4",
        handle: "Inv-Handle-4",
        /* the vendor's case: the handle matches in any case */ headline: "Kept by a search list",
        experience: []
      },
      readAt: "2026-12-07T10:00:00.000Z"
    })
  );
  const r = await http(body(4));
  assert.equal(r.status, 200);
  assert.equal(calls(), 0);
  assert.equal(r.json.credits, 0);
  assert.equal(r.json.person?.headline, "Kept by a search list");
  assert.equal(r.json.readAt, "2026-12-07T10:00:00.000Z");
});
test("G3 two requests at the same moment: ONE paid read, one answer credits 1, the other credits 0", async () => {
  const [a, b] = await Promise.all([http(body(5)), http(body(5))]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(calls(), 1, "one paid read for two presses");
  assert.deepEqual([a.json.credits, b.json.credits].sort(), [0, 1]);
});
test("G3 the same person asked from a search list at that moment (its claim held): no call here, the stored record answered, credits 0", async () => {
  db.rows.set(ASK + "rn-inv-0.record", JSON.stringify({ holder: "a-search-list", at: new Date().toISOString() }));
  setTimeout(() => {
    db.rows.set(
      STORE + "rn-inv-0",
      JSON.stringify({
        full: true,
        person: { id: "rn-inv-0", handle: "inv-handle-0", headline: "Read by the list" },
        readAt: "2026-12-08T01:00:00.000Z"
      })
    );
    db.rows.delete(ASK + "rn-inv-0.record");
  }, 500);
  const r = await http(body(0, { personId: "x", vendorId: "rn-inv-0" }));
  assert.equal(r.status, 200);
  assert.equal(calls(), 0);
  assert.equal(r.json.credits, 0);
  assert.equal(r.json.person?.headline, "Read by the list");
});
test("G5 the paid search switched off: a plain sentence, no call, nothing stored", async () => {
  delete process.env.APP_PDL_LIVE;
  const r = await http(body(3));
  assert.equal(r.status, 503);
  assert.equal(
    r.json.message,
    "The paid people search is switched off on this server. Nothing was read and no credit was used."
  );
  assert.equal(calls(), 0);
  assert.equal(storedOf("rn-inv-3"), null);
});
test("G5 no key: a plain sentence, no call", async () => {
  process.env.APP_RENIDLY_KEY_FILE = path.join(FIX, "no-such-renidly.key");
  const r = await http(body(3));
  assert.equal(r.status, 503);
  assert.equal(r.json.message, "The people search has no key on this server. Nothing was read and no credit was used.");
  assert.equal(calls(), 0);
});
test("G5 out of credits: a plain sentence, the usage record counts 0 credits, nothing stored", async () => {
  F.script.push({ status: 402, body: { success: false, message: "Insufficient credits" } });
  const r = await http(body(3));
  assert.equal(r.status, 422);
  assert.equal(r.json.message, "The people search has no credits left. Nothing was read.");
  assert.equal(calls(), 1);
  assert.equal(usage()[0].credits, 0);
  assert.equal(storedOf("rn-inv-3"), null);
});
test("G5 the address finds nobody: a plain sentence, 0 credits counted", async () => {
  const r = await http({ personId: "sample:9", linkedin: "https://www.linkedin.com/in/inv-nobody-here" });
  assert.equal(r.status, 404);
  assert.equal(r.json.message, "LinkedIn has nobody at this address. No credit was used.");
  assert.equal(calls(), 1);
  assert.equal(usage()[0].credits, 0);
});
test("G5 the provider does not answer (a 500, then a closed port): a plain sentence, 0 credits, nothing stored", async () => {
  F.script.push({ status: 500, body: { success: false, message: "down" } });
  const a = await http(body(3));
  assert.equal(a.status, 503);
  assert.equal(
    a.json.message,
    "The people search did not answer. Nothing was read and no credit was used. Try again in a moment."
  );
  assert.equal(usage()[0].credits, 0);
  process.env.APP_RENIDLY_BASE = "http://127.0.0.1:9/api/data/v1";
  const b = await http(body(3));
  assert.equal(b.status, 503);
  assert.equal(b.json.message, a.json.message);
  assert.equal(storedOf("rn-inv-3"), null);
});
test("G1 G6 a person with no LinkedIn address: refused with no call; an address read from a file: refused with no call", async () => {
  const a = await http({ personId: "sample:1" });
  assert.equal(a.status, 422);
  assert.equal(a.json.message, "No LinkedIn address on this person.");
  assert.equal(calls(), 0);
  const b = await http(body(1, { linkedinFrom: "file" }));
  assert.equal(b.status, 422);
  assert.match(String(b.json.message), /read from a file/);
  assert.equal(calls(), 0);
});
test("G6 a signed-out caller: refused 401 with no call", async () => {
  const r = await http(body(3), {});
  assert.equal(r.status, 401);
  assert.equal(calls(), 0);
});
test("G2 the free look (GET): not stored -> stored false; after a read -> stored true with the person and its date; never a vendor call", async () => {
  const look = async i => {
    const r = PF && PF.routes.find(x => x.method === "GET" && x.path === PATH);
    assert.ok(r, "the route GET /api/v3/person/full exists");
    const ctx = {
      req: { headers: SIGNED },
      res: {},
      requestId: "pf",
      twin: false,
      params: {},
      query: new URLSearchParams({ personId: "sample:" + i, linkedin: LI(i) }),
      db,
      readJson: async () => null,
      json: () => {},
      fail: (c, m, f = null) => {
        throw new ApiError(c, m, f);
      }
    };
    return r.handler(ctx);
  };
  assert.deepEqual(await look(2), { stored: false });
  assert.equal(calls(), 0);
  const r = await http(body(2));
  assert.equal(calls(), 1);
  const s = await look(2);
  assert.equal(s.stored, true);
  assert.equal(s.credits, 0);
  assert.equal(s.readAt, r.json.readAt);
  assert.equal(s.person?.headline, "Invented engineer 2");
  assert.equal(calls(), 1);
  assert.doesNotMatch(JSON.stringify(s), NEVER);
});
test("G1 G4 a person of the copy (real mode): CRM's own link is read from the copy (the page's link is not used); no CRM link: refused with no call; not in the copy: 404", async () => {
  process.env.CRM_MODE = "real";
  const a = await http({
    personId: "candidate:101",
    linkedin: "https://www.linkedin.com/in/inv-handle-2",
    linkedinFrom: "crm"
  });
  assert.equal(a.status, 200, JSON.stringify(a.json));
  assert.equal(calls(), 1);
  assert.equal(F.calls[0].q.handle, "inv-handle-1", "the copy's link, not the page's");
  const b = await http({
    personId: "candidate:102",
    linkedin: "https://www.linkedin.com/in/inv-handle-3",
    linkedinFrom: "file"
  });
  assert.equal(b.status, 422);
  assert.equal(b.json.message, "No LinkedIn address on this person.");
  assert.equal(calls(), 1);
  const c = await http({ personId: "candidate:103", linkedin: LI(3) });
  assert.equal(c.status, 404);
  assert.equal(calls(), 1);
});
test("G6 no personId: refused 400 with no call", async () => {
  const r = await http({ linkedin: LI(3) });
  assert.equal(r.status, 400);
  assert.equal(calls(), 0);
});
