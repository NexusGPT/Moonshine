// A key typed on the Connections page (laid here in the fake table, sealed by the test's own AES-256-GCM) is the key the server's own callers
// use: the renidly search, the People Data Labs access, the Unipile adapter and the Unipile route; the stored default picks the people
// search's provider; with no APP_KEYS_SECRET nothing changes; a wrong secret is a clear fault and no call leaves. Every test talks to a fake
// on 127.0.0.1 only; every key file named does not exist; every key is invented.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const FX = await import(pathToFileURL(path.join(here, "fixtures/fakes.ts")).href);
const { INVENTED, NO_FILE, SECRET_A, SECRET_B, fakeDb, sealForTest, startProviders, guardFetch } = FX;
const guard = guardFetch();
process.env.MOONSHINE_SETTINGS =
  "server/app/found/settings-renidly.test.yaml"; /* the paid people search: Connections picks renidly or pdl */
process.env.APP_RENIDLY_KEY_FILE = NO_FILE("renidly.key");
process.env.APP_RENIDLY_API_KEY = INVENTED.renidlySetting;
process.env.APP_PDL_KEY_FILE = NO_FILE("pdl.key");
process.env.APP_PDL_KEY = INVENTED.pdlSetting;
process.env.APP_PDL_LIVE = "1";
process.env.APP_PDL_LIVE_FILE = NO_FILE("pdl.live");
process.env.APP_UNIPILE_KEY_FILE = NO_FILE("unipile.key");
delete process.env.APP_UNIPILE_KEY;
delete process.env.APP_UNIPILE_API_KEY;
delete process.env.APP_UNIPILE_DSN;
delete process.env.APP_PEOPLE_VENDOR;

const { ApiError } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const PS = await import(pathToFileURL(path.join(here, "../../routes/v3/people-search.ts")).href);
const UR = await import(
  pathToFileURL(path.join(here, "../../../../connectors/messaging/unipile/lib/routes/unipile.ts")).href
);
const UC = await import(pathToFileURL(path.join(here, "../../../../connectors/messaging/unipile/lib/client.ts")).href);
const STORE_KEY = "@server/provider-keys";

let P;
before(async () => {
  P = await startProviders();
  process.env.APP_RENIDLY_BASE = P.renidlyBase;
  process.env.APP_PDL_BASE = P.pdlBase;
});
after(async () => {
  await P.stop();
  guard.restore();
});
beforeEach(() => {
  P.calls.length = 0;
  delete process.env.APP_KEYS_SECRET;
  delete process.env.APP_PEOPLE_VENDOR;
  delete process.env.APP_UNIPILE_DSN;
  process.env.APP_RENIDLY_API_KEY = INVENTED.renidlySetting;
  process.env.APP_PDL_KEY = INVENTED.pdlSetting;
  process.env.APP_PDL_LIVE = "1";
  process.env.APP_RENIDLY_LIVE = "1"; /* the paid switches on: these tests follow a key to the provider */
});

const ctxOf = (db, body?) => ({
  req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-inv-1" } },
  res: {},
  requestId: "t",
  twin: false,
  params: {},
  query: new URLSearchParams(),
  db,
  readJson: async () => body,
  json: () => {},
  fail: (c, m, f = null) => {
    throw new ApiError(c, m, f);
  }
});
const call = (routes, method, p, db, body?) =>
  routes.find(x => x.method === method && x.path === p).handler(ctxOf(db, body));
const typedRow = (secret: string, extra: import("./store.ts").Row = {}) => ({
  renidly: {
    box: sealForTest(secret, "renidly", INVENTED.renidly),
    last4: INVENTED.renidly.slice(-4),
    by: "u-inv-1",
    at: "2026-12-07T20:00:00.000Z"
  },
  pdl: {
    box: sealForTest(secret, "pdl", INVENTED.pdl),
    last4: INVENTED.pdl.slice(-4),
    by: "u-inv-1",
    at: "2026-12-07T20:00:00.000Z"
  },
  unipile: {
    box: sealForTest(secret, "unipile", INVENTED.unipile),
    last4: INVENTED.unipile.slice(-4),
    by: "u-inv-1",
    at: "2026-12-07T20:00:00.000Z"
  },
  ...extra
});
const CRIT = { criteria: { fields: { titles: { inc: ["Invented Engineer"] }, loc: { inc: ["Belgium"] } } } };

