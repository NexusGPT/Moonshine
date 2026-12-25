// Each key test reaches a fake provider on
// 127.0.0.1 only; every key file named does not exist; every key is invented; an address outside 127.0.0.1 throws.
import { test, before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const FX = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const { INVENTED, NO_FILE, SECRET_A, SECRET_B, fakeDb, startProviders, guardFetch, sealForTest } = FX;
const guard = guardFetch();
process.env.APP_RENIDLY_KEY_FILE = NO_FILE("renidly.key");
process.env.APP_RENIDLY_API_KEY = INVENTED.renidlySetting;
process.env.APP_PDL_KEY_FILE = NO_FILE("pdl.key");
delete process.env.APP_PDL_KEY;
process.env.APP_UNIPILE_KEY_FILE = NO_FILE("unipile.key");
delete process.env.APP_UNIPILE_KEY;
delete process.env.APP_UNIPILE_API_KEY;
delete process.env.APP_UNIPILE_DSN;
delete process.env.APP_PEOPLE_VENDOR;
delete process.env.CRM_MODE;
const ADMIN = "u-inv-admin",
  MEMBER = "u-inv-member";
const STORE_KEY = "@server/provider-keys";
/* The cards and the Connect window calls run on the contracts' fixture connectors (server/connectors/fixtures/settings.yaml). */
process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
/* The search follows the Connections default only when the settings name a paid people search (renidly or pdl): its status is read so. */
const PAID_SETTINGS = "server/app/found/settings-renidly.test.yaml";
async function paidStatus(base) {
  const { forgetSettings } = await import("../../../settings/load.ts");
  const s = process.env.MOONSHINE_SETTINGS;
  process.env.MOONSHINE_SETTINGS = PAID_SETTINGS;
  forgetSettings();
  try {
    return await ask(base, "GET", "/api/v3/people-search/status");
  } finally {
    process.env.MOONSHINE_SETTINGS = s;
    forgetSettings();
  }
}
const CONNECTOR_KEYS = "@server/connector-keys";
const ENV_CRM = "MOONSHINE_KEY_CRM_FIXTURE";
/* Invented keys of the fixture connectors. */
const TYPED_CRM = "inv-fixture-crm-typed-key-5521",
  ENV_COPY_CRM = "inv-fixture-crm-env-key-8841";

const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const PS = await import(pathToFileURL(path.join(here, "people-search.ts")).href);

let P;
const servers: http.Server[] = [];
/** One Moonshine server over a database object: { url, stop }. */
async function serve(db) {
  const router = await createAppRouter({ db, twin: false, roots: [here] });
  const s = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(ok => s.listen(0, "127.0.0.1", () => ok(undefined)));
  servers.push(s);
  return `http://127.0.0.1:${portOf(s)}`;
}
async function ask(
  base: string,
  method: string,
  p: string,
  { user = ADMIN, body, headers = {} }: { user?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const r = await fetch(base + p, {
    method,
    headers: {
      "x-vibe-auth-via": "session",
      "x-vibe-user-id": user,
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  return { status: r.status, text, body: text ? JSON.parse(text) : null };
}
const lines: string[] = [];
const o = { log: console.log, error: console.error, warn: console.warn };
before(async () => {
  P = await startProviders();
  process.env.APP_RENIDLY_BASE = P.renidlyBase;
  process.env.APP_PDL_BASE = P.pdlBase;
  for (const k of Object.keys(o))
    console[k] = (...a) => {
      lines.push(a.map(String).join(" "));
    };
});
after(async () => {
  Object.assign(console, o);
  for (const s of servers) await new Promise(ok => s.close(ok));
  await P.stop();
  guard.restore();
});
beforeEach(() => {
  P.calls.length = 0;
  lines.length = 0;
  process.env.APP_KEYS_SECRET = SECRET_A;
  process.env.APP_ADMIN_USERS = ADMIN;
  process.env.APP_UNIPILE_DSN = P.unipileDsn;
});
const noKeyIn = t => {
  for (const k of Object.values(INVENTED)) assert.ok(!t.includes(k), "no key in " + t.slice(0, 80));
};

test("V3a the list: seven providers with kind, state, source, default and what this person may do; never a key", async () => {
  const base = await serve(fakeDb());
  const r = await ask(base, "GET", "/api/v3/connections", { user: MEMBER });
  assert.equal(r.status, 200, r.text);
  const by = Object.fromEntries(r.body.providers.map(p => [p.id, p]));
  assert.deepEqual(Object.keys(by), ["renidly", "pdl", "unipile", "crm", "hubspot", "salesforce", "linkup"]);
  assert.deepEqual(
    [by.renidly.kind, by.pdl.kind, by.unipile.kind, by.crm.kind, by.hubspot.kind, by.linkup.kind],
    ["people search", "people search", "messages", "crm", "crm", "messages"]
  );
  assert.deepEqual(
    [by.renidly.state, by.renidly.from, by.renidly.default],
    ["connected", "a setting of the server", true]
  );
  assert.deepEqual([by.pdl.state, by.pdl.from, by.pdl.default], ["no key", "none", false]);
  for (const s of ["hubspot", "salesforce", "linkup"]) assert.deepEqual([by[s].state, by[s].can], ["soon", []]);
  assert.equal(by.crm.state, "no key");
  assert.match(by.crm.link, /sample data/);
  assert.deepEqual(by.renidly.can, [], "a member may do nothing");
  assert.equal(r.body.me.admin, false);
  noKeyIn(r.text);
  const a = await ask(base, "GET", "/api/v3/connections");
  assert.deepEqual(a.body.providers.find(p => p.id === "pdl").can, ["put-key"], "an admin may type the PDL key");
});

test("V3b PUT a key: one test call; a refused key is not kept and says why; a good key is kept sealed with its last 4", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const bad = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdlBad } });
  assert.equal(bad.status, 422, bad.text);
  assert.match(bad.body.error.message, /refused this key/);
  assert.equal(P.calls.length, 1, "one call for the refused key");
  assert.equal(db.rows.get(STORE_KEY), undefined, "nothing kept");
  const good = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  assert.equal(good.status, 200, good.text);
  assert.equal(P.calls.length, 2, "one call for the good key");
  assert.equal(P.calls[1].path, "/v5/person/search");
  assert.equal(JSON.parse(P.calls[1].body).size, 1);
  assert.deepEqual(
    [good.body.provider.state, good.body.provider.from, good.body.provider.last4],
    ["connected", "typed here", INVENTED.pdl.slice(-4)]
  );
  const raw = JSON.stringify(db.rows.get(STORE_KEY));
  assert.ok(!raw.includes(INVENTED.pdl), "the stored row does not hold the key in the clear");
  assert.equal(db.rows.get(STORE_KEY).pdl.by, ADMIN);
  /* a fresh nonce for each write: the same key typed twice gives two different boxes */
  const n1 = db.rows.get(STORE_KEY).pdl.box.n;
  await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  assert.notEqual(db.rows.get(STORE_KEY).pdl.box.n, n1);
  assert.equal((await PS.vendorAccess(db)).key, INVENTED.pdl, "the server's own caller now gets it");
  const u = await ask(base, "PUT", "/api/v3/connections/unipile/key", { body: { key: INVENTED.unipile } });
  assert.equal(u.status, 200, u.text);
  assert.equal(P.calls.at(-1).path, "/api/v1/accounts");
  const r = await ask(base, "PUT", "/api/v3/connections/renidly/key", { body: { key: INVENTED.renidly } });
  assert.equal(r.status, 200, r.text);
  assert.equal(P.calls.at(-1).path, "/api/data/v1/skills/search", "the key test costs no credit");
  for (const t of [bad.text, good.text, u.text, r.text, ...lines]) noKeyIn(t);
  for (const p of ["hubspot", "crm"])
    assert.equal((await ask(base, "PUT", `/api/v3/connections/${p}/key`, { body: { key: "x" } })).status, 422);
});

test("V3c DELETE a typed key: the server falls back to its setting", async () => {
  const db = fakeDb(),
    base = await serve(db);
  await ask(base, "PUT", "/api/v3/connections/renidly/key", { body: { key: INVENTED.renidly } });
  const d = await ask(base, "DELETE", "/api/v3/connections/renidly/key");
  assert.equal(d.status, 200, d.text);
  assert.deepEqual([d.body.provider.from, d.body.provider.last4], ["a setting of the server", null]);
  assert.equal((await ask(base, "DELETE", "/api/v3/connections/renidly/key")).status, 404);
});

test("V3d PUT the default: only a provider with a key; the search then uses it", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const no = await ask(base, "PUT", "/api/v3/connections/default", {
    body: { kind: "people search", provider: "pdl" }
  });
  assert.equal(no.status, 422, no.text);
  assert.match(no.body.error.message, /has no key/);
  await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  const yes = await ask(base, "PUT", "/api/v3/connections/default", {
    body: { kind: "people search", provider: "pdl" }
  });
  assert.equal(yes.status, 200, yes.text);
  assert.deepEqual(yes.body.defaults, { people: "pdl" });
  const st = await paidStatus(base);
  assert.equal(st.body.source, "pdl");
  const list = await ask(base, "GET", "/api/v3/connections");
  assert.deepEqual(
    list.body.providers.filter(p => p.default && p.kind === "people search").map(p => p.id),
    ["pdl"]
  );
});