test("V2 renidly: a typed key is the key the people search sends (the setting's key is not)", async () => {
  process.env.APP_KEYS_SECRET = SECRET_A;
  const db = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
  const s = await call(PS.routes, "POST", "/api/v3/people-search", db, CRIT);
  assert.equal(s.source, "renidly");
  const sent = P.calls.filter(c => c.provider === "renidly").map(c => c.key);
  assert.equal(sent.length, 1, "one renidly call");
  assert.equal(sent[0], INVENTED.renidly, "the typed key was sent, not the setting's");
});

test("V2 People Data Labs: the access of the run route gives the typed key", async () => {
  process.env.APP_KEYS_SECRET = SECRET_A;
  const db = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
  const acc = await PS.vendorAccess(db);
  assert.equal(acc.key, INVENTED.pdl, "the typed PDL key");
});

test("V2 the stored default picks the people search's provider: pdl stored beats an empty APP_PEOPLE_VENDOR", async () => {
  process.env.APP_KEYS_SECRET = SECRET_A;
  const db = fakeDb(
    new Map([
      [STORE_KEY, typedRow(SECRET_A, { people: { provider: "pdl", by: "u-inv-1", at: "2026-12-07T20:00:00.000Z" } })]
    ])
  );
  const st = await call(PS.routes, "GET", "/api/v3/people-search/status", db);
  assert.equal(st.source, "pdl", "the stored default is pdl");
  /* hasKey: the status of the connector door names the provider only; whether its key works is the Connections list (connections.test V3) */
  const none = fakeDb();
  const st2 = await call(PS.routes, "GET", "/api/v3/people-search/status", none);
  assert.equal(st2.source, "renidly", "nothing stored, no setting: renidly");
  process.env.APP_PEOPLE_VENDOR = "pdl";
  const st3 = await call(PS.routes, "GET", "/api/v3/people-search/status", fakeDb());
  assert.equal(st3.source, "pdl", "nothing stored: the setting");
});

test("V2 Unipile: the adapter and the route use the typed key, at the server's own address", async () => {
  process.env.APP_KEYS_SECRET = SECRET_A;
  process.env.APP_UNIPILE_DSN = P.unipileDsn;
  const db = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
  const s = await UR.settings(ctxOf(db));
  assert.equal(s.key, INVENTED.unipile, "the route's key is the typed one");
  await call(PS.routes, "GET", "/api/v3/people-search/status", db); /* the server's database, as a request gives it */
  await UC.callUnipile("/api/v1/accounts", { label: "a test" });
  const u = P.calls.filter(c => c.provider === "unipile");
  assert.equal(u.length, 1, "the adapter called the typed address");
  assert.equal(u[0].key, INVENTED.unipile);
});

test("V1/V6 with no APP_KEYS_SECRET nothing is read: the settings' keys are used and the table is never asked", async () => {
  const typedRow0 = typedRow(SECRET_A, { people: { provider: "pdl" } });
  const db = fakeDb(new Map([[STORE_KEY, structuredClone(typedRow0)]]));
  await call(PS.routes, "GET", "/api/v3/people-search/status", db);
  await UR.settings(ctxOf(db)).catch(() => null);
  const s = await call(PS.routes, "POST", "/api/v3/people-search", db, CRIT);
  assert.equal(s.source, "renidly", "the stored default is not read without a secret");
  assert.equal(P.calls.filter(c => c.provider === "renidly")[0].key, INVENTED.renidlySetting);
  assert.equal((await PS.vendorAccess(db)).key, INVENTED.pdlSetting);
  const touched = db.calls.filter(c => c.sql.includes(STORE_KEY) || c.params.some(v => String(v).includes(STORE_KEY)));
  assert.deepEqual(touched, [], "no statement on the store's row");
  assert.equal(JSON.stringify(db.rows.get(STORE_KEY)), JSON.stringify(typedRow0), "the row is unchanged");
});

test("V5 a wrong APP_KEYS_SECRET answers a clear fault and no call leaves", async () => {
  process.env.APP_KEYS_SECRET = SECRET_B; /* the row was sealed with A */
  const db = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
  await assert.rejects(
    call(PS.routes, "POST", "/api/v3/people-search", db, CRIT),
    e =>
      e instanceof Error &&
      "code" in e &&
      e.code === "unavailable" &&
      /APP_KEYS_SECRET/.test(e.message) &&
      !e.message.includes(INVENTED.renidly)
  );
  const acc = await PS.vendorAccess(db);
  assert.ok(acc.error && /APP_KEYS_SECRET/.test(acc.error), "PDL: a fault naming the setting");
  await assert.rejects(UR.settings(ctxOf(db)), e => e instanceof Error && /APP_KEYS_SECRET/.test(e.message));
  assert.equal(P.calls.length, 0, "no provider was called");
});

const PR = await import(pathToFileURL(path.join(here, "../../routes/v3/connections.ts")).href);
const S = await import(pathToFileURL(path.join(here, "store.ts")).href);
const asAdmin = (db, body, params = {}) => ({ ...ctxOf(db, body), params });
const route = (method, p) => PR.routes.find(x => x.method === method && x.path === p).handler;

test("V2 / round 2 F4: a key is never in a log line or an error text: renidly, People Data Labs and Unipile, on a refused key, a provider error, a database fault and a wrong secret", async () => {
  process.env.APP_ADMIN_USERS = "u-inv-1";
  process.env.APP_UNIPILE_DSN = P.unipileDsn;
  const lines: string[] = [],
    o = { log: console.log, error: console.error, warn: console.warn };
  for (const k of Object.keys(o))
    console[k] = (...a) => lines.push(a.map(x => (x instanceof Error ? x.stack : String(x))).join(" "));
  const seen: { [tag: string]: number } = {};
  const run = async (tag, fn) => {
    const n = lines.length;
    try {
      lines.push(JSON.stringify(await fn()));
    } catch (e) {
      lines.push(String(e?.message), String(e?.stack));
    }
    seen[tag] = lines.length - n;
  };
  try {
    for (const p of ["renidly", "pdl", "unipile"]) {
      process.env.APP_KEYS_SECRET = SECRET_A;
      const put = route("PUT", "/api/v3/connections/:id/key");
      await run(p + " refused", () => put(asAdmin(fakeDb(), { key: INVENTED[p + "Bad"] }, { id: p })));
      await run(p + " provider error", () => put(asAdmin(fakeDb(), { key: INVENTED[p + "Error"] }, { id: p })));
      const broken = fakeDb();
      broken.broken = true;
      await run(p + " database fault", () => put(asAdmin(broken, { key: INVENTED[p] }, { id: p })));
      const sealedA = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
      process.env.APP_KEYS_SECRET = SECRET_B;
      await run(p + " wrong secret", () =>
        route("POST", "/api/v3/connections/:id/test")(asAdmin(sealedA, undefined, { id: p }))
      );
    }
    process.env.APP_KEYS_SECRET = SECRET_B;
    await run("renidly search wrong secret", () =>
      call(PS.routes, "POST", "/api/v3/people-search", fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]])), CRIT)
    );
  } finally {
    Object.assign(console, o);
    delete process.env.APP_ADMIN_USERS;
  }
  for (const [tag, n] of Object.entries(seen)) assert.ok(n > 0, "a line was read on " + tag);
  assert.equal(Object.keys(seen).length, 13);
  for (const k of Object.values<string>(INVENTED)) assert.ok(!lines.some(l => l.includes(k)), "no key in a line");
  for (const p of ["renidly", "pdl", "unipile"])
    assert.ok(
      P.calls.some(c => c.provider === p && c.key === INVENTED[p + "Error"]),
      p + ": the provider error path reached the fake"
    );
});

test("round 2 F3: a sealed key whose tag is cut to 4 bytes does not open", async () => {
  process.env.APP_KEYS_SECRET = SECRET_A;
  const row = typedRow(SECRET_A);
  row.pdl.box.t = Buffer.from(row.pdl.box.t, "base64").subarray(0, 4).toString("base64");
  const acc = await PS.vendorAccess(fakeDb(new Map([[STORE_KEY, row]])));
  assert.ok(acc.error && /cannot be opened/.test(acc.error), "a 4-byte tag is refused: " + JSON.stringify(acc));
  assert.equal(S.open(Buffer.from(SECRET_A, "base64"), "pdl", row.pdl.box), null);
});