test("V3e POST a test of the stored key: one call, works or not", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const t = await ask(base, "POST", "/api/v3/connections/renidly/test");
  assert.equal(t.status, 200, t.text);
  assert.deepEqual([t.body.works, t.body.from], [true, "a setting of the server"]);
  assert.equal(P.calls.length, 1);
  const n = await ask(base, "POST", "/api/v3/connections/pdl/test");
  assert.equal(n.status, 422, n.text);
});

test("V4 writes: admins only; nobody named answers 403 with a reason; every write is one log line without the key", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const m = await ask(base, "PUT", "/api/v3/connections/pdl/key", { user: MEMBER, body: { key: INVENTED.pdl } });
  assert.equal(m.status, 403);
  assert.match(m.body.error.message, /only an admin/);
  delete process.env.APP_ADMIN_USERS;
  const writes: [string, string, unknown?][] = [
    ["PUT", "/api/v3/connections/pdl/key", { key: INVENTED.pdl }],
    ["DELETE", "/api/v3/connections/pdl/key"],
    ["PUT", "/api/v3/connections/default", { provider: "renidly" }],
    ["POST", "/api/v3/connections/renidly/test"]
  ];
  for (const [method, p, body] of writes) {
    const r = await ask(base, method, p, { body });
    assert.equal(r.status, 403, `${method} ${p}`);
    assert.match(r.body.error.message, /APP_ADMIN_USERS names nobody/);
  }
  assert.equal(P.calls.length, 0, "no provider called by a refused write");
  assert.equal(
    (await ask(base, "GET", "/api/v3/connections", { user: MEMBER })).status,
    200,
    "everyone reads the list"
  );
  process.env.APP_ADMIN_USERS = ` other-inv , ${ADMIN} `;
  lines.length = 0;
  await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  const w = lines.filter(l => /act=/.test(l));
  assert.equal(w.length, 1, "one line per write");
  assert.match(w[0], new RegExp(`user=${ADMIN} provider=pdl act=put-key`));
  noKeyIn(lines.join("\n"));
});

test("V1 with no APP_KEYS_SECRET the writes answer unavailable in plain words and nothing is stored", async () => {
  delete process.env.APP_KEYS_SECRET;
  const db = fakeDb(),
    base = await serve(db);
  const r = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  assert.equal(r.status, 503);
  assert.match(r.body.error.message, /APP_KEYS_SECRET is not set/);
  assert.equal(P.calls.length, 0);
  assert.equal(db.rows.size, 0);
  const l = await ask(base, "GET", "/api/v3/connections");
  assert.equal(l.status, 200);
  assert.equal(l.body.store.ready, false);
  process.env.APP_KEYS_SECRET = "dG9vIHNob3J0";
  const s = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } });
  assert.equal(s.status, 503);
  assert.match(s.body.error.message, /not 32 bytes/);
});

test("V5 two servers, one database: a key typed on A is used on B within 30 seconds; a wrong secret on B is a clear fault", async () => {
  const rows = new Map(),
    dbA = fakeDb(rows),
    dbB = fakeDb(rows);
  const A = await serve(dbA),
    B = await serve(dbB);
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-07T21:00:00Z") });
  try {
    assert.equal(
      (await PS.vendorAccess(dbB)).error !== undefined,
      true,
      "B: no PDL key yet (the row is now kept on B)"
    );
    assert.equal((await ask(A, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } })).status, 200);
    mock.timers.tick(30_000);
    assert.equal((await PS.vendorAccess(dbB)).key, INVENTED.pdl, "B uses the key typed on A after 30 seconds at most");
    process.env.APP_KEYS_SECRET = SECRET_B;
    const before = P.calls.length;
    const t = await ask(B, "POST", "/api/v3/connections/pdl/test");
    assert.equal(t.status, 503, t.text);
    assert.match(t.body.error.message, /APP_KEYS_SECRET is not the one/);
    assert.equal(P.calls.length, before, "no call with a key that does not open");
  } finally {
    mock.timers.reset();
  }
});

test("round 2 F1: PUT a Unipile key takes { key } only; an address in the body is refused; no address is stored; the test goes to the server's address", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const d = await ask(base, "PUT", "/api/v3/connections/unipile/key", {
    body: { key: INVENTED.unipile, dsn: "http://127.0.0.1:9" }
  });
  assert.equal(d.status, 400, d.text);
  assert.match(d.body.error.message, /address/);
  assert.equal(P.calls.length, 0, "no call for a body with an address");
  const ok = await ask(base, "PUT", "/api/v3/connections/unipile/key", { body: { key: INVENTED.unipile } });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(P.calls.length, 1);
  assert.equal(P.calls[0].path, "/api/v1/accounts");
  assert.equal("dsn" in db.rows.get(STORE_KEY).unipile, false, "the store keeps no address");
});