test("round 2 F5: a badly formed secret leaves a provider working on its setting", async () => {
  process.env.APP_KEYS_SECRET = "dG9vIHNob3J0"; /* 9 bytes */
  const db = fakeDb(new Map([[STORE_KEY, typedRow(SECRET_A)]]));
  assert.equal((await PS.vendorAccess(db)).key, INVENTED.pdlSetting, "PDL on its setting");
  const s = await call(PS.routes, "POST", "/api/v3/people-search", db, CRIT);
  assert.equal(s.source, "renidly");
  assert.equal(P.calls.at(-1).key, INVENTED.renidlySetting, "renidly on its setting");
});

test("round 2 F1: a provider call that carries a key does not follow a redirect", async () => {
  process.env.APP_RENIDLY_API_KEY = INVENTED.renidlyRedirect;
  const followed = () => P.calls.filter(c => c.path === "/elsewhere-host").length;
  await assert.rejects(
    call(PS.routes, "POST", "/api/v3/people-search", fakeDb(), CRIT),
    e => e instanceof Error && "code" in e && e.code === "refused" && !/elsewhere/.test(e.message)
  ); /* the renidly connector refuses a redirect (lib/connector/call.ts) */
  assert.equal(followed(), 0, "renidly: the redirect was not followed to the other address");
  process.env.APP_UNIPILE_DSN = P.unipileDsn;
  process.env.APP_UNIPILE_API_KEY = INVENTED.unipileRedirect;
  try {
    await assert.rejects(UC.callUnipile("/api/v1/accounts", { label: "a test" }));
  } finally {
    delete process.env.APP_UNIPILE_API_KEY;
  }
  assert.equal(followed(), 0, "Unipile: the redirect was not followed");
});

test("round 2 F4: the test guard reads the host as fetch does: http://127.0.0.1:1@other.invalid/ is refused", async () => {
  const saved = globalThis.fetch,
    reached: string[] = [];
  globalThis.fetch = async u => {
    reached.push(String(u));
    return new Response("{}");
  };
  const g = guardFetch();
  try {
    await fetch("http://127.0.0.1:1@other.invalid/").catch(() => {});
  } finally {
    g.restore();
    globalThis.fetch = saved;
  }
  assert.deepEqual(reached, [], "nothing passed the guard");
  assert.equal(g.outside.length, 1, "the guard counted it as outside");
});

const RUN = await import(pathToFileURL(path.join(here, "../../routes/v3/people-run.ts")).href);
const DB = await import(pathToFileURL(path.join(here, "../../db/index.ts")).href);

test("round 3 G2b: the test guard refuses a database connection to a host outside 127.0.0.1", async () => {
  const before = guard.outside.length;
  const db = DB.createDatabase({ connectionString: "postgres://inv-user@db.invalid:5432/inv" });
  try {
    await assert.rejects(db.query("select 1"));
  } finally {
    await db.close().catch(() => null);
  }
  assert.deepEqual(guard.outside.slice(before), ["connect db.invalid:5432"], "the connection was refused by the guard");
});