test("round 2 F1: a key test answered by a redirect is not followed: the provider did not accept the key, no word of the other host", async () => {
  const db = fakeDb(),
    base = await serve(db);
  for (const p of ["renidly", "pdl", "unipile"]) {
    const r = await ask(base, "PUT", `/api/v3/connections/${p}/key`, { body: { key: INVENTED[p + "Redirect"] } });
    assert.equal(r.status, 422, r.text);
    assert.match(r.body.error.message, /did not accept the key/);
    assert.doesNotMatch(r.text, /elsewhere|127\.0\.0\.1/);
  }
  assert.equal(P.calls.filter(c => c.path === "/elsewhere-host").length, 0, "no redirect was followed");
  assert.equal(P.calls.length, 3, "one call per key test");
  assert.equal(db.rows.get(STORE_KEY), undefined, "nothing kept");
});

test("a key of a paid search is tested and kept with no other setting on the server; the list says what a search and a test cost", async () => {
  const db = fakeDb(),
    base = await serve(db);
  for (const p of ["renidly", "pdl", "unipile"]) {
    const r = await ask(base, "PUT", `/api/v3/connections/${p}/key`, { body: { key: INVENTED[p] } });
    assert.equal(r.status, 200, r.text);
  }
  assert.equal(P.calls.length, 3, "one call per key test");
  const l = await ask(base, "GET", "/api/v3/connections");
  for (const p of l.body.providers) {
    assert.equal(typeof p.cost, "string", p.id + " cost");
    assert.equal(typeof p.testCost, "string", p.id + " testCost");
  }
  assert.match(l.body.providers.find(p => p.id === "pdl").testCost, /at most 1 credit/);
});

test("round 2 F5: a key shorter than 12 characters is refused before any call", async () => {
  const db = fakeDb(),
    base = await serve(db);
  const r = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: "inv-short1" } });
  assert.equal(r.status, 400, r.text);
  assert.match(r.body.error.message, /at least 12 characters/);
  assert.equal(P.calls.length, 0);
});

test("round 3 G1: after a typed key is deleted the stored default is never a provider with no key (APP_PEOPLE_VENDOR=pdl, no PDL setting key)", async () => {
  process.env.APP_PEOPLE_VENDOR = "pdl";
  delete process.env.APP_PDL_KEY;
  try {
    const db = fakeDb(),
      base = await serve(db);
    assert.equal((await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } })).status, 200);
    assert.equal(
      (await ask(base, "PUT", "/api/v3/connections/default", { body: { kind: "people search", provider: "pdl" } }))
        .status,
      200
    );
    assert.equal((await ask(base, "DELETE", "/api/v3/connections/pdl/key")).status, 200);
    assert.equal(
      db.rows.get(STORE_KEY).people.provider,
      "renidly",
      "the stored default went to a provider that has a key"
    );
    const l = await ask(base, "GET", "/api/v3/connections");
    assert.deepEqual(l.body.defaults, { people: "renidly" });
  } finally {
    delete process.env.APP_PEOPLE_VENDOR;
  }
});

test("round 3 G3: on a server whose secret cannot open the row, the list does not say connected for the typed key, says why, and warns before an overwrite", async () => {
  const rows = new Map(),
    dbA = fakeDb(rows),
    A = await serve(dbA);
  assert.equal(
    (await ask(A, "PUT", "/api/v3/connections/renidly/key", { body: { key: INVENTED.renidly } })).status,
    200
  );
  process.env.APP_KEYS_SECRET = SECRET_B;
  const B = await serve(fakeDb(rows));
  const l = await ask(B, "GET", "/api/v3/connections");
  const r = l.body.providers.find(p => p.id === "renidly");
  assert.notEqual(r.state, "connected");
  assert.equal(r.state, "cannot be read");
  assert.match(r.reason, /cannot be read on this server/);
  assert.match(r.reason, /APP_KEYS_SECRET/);
  assert.deepEqual(r.can, ["put-key", "delete-key"], "an admin may replace or delete the unreadable key");
  assert.match(r.warning, /replaces the key typed on another server/);
  noKeyIn(l.text);
});

const boxOf = (secret, p, key) => ({
  box: sealForTest(secret, p, key),
  last4: key.slice(-4),
  by: ADMIN,
  at: "2026-12-07T21:00:00.000Z"
});

test("round 4 H2: a failed test of a stored key says it did not work and stays stored, never 'not kept'", async () => {
  const db = fakeDb(
    new Map([
      [
        STORE_KEY,
        {
          pdl: boxOf(SECRET_A, "pdl", INVENTED.pdlError),
          renidly: boxOf(SECRET_A, "renidly", INVENTED.renidlyRedirect),
          unipile: boxOf(SECRET_A, "unipile", INVENTED.unipileBad)
        }
      ]
    ])
  );
  const base = await serve(db);
  for (const p of ["pdl", "renidly", "unipile"]) {
    const t = await ask(base, "POST", `/api/v3/connections/${p}/test`);
    assert.equal(t.status, 200, t.text);
    assert.equal(t.body.works, false, p);
    assert.doesNotMatch(t.body.reason, /not kept/, p + ": " + t.body.reason);
    assert.match(t.body.reason, /stays stored/, p + ": " + t.body.reason);
  }
  assert.equal(P.calls.length, 3, "one call each");
  const bad = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdlError } });
  assert.equal(bad.status, 422);
  assert.match(bad.body.error.message, /not kept/, "a key just typed and refused is still 'not kept'");
});

test("round 4 H4: a stored default whose typed key cannot be read here: defaults.people and the one default row name the provider a search uses now", async () => {
  process.env.APP_KEYS_SECRET = SECRET_B;
  const db = fakeDb(
    new Map([
      [
        STORE_KEY,
        {
          pdl: boxOf(SECRET_A, "pdl", INVENTED.pdl),
          people: { provider: "pdl", by: ADMIN, at: "2026-12-07T21:00:00.000Z" }
        }
      ]
    ])
  );
  const base = await serve(db);
  const l = await ask(base, "GET", "/api/v3/connections");
  const rows = l.body.providers.filter(p => p.kind === "people search");
  assert.deepEqual(l.body.defaults, { people: "renidly" }, "a search started now uses renidly");
  assert.deepEqual(
    rows.filter(p => p.default).map(p => p.id),
    ["renidly"],
    "one default row, the same provider"
  );
  const pdl = rows.find(p => p.id === "pdl");
  assert.equal(pdl.state, "cannot be read");
  assert.match(pdl.reason, /APP_KEYS_SECRET/);
  assert.match(pdl.reason, /searches use renidly until the key is typed again/);
  const st = await paidStatus(base);
  assert.equal(st.body.source, "renidly", "the search route agrees with the list");
  noKeyIn(l.text);
});

async function oneDefault(base) {
  const l = await ask(base, "GET", "/api/v3/connections");
  const rows = l.body.providers.filter(p => p.kind === "people search");
  const defs = rows.filter(p => p.default).map(p => p.id);
  const st = await paidStatus(base);
  noKeyIn(l.text);
  return { l, rows, defs, source: st.body.source };
}
const SOURCE = { renidly: "renidly", pdl: "pdl" }; /* the search answers the connector name */

test("round 5 K1a: both people-search keys typed on a server with another secret: one default row, the one a search uses, and no reason sends to an unusable provider", async () => {
  process.env.APP_KEYS_SECRET = SECRET_B;
  const db = fakeDb(
    new Map([
      [
        STORE_KEY,
        {
          pdl: boxOf(SECRET_A, "pdl", INVENTED.pdl),
          renidly: boxOf(SECRET_A, "renidly", INVENTED.renidly),
          people: { provider: "pdl", by: ADMIN, at: "2026-12-07T21:00:00.000Z" }
        }
      ]
    ])
  );
  const { l, rows, defs, source } = await oneDefault(await serve(db));
  assert.equal(defs.length, 1, "exactly one default row: " + JSON.stringify(defs));
  assert.equal(defs[0], l.body.defaults.people);
  assert.equal(SOURCE[defs[0]], source, "the search uses the default row's provider");
  for (const r of rows) {
    assert.equal(r.state, "cannot be read");
    assert.doesNotMatch(
      r.reason,
      /searches use/i,
      r.id + ": no provider without a usable key is named as the one searches use"
    );
    assert.match(r.reason, /no people-search provider has a usable key on this server/);
    assert.match(r.reason, /a search answers that fault until a key is typed again/);
  }
});

test("round 5 K1b: no stored default, APP_PEOPLE_VENDOR=pdl, the pdl typed key cannot be read: one default row, the one a search uses", async () => {
  process.env.APP_KEYS_SECRET = SECRET_B;
  process.env.APP_PEOPLE_VENDOR = "pdl";
  try {
    const db = fakeDb(new Map([[STORE_KEY, { pdl: boxOf(SECRET_A, "pdl", INVENTED.pdl) }]]));
    const { l, rows, defs, source } = await oneDefault(await serve(db));
    assert.deepEqual(defs, ["renidly"], "renidly has a usable key (its setting): it is the one default");
    assert.deepEqual(l.body.defaults, { people: "renidly" });
    assert.equal(source, "renidly");
    assert.match(rows.find(r => r.id === "pdl").reason, /searches use renidly until the key is typed again/);
  } finally {
    delete process.env.APP_PEOPLE_VENDOR;
  }
});