test("round 3 G2c: each call that carries a key refuses a redirect: the Unipile route, the People Data Labs search and run (with renidly, the Unipile adapter and the key test above: 6 call sites)", async () => {
  /* the Unipile route (v2): APP_UNIPILE_BASE on the fake, a key that answers 302 to the fake's own /elsewhere-host */
  process.env.APP_UNIPILE_BASE = P.unipileDsn + "/v2";
  process.env.APP_UNIPILE_KEY = INVENTED.unipileRedirect;
  try {
    const r = UR.routes.find(x => x.method === "GET" && x.path === "/api/v3/unipile/accounts");
    await assert.rejects(r.handler(ctxOf(fakeDb())), e => e instanceof Error && !/elsewhere/.test(e.message));
  } finally {
    delete process.env.APP_UNIPILE_BASE;
    delete process.env.APP_UNIPILE_KEY;
  }
  assert.equal(P.calls.filter(c => c.path === "/elsewhere-host").length, 0, "Unipile route: not followed");
  assert.equal(P.calls.filter(c => c.path === "/v2/accounts/").length, 1, "Unipile route: one call to the fake");
  /* People Data Labs has a fixed address (VENDOR_URL): its calls are answered here, at the fetch, as undici answers a redirect when told not
     to follow ("fetch failed", cause "unexpected redirect"); without redirect "error" this stub follows it (answers the other host's page) */
  process.env.APP_PEOPLE_VENDOR = "pdl";
  const pdlBase = process.env.APP_PDL_BASE;
  delete process.env.APP_PDL_BASE; /* the pdl connector at its own address, answered by the stub below */
  const inner = globalThis.fetch,
    seen: (string | undefined)[] = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://api.peopledatalabs.com/")) return inner(url, init);
    seen.push(init?.redirect ?? "follow");
    if (init?.redirect === "error") throw new TypeError("fetch failed", { cause: new Error("unexpected redirect") });
    return new Response(
      JSON.stringify({ status: 200, data: [], total: 0, scroll_token: null, from: "the other host" }),
      { status: 200 }
    );
  };
  try {
    await assert.rejects(
      call(PS.routes, "POST", "/api/v3/people-search", fakeDb(), CRIT),
      e => e instanceof Error && "code" in e && e.code === "unavailable"
    );
    await call(RUN.routes, "POST", "/api/v3/people-search/run", fakeDb(), { ...CRIT, max: 10 }).catch(
      () => null
    ); /* its answer: the line below */
  } finally {
    globalThis.fetch = inner;
    process.env.APP_PDL_BASE = pdlBase;
  }
  assert.deepEqual(seen, ["error", "error"], "the PDL search and the PDL run each asked once, with redirect error");
});

test("round 4 H1: the test guard refuses net.connect, net.createConnection, http.get and https.get to 127.0.0.2, one entry each", async () => {
  const net = await import("node:net"),
    http = await import("node:http"),
    https = await import("node:https");
  const settle = (s, timer = 2000) =>
    new Promise(r => {
      s.on("connect", () => {
        s.destroy();
        r("connected");
      });
      s.on("error", e => r(`error ${e.code}`));
      setTimeout(() => {
        s.destroy();
        r("timeout");
      }, timer);
    });
  const ask = mod =>
    new Promise(r => {
      const q = mod.get({ host: "127.0.0.2", port: 5999, path: "/" }, () => r("answered"));
      q.on("error", e => r(`error ${e.code}`));
      setTimeout(() => {
        q.destroy();
        r("timeout");
      }, 2000);
    });
  const got: [string, unknown, string[]][] = [];
  const probes: [string, () => Promise<unknown>][] = [
    ["net.connect", () => settle(net.connect({ host: "127.0.0.2", port: 5999 }))],
    ["net.createConnection", () => settle(net.createConnection(5999, "127.0.0.2"))],
    ["http.get", () => ask(http)],
    ["https.get", () => ask(https)]
  ];
  for (const [name, run] of probes) {
    const n = guard.outside.length;
    const res = await run();
    got.push([name, res, guard.outside.slice(n)]);
  }
  assert.deepEqual(got, [
    ["net.connect", "error ECONNREFUSED", ["connect 127.0.0.2:5999"]],
    ["net.createConnection", "error ECONNREFUSED", ["connect 127.0.0.2:5999"]],
    ["http.get", "error ECONNREFUSED", ["connect 127.0.0.2:5999"]],
    ["https.get", "error ECONNREFUSED", ["connect 127.0.0.2:5999"]]
  ]);
});

test("round 5 K1: peopleDefault names a provider a search can use: the setting's pdl whose typed key cannot be read gives way to renidly's setting key; with no usable key it stays", async () => {
  process.env.APP_KEYS_SECRET = SECRET_B;
  process.env.APP_PEOPLE_VENDOR = "pdl";
  try {
    const { pdl } = typedRow(SECRET_A);
    const row = { pdl }; /* pdl typed with A; renidly only by its setting */
    assert.equal(await S.peopleDefault(fakeDb(new Map([[STORE_KEY, row]]))), "renidly");
    const both = typedRow(SECRET_A); /* both typed with A: nothing usable here, the default stays the setting's */
    assert.equal(await S.peopleDefault(fakeDb(new Map([[STORE_KEY, both]]))), "pdl");
  } finally {
    delete process.env.APP_PEOPLE_VENDOR;
  }
});