test("round 5 K2: a key just typed and refused with 401 says it was not kept", async () => {
  const base = await serve(fakeDb());
  const r = await ask(base, "PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdlBad } });
  assert.equal(r.status, 422);
  assert.match(r.body.error.message, /refused this key \(401\)/);
  assert.match(r.body.error.message, /not kept/);
});

test("round 5 K3: the test of a key from a server setting never says 'stays stored'; it says the key of the setting did not work", async () => {
  process.env.APP_RENIDLY_API_KEY = INVENTED.renidlyBad;
  try {
    const base = await serve(fakeDb());
    const t = await ask(base, "POST", "/api/v3/connections/renidly/test");
    assert.equal(t.status, 200, t.text);
    assert.equal(t.body.from, "a setting of the server");
    assert.equal(t.body.works, false);
    assert.doesNotMatch(t.body.reason, /stays stored/);
    assert.match(t.body.reason, /the key of the server's setting did not work/);
  } finally {
    process.env.APP_RENIDLY_API_KEY = INVENTED.renidlySetting;
  }
});

async function noOtherKey(env: { [name: string]: string | null }, row, want) {
  const saved = { r: process.env.APP_RENIDLY_API_KEY, p: process.env.APP_PDL_KEY, v: process.env.APP_PEOPLE_VENDOR };
  process.env.APP_KEYS_SECRET = SECRET_B;
  delete process.env.APP_PDL_KEY;
  for (const [k, v] of Object.entries(env))
    if (v === null) delete process.env[k];
    else process.env[k] = v;
  try {
    const { l, rows, defs, source } = await oneDefault(await serve(fakeDb(new Map([[STORE_KEY, row]]))));
    assert.deepEqual(defs, [want], "one default row: the chosen provider stays, the other has no key");
    assert.equal(l.body.defaults.people, want);
    assert.equal(source, SOURCE[want]);
    for (const r of rows.filter(x => x.state === "cannot be read")) {
      assert.doesNotMatch(r.reason, /searches use/i, r.id + ": no provider without a usable key is named");
      assert.match(r.reason, /no people-search provider has a usable key on this server/);
    }
  } finally {
    process.env.APP_RENIDLY_API_KEY = saved.r;
    if (saved.p === undefined) delete process.env.APP_PDL_KEY;
    else process.env.APP_PDL_KEY = saved.p;
    if (saved.v === undefined) delete process.env.APP_PEOPLE_VENDOR;
    else process.env.APP_PEOPLE_VENDOR = saved.v;
  }
}
test("round 6 M1 b2: setting pdl, pdl typed key unreadable, renidly with no key at all: pdl stays the one default", async () => {
  await noOtherKey(
    { APP_PEOPLE_VENDOR: "pdl", APP_RENIDLY_API_KEY: null },
    { pdl: boxOf(SECRET_A, "pdl", INVENTED.pdl) },
    "pdl"
  );
});
test("round 6 M1 d4: stored default pdl unreadable, renidly with no key at all: pdl stays the one default", async () => {
  await noOtherKey(
    { APP_RENIDLY_API_KEY: null },
    {
      pdl: boxOf(SECRET_A, "pdl", INVENTED.pdl),
      people: { provider: "pdl", by: ADMIN, at: "2026-12-07T21:00:00.000Z" }
    },
    "pdl"
  );
});
test("round 6 M1 d5: stored default renidly unreadable, pdl with no typed key and no setting: renidly stays the one default", async () => {
  await noOtherKey(
    {},
    {
      renidly: boxOf(SECRET_A, "renidly", INVENTED.renidly),
      people: { provider: "renidly", by: ADMIN, at: "2026-12-07T21:00:00.000Z" }
    },
    "renidly"
  );
});

test("round 6 M3: APP_PEOPLE_VENDOR of a value that is no provider: one default row by the rule of an absent setting, and one sentence says the value is not a provider", async () => {
  process.env.APP_PEOPLE_VENDOR = "inv-not-a-provider";
  try {
    const l = await ask(await serve(fakeDb()), "GET", "/api/v3/connections");
    assert.equal(l.status, 200, l.text);
    const defs = l.body.providers.filter(p => p.kind === "people search" && p.default).map(p => p.id);
    assert.deepEqual(defs, ["renidly"]);
    assert.deepEqual(l.body.defaults, { people: "renidly" });
    assert.match(l.body.store.peopleSetting, /APP_PEOPLE_VENDOR is not a provider/);
    assert.doesNotMatch(l.text, /inv-not-a-provider/, "the setting's value is not repeated");
  } finally {
    delete process.env.APP_PEOPLE_VENDOR;
  }
});

test("round 6 M4: the test of a setting's key that ends on a 500 or an unreachable address says the provider could not be reached and the key was not judged", async () => {
  const savedP = process.env.APP_PDL_KEY,
    savedBase = process.env.APP_RENIDLY_BASE;
  process.env.APP_PDL_KEY = INVENTED.pdlError;
  process.env.APP_RENIDLY_BASE = "http://127.0.0.1:9/api/data/v1";
  try {
    const base = await serve(fakeDb());
    for (const p of ["pdl", "renidly"]) {
      const t = await ask(base, "POST", `/api/v3/connections/${p}/test`);
      assert.equal(t.status, 200, t.text);
      assert.equal(t.body.from, "a setting of the server");
      assert.equal(t.body.works, false);
      assert.doesNotMatch(t.body.reason, /did not work/, p + ": " + t.body.reason);
      assert.match(t.body.reason, /could not be reached/, p);
      assert.match(t.body.reason, /was not judged/, p);
    }
  } finally {
    if (savedP === undefined) delete process.env.APP_PDL_KEY;
    else process.env.APP_PDL_KEY = savedP;
    process.env.APP_RENIDLY_BASE = savedBase;
  }
});

/* ---- the cards of the connectors of the settings, and the calls of their Connect windows (the fixture connectors) ---- */
const cardsOf = r => Object.fromEntries(r.body.cards.map(c => [c.kind, c]));
const noConnectorKeyIn = t => {
  for (const k of [TYPED_CRM, ENV_COPY_CRM]) assert.ok(!t.includes(k), "no key in " + t.slice(0, 80));
};
const call = (base, kind, name, fn, opts = {}) =>
  ask(base, "POST", `/api/v3/connections/${kind}/${name}/${fn}`, { body: {}, ...opts });

test("cards C1: one card per connector of the settings, with its kind, name, label and state in words; a key box waits for its key", async () => {
  delete process.env[ENV_CRM];
  const r = await ask(await serve(fakeDb()), "GET", "/api/v3/connections", { user: MEMBER });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(
    r.body.cards.map(c => c.kind),
    [
      "crm",
      "people-search",
      "messaging",
      "file-reading",
      "typing-suggestions",
      "company-logos",
      "sign-in",
      "scheduled-jobs",
      "ai-steps",
      "email"
    ]
  );
  const crm = cardsOf(r).crm;
  assert.deepEqual(
    [crm.name, crm.label, crm.kindWords, crm.state, crm.source, crm.last4],
    ["fixture", "Fixture CRM", "CRM", "waits for its key", null, null]
  );
  assert.deepEqual(crm.can, ["test"], "a member may test, not type a key");
  const a = await ask(await serve(fakeDb()), "GET", "/api/v3/connections");
  assert.deepEqual(cardsOf(a).crm.can, ["test", "put-key"], "an admin may test and type a key from the window");
});

test("cards C2: with only the environment copy the card is connected once that key was tested, and its source reads 'environment'; no key in the answer", async () => {
  process.env[ENV_CRM] = ENV_COPY_CRM;
  try {
    const base = await serve(fakeDb());
    for (const state of ["not connected", "connected"]) {
      const r = await ask(base, "GET", "/api/v3/connections");
      const crm = cardsOf(r).crm;
      assert.deepEqual([crm.state, crm.source, crm.last4], [state, "environment", null]);
      noConnectorKeyIn(r.text);
      const t = await call(base, "crm", "fixture", "test");
      assert.equal(t.body.state, "connected", t.text);
    }
  } finally {
    delete process.env[ENV_CRM];
  }
});

test("cards C3: a key typed in the window and tested is kept sealed; the answer and the card show its last 4 and source 'typed', over the environment copy", async () => {
  process.env[ENV_CRM] = ENV_COPY_CRM;
  try {
    const db = fakeDb(),
      base = await serve(db);
    const t = await call(base, "crm", "fixture", "test", { body: { key: TYPED_CRM } });
    assert.equal(t.status, 200, t.text);
    assert.deepEqual([t.body.state, t.body.source, t.body.last4], ["connected", "typed", TYPED_CRM.slice(-4)]);
    const row = db.rows.get(CONNECTOR_KEYS);
    assert.ok(row && row["crm/fixture"] && row["crm/fixture"].box, "the key is kept under " + CONNECTOR_KEYS);
    assert.ok(!JSON.stringify(row).includes(TYPED_CRM), "the stored row does not hold the key in the clear");
    assert.equal(row["crm/fixture"].by, ADMIN);
    const r = await ask(base, "GET", "/api/v3/connections");
    const crm = cardsOf(r).crm;
    assert.deepEqual(
      [crm.state, crm.source, crm.last4],
      ["connected", "typed", TYPED_CRM.slice(-4)],
      "the typed key wins over the environment copy"
    );
    for (const x of [t.text, r.text, ...lines]) noConnectorKeyIn(x);
    /* the server's own callers get the typed key */
    const UC = await import(pathToFileURL(path.join(here, "../../usecases/connections/connector-keys.ts")).href);
    assert.deepEqual(await UC.connectorKey(db, "crm", "fixture"), { key: TYPED_CRM, source: "typed" });
  } finally {
    delete process.env[ENV_CRM];
  }
});

test("cards C4: a key the connector refuses is not kept: the answer says why, and the card stays as it was", async () => {
  delete process.env[ENV_CRM];
  const db = fakeDb(),
    base = await serve(db);
  const t = await call(base, "crm", "fixture", "test", { body: { key: "wrong" } });
  assert.equal(t.status, 200, t.text);
  assert.deepEqual([t.body.state, t.body.reason], ["failed", "the key was refused"]);
  assert.equal(db.rows.get(CONNECTOR_KEYS)?.["crm/fixture"]?.box, undefined, "nothing kept");
  const crm = cardsOf(await ask(base, "GET", "/api/v3/connections")).crm;
  assert.deepEqual([crm.state, crm.reason], ["waits for its key", undefined]);
});

test("cards C4b: only an administrator tests a service that is not in use; sign-in, scheduled jobs and an unknown name answer 404", async () => {
  const base = await serve(fakeDb());
  assert.equal((await call(base, "crm", "folio", "test", { user: MEMBER })).status, 403);
  for (const [kind, name] of [
    ["sign-in", "local"],
    ["scheduled-jobs", "caller"],
    ["crm", "nobody"]
  ])
    assert.equal((await call(base, kind, name, "test")).status, 404, `${kind}/${name}`);
  assert.equal((await call(base, "crm", "folio", "link")).status, 403, "it has no such function");
  assert.equal((await call(base, "messaging", "unipile", "link", { user: MEMBER })).status, 403);
  const link = await call(base, "messaging", "unipile", "link");
  assert.match(
    link.body.error.message,
    /set APP_UNIPILE_API_KEY on the server/,
    "what is missing, not an internal error"
  );
  const other = { "x-connect-window": "crm/sample" };
  assert.equal((await call(base, "messaging", "unipile", "link", { headers: other })).status, 403, "another's window");
});

test("cards C5: with no keys secret a typed key is refused in plain words and nothing is kept", async () => {
  delete process.env.APP_KEYS_SECRET;
  const db = fakeDb(),
    base = await serve(db);
  const t = await call(base, "crm", "fixture", "test", { body: { key: TYPED_CRM } });
  assert.equal(t.status, 503, t.text);
  assert.match(t.body.error.message, /APP_KEYS_SECRET is not set/);
  assert.equal(db.rows.get(CONNECTOR_KEYS), undefined);
  noConnectorKeyIn(t.text);
});

test("window W1: a window's call for its own connector answers 200 with the connector's answer", async () => {
  const base = await serve(fakeDb());
  const r = await call(base, "people-search", "fixture", "test");
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.state, "connected");
});

test("window W2: a call for another connector or kind answers 404; a function that is not a connect function, or a call from another connector's window, 403", async () => {
  const base = await serve(fakeDb());
  const other = await call(base, "people-search", "inv-other", "test");
  assert.equal(other.status, 404, other.text);
  assert.equal(other.body.error.code, "not-found");
  const send = await call(base, "messaging", "fixture", "send");
  assert.equal(send.status, 403, send.text);
  const kind = await call(base, "no-such-kind", "fixture", "test");
  assert.equal(kind.status, 404, kind.text);
  const r = await fetch(base + "/api/v3/connections/messaging/fixture/test", {
    method: "POST",
    headers: {
      "x-vibe-auth-via": "session",
      "x-vibe-user-id": ADMIN,
      "x-connect-window": "crm/fixture",
      "content-type": "application/json"
    },
    body: "{}"
  });
  assert.equal(r.status, 403, "the crm window may not call the messaging connector");
});

test("window W3: a typed key is a POST of an admin; a member who types one answers 403 and nobody signed in 401", async () => {
  const base = await serve(fakeDb());
  assert.equal((await call(base, "crm", "fixture", "test", { user: MEMBER, body: { key: TYPED_CRM } })).status, 403);
  const anon = await fetch(base + "/api/v3/connections/crm/fixture/test", { method: "POST" });
  assert.equal(anon.status, 401);
});
