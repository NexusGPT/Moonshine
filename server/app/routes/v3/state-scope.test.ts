/* The test scope of the state store (?scope=<name> on GET and PUT /api/v3/state).
   A write in a test scope leaves the normal document byte-equal; a read in the normal scope never returns a
   test document; a read in a test scope returns only that scope's documents, under their bare keys.
   The handlers run against an in-memory table that answers the three statements of state.ts, on their
   SQL text: the real database is not used here.
   Two writers (last part): a PUT carries the version it read ("base"); a stale one is refused with 409 and the current
   document; store.ts merges (records by id or key, the writer's own changed fields win) and retries once. Two pages run
   store.ts in a vm against these handlers: page A adds a need and a person, page B (older copy) changes a need's state
   and a person's stage; a third page then reads both.
   Run: node --test server/app/routes/v3/state-scope.test.ts  (or: node <this file> <a state.ts> <a store.ts>) */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import vm from "node:vm";
import { scriptOf } from "../../../../scripts/lib/module-as-script.ts";

const arg = process.argv.slice(2).find(a => a.endsWith(".ts") && !a.endsWith(".test.ts"));
const file = arg ? path.resolve(arg) : path.join(path.dirname(fileURLToPath(import.meta.url)), "state.ts");
const sarg = process.argv.slice(2).find(a => a.endsWith(".js"));
const storeFile = sarg
  ? path.resolve(sarg)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../../public/app/ui/store.ts");
const M = await import(pathToFileURL(file).href);
const GET = M.routes.find(r => r.method === "GET");
const PUT = M.routes.find(r => r.method === "PUT");

/* An in-memory app_state. It understands: create table, select (optionally with a where on the key and $1),
   insert ... on conflict (key) do update. Any other statement fails the test. */
function fakeDb(rows) {
  const table = new Map(Object.entries(rows).map(([k, v]) => [k, JSON.stringify(v)]));
  const at = new Map([...table.keys()].map(k => [k, "t0"]));
  let clock = 0;
  const stamp = k => {
    at.set(k, "t" + ++clock);
    return at.get(k);
  };
  return {
    table,
    at,
    async query(sql, params: string[] = []) {
      const s = sql.replace(/\s+/g, " ").trim().toLowerCase();
      if (s.startsWith("create table if not exists app_state")) return { rows: [] };
      if (s.startsWith("select value, updated_at::text as at from app_state where key = $1")) {
        return {
          rows: table.has(params[0]) ? [{ value: JSON.parse(String(table.get(params[0]))), at: at.get(params[0]) }] : []
        };
      }
      if (
        s.startsWith(
          "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do nothing returning updated_at::text as at"
        )
      ) {
        if (table.has(params[0])) return { rows: [] };
        table.set(params[0], JSON.stringify(JSON.parse(params[1])));
        return { rows: [{ at: stamp(params[0]) }] };
      }
      if (
        s.startsWith(
          "update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1 and updated_at::text = $4 returning updated_at::text as at"
        )
      ) {
        if (!table.has(params[0]) || at.get(params[0]) !== params[3]) return { rows: [] };
        table.set(params[0], JSON.stringify(JSON.parse(params[1])));
        return { rows: [{ at: stamp(params[0]) }] };
      }
      if (
        s.startsWith("select key, value, updated_at::text as at from app_state") ||
        s.startsWith("select key, value from app_state")
      ) {
        let keys = [...table.keys()];
        const w = s.match(/ where (.*)$/);
        if (w) {
          const cond = w[1];
          /* since 6 Dec (lane client-logos-server) both list reads leave out the logo loader's rows "client-logo.<id>" */
          if (cond === "left(key, 1) <> '@' and left(key, 12) <> 'client-logo.'")
            keys = keys.filter(k => k[0] !== "@" && !k.startsWith("client-logo."));
          else if (cond === "left(key, length($1)) = $1 and substr(key, length($1) + 1, 12) <> 'client-logo.'")
            keys = keys.filter(k => k.startsWith(params[0]) && !k.slice(params[0].length).startsWith("client-logo."));
          else throw new Error("fake db: unknown where " + cond);
        }
        return { rows: keys.map(k => ({ key: k, value: JSON.parse(String(table.get(k))), at: at.get(k) })) };
      }
      if (
        s.startsWith(
          "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do update"
        )
      ) {
        table.set(params[0], JSON.stringify(JSON.parse(params[1])));
        return { rows: [{ at: stamp(params[0]) }] };
      }
      throw new Error("fake db: unknown statement " + s.slice(0, 60));
    }
  };
}

function ctxOf(db: unknown, { scope, key = "", body }: { scope?: string; key?: string; body?: unknown } = {}) {
  const q = new URLSearchParams(scope ? { scope } : {});
  return {
    requestId: "test",
    twin: false,
    db,
    query: q,
    params: { key },
    url: new URL("http://localhost/api/v3/state" + (key ? "/" + key : "") + (scope ? "?scope=" + scope : "")),
    req: {
      method: key ? "PUT" : "GET",
      headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-test", "x-vibe-user-email": "tester@example.test" }
    },
    readJson: async () => body,
    json: (status, b) => {
      throw Object.assign(new Error("json " + status), { sent: { status, body: b } });
    },
    fail: (code, message) => {
      throw Object.assign(new Error(message), { code });
    }
  };
}

const NORMAL = {
  data: { v: 2, d: { people: [{ id: "sample-1", name: "Invented One" }], need: { title: "Normal need" } } },
  "x.needs": { v: 1, d: [{ title: "Normal need" }] }
};

test("a write in the test scope leaves every normal document byte-equal", async () => {
  const db = fakeDb(NORMAL);
  const before = new Map(db.table);
  await PUT.handler(
    ctxOf(db, { scope: "test", key: "data", body: { value: { v: 2, d: { need: { title: "Test need" } } } } })
  );
  await PUT.handler(
    ctxOf(db, { scope: "test", key: "x.needs", body: { value: { v: 1, d: [{ title: "Test need" }] } } })
  );
  for (const [k, v] of before) assert.equal(db.table.get(k), v, `normal document ${k} changed`);
});

test("a read in the normal scope never returns a test document", async () => {
  const db = fakeDb(NORMAL);
  await PUT.handler(
    ctxOf(db, { scope: "test", key: "data", body: { value: { v: 2, d: { need: { title: "Test need" } } } } })
  );
  await PUT.handler(ctxOf(db, { scope: "test", key: "ui.criteria", body: { value: { v: 1, d: { test: true } } } }));
  const r = await GET.handler(ctxOf(db));
  assert.deepEqual(Object.keys(r.docs).sort(), ["data", "x.needs"]);
  assert.equal(JSON.stringify(r.docs.data), JSON.stringify(NORMAL.data));
  assert.ok(!JSON.stringify(r.docs).includes("Test need"), "a test value reached the normal read");
});

test("a read in the test scope returns only that scope, under the bare keys", async () => {
  const db = fakeDb(NORMAL);
  await PUT.handler(
    ctxOf(db, { scope: "test", key: "data", body: { value: { v: 2, d: { need: { title: "Test need" } } } } })
  );
  await PUT.handler(
    ctxOf(db, { scope: "other", key: "data", body: { value: { v: 2, d: { need: { title: "Other need" } } } } })
  );
  const r = await GET.handler(ctxOf(db, { scope: "test" }));
  assert.deepEqual(Object.keys(r.docs), ["data"]);
  assert.equal(r.docs.data.d.need.title, "Test need");
});

test("a write without a scope still writes the normal document (unchanged behaviour)", async () => {
  const db = fakeDb(NORMAL);
  await PUT.handler(ctxOf(db, { key: "ui.dash", body: { value: { v: 1, d: { a: 1 } } } }));
  assert.equal(db.table.get("ui.dash"), JSON.stringify({ v: 1, d: { a: 1 } }));
  const r = await GET.handler(ctxOf(db));
  assert.deepEqual(Object.keys(r.docs).sort(), ["data", "ui.dash", "x.needs"]);
});

test("a scope outside a to z, 0 to 9 and dash, or over 20 characters, is refused and writes nothing", async () => {
  for (const scope of ["Test", "a/b", "x".repeat(21), "@test"]) {
    const db = fakeDb(NORMAL);
    const before = new Map(db.table);
    await assert.rejects(
      PUT.handler(ctxOf(db, { scope, key: "data", body: { value: { v: 1, d: {} } } })),
      (e: { code?: string }) => e.code === "invalid"
    );
    assert.deepEqual(new Map(db.table), before);
  }
});

/* ---------------- two writers ---------------- */
// Runs a handler; returns { status, body } like the router would (a throw from ctx.fail -> its code; ctx.json -> its status and body).
const CODE = { invalid: 400, unauthenticated: 401, forbidden: 403, conflict: 409 };
async function call(route, ctx) {
  try {
    return { status: 200, body: await route.handler(ctx) };
  } catch (e) {
    if (e.sent) return e.sent;
    return { status: CODE[e.code] || 500, body: { error: { code: e.code, message: e.message } } };
  }
}

test("a PUT with the version it read is written and answers the new version", async () => {
  const db = fakeDb(NORMAL);
  const g = await call(GET, ctxOf(db));
  assert.equal(typeof (g.body.at || {})["x.needs"], "string", "GET gives the version of each document");
  const r = await call(
    PUT,
    ctxOf(db, {
      key: "x.needs",
      body: { value: { v: 1, d: [{ title: "A" }] }, base: (g.body.at || {})["x.needs"], gen: M.MIN_GEN }
    })
  );
  assert.equal(r.status, 200);
  assert.ok(r.body.at && r.body.at !== g.body.at["x.needs"], "the answer carries the new version");
  const r2 = await call(
    PUT,
    ctxOf(db, { key: "x.needs", body: { value: { v: 1, d: [{ title: "B" }] }, base: r.body.at, gen: M.MIN_GEN } })
  );
  assert.equal(r2.status, 200, "a single writer saving twice is never refused");
});

test("two PUTs of x.needs with the same base: the first answers 200, the second 409 (the concurrency rule of docs/CONTRACT.md)", async () => {
  const db = fakeDb(NORMAL);
  const base = (await call(GET, ctxOf(db))).body.at["x.needs"];
  const first = await call(
    PUT,
    ctxOf(db, { key: "x.needs", body: { value: { v: 1, d: [{ title: "Writer one" }] }, base, gen: M.MIN_GEN } })
  );
  const second = await call(
    PUT,
    ctxOf(db, { key: "x.needs", body: { value: { v: 1, d: [{ title: "Writer two" }] }, base, gen: M.MIN_GEN } })
  );
  assert.deepEqual([first.status, second.status], [200, 409]);
});

test("a PUT with a stale version is refused with 409 and the current document, and changes nothing", async () => {
  const db = fakeDb(NORMAL);
  const g = await call(GET, ctxOf(db));
  await call(
    PUT,
    ctxOf(db, {
      key: "x.needs",
      body: { value: { v: 1, d: [{ title: "First writer" }] }, base: (g.body.at || {})["x.needs"], gen: M.MIN_GEN }
    })
  );
  const before = db.table.get("x.needs");
  const r = await call(
    PUT,
    ctxOf(db, {
      key: "x.needs",
      body: { value: { v: 1, d: [{ title: "Stale writer" }] }, base: (g.body.at || {})["x.needs"], gen: M.MIN_GEN }
    })
  );
  assert.equal(r.status, 409);
  assert.equal(r.body.error.code, "conflict");
  assert.equal(JSON.stringify(r.body.current.value), before);
  assert.equal(typeof r.body.current.at, "string");
  assert.equal(db.table.get("x.needs"), before);
});
test("the same PUT with the version it read but NO generation (a page of the code of before) is refused 426 and writes nothing", async () => {
  const db = fakeDb(NORMAL);
  const g = await call(GET, ctxOf(db));
  const before = db.table.get("x.needs");
  const r = await call(
    PUT,
    ctxOf(db, { key: "x.needs", body: { value: { v: 1, d: [{ title: "A" }] }, base: (g.body.at || {})["x.needs"] } })
  );
  assert.equal(r.status, 426);
  assert.equal(r.body.error.code, "upgrade-required");
  assert.equal(db.table.get("x.needs"), before);
});

test("a PUT with a stale version and NO generation is refused 426 (not 409) and changes nothing", async () => {
  const db = fakeDb(NORMAL);
  const g = await call(GET, ctxOf(db));
  await call(
    PUT,
    ctxOf(db, {
      key: "x.needs",
      body: { value: { v: 1, d: [{ title: "First writer" }] }, base: (g.body.at || {})["x.needs"], gen: M.MIN_GEN }
    })
  );
  const before = db.table.get("x.needs");
  const r = await call(
    PUT,
    ctxOf(db, {
      key: "x.needs",
      body: { value: { v: 1, d: [{ title: "Stale writer" }] }, base: (g.body.at || {})["x.needs"] }
    })
  );
  assert.equal(r.status, 426);
  assert.equal(r.body.error.code, "upgrade-required");
  assert.equal(db.table.get("x.needs"), before);
});

test("a PUT that read no document (base null) is refused when one exists meanwhile; a PUT without base writes as before", async () => {
  const db = fakeDb(NORMAL);
  const r = await call(PUT, ctxOf(db, { key: "data", body: { value: { v: 2, d: {} }, base: null } }));
  assert.equal(r.status, 409);
  const r2 = await call(PUT, ctxOf(db, { key: "ui.new", body: { value: { v: 1, d: { a: 1 } }, base: null } }));
  assert.equal(r2.status, 200);
  const r3 = await call(PUT, ctxOf(db, { key: "data", body: { value: { v: 2, d: { old: "client" } } } }));
  assert.equal(r3.status, 200);
  assert.equal(db.table.get("data"), JSON.stringify({ v: 2, d: { old: "client" } }));
});

// A page: store.ts in its own vm, its GET answered from the handlers, its PUTs sent to the handlers.
type Need = { i?: number; need: string; state: string };
type Data = { people: { id: string; stage: string }[]; need: { title: string } };
/** The page's store.ts, as the tests use it. */
type Store = {
  get(key: "x.needs", fallback: unknown, version: string): Need[];
  get(key: "data", fallback: unknown, version: number): Data;
  get(key: string, fallback: unknown, version: number | string): unknown;
  set: (key: string, value: unknown, version: number) => void;
  save: (key: string) => void;
  flush: () => Promise<void>;
  error: () => unknown;
  keys: () => string[];
  load: (key: string, version: number) => Promise<{ priv: { [id: string]: { note?: string } } } | null>;
  merge: (base: unknown, mine: Need[], theirs: Need[]) => Need[];
};
/** The window the page runs in. */
type Sandbox = { [name: string]: unknown; window?: Sandbox; addEventListener?: () => void; AppStore?: Store };
async function openPage(db, scope?) {
  const g = await call(GET, ctxOf(db, { scope }));
  const ctx: Sandbox = {
    console,
    URLSearchParams,
    JSON,
    Promise,
    Error,
    Map,
    Set,
    Object,
    Array,
    String,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    location: { search: scope ? "?store=" + scope : "" },
    document: { body: null, getElementById: () => null, addEventListener: () => {} },
    XMLHttpRequest: class {
      status = 0;
      responseText = "";
      open() {}
      send() {
        this.status = g.status;
        this.responseText = JSON.stringify(g.body);
      }
    },
    fetch: async (url, init) => {
      const u = new URL(url, "http://localhost");
      const key = decodeURIComponent(u.pathname.split("/").pop() ?? ""),
        sc = u.searchParams.get("scope") || undefined;
      const r = await call(PUT, ctxOf(db, { scope: sc, key, body: JSON.parse(String(init.body)) }));
      return { ok: r.status === 200, status: r.status, json: async () => r.body };
    }
  };
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(scriptOf(storeFile), ctx);
  assert.ok(ctx.AppStore);
  return ctx.AppStore;
}

const SEED = {
  data: {
    v: 2,
    d: {
      people: [
        { id: "sample-1", stage: "Sourced" },
        { id: "sample-2", stage: "Sourced" }
      ],
      need: { title: "Seed need" }
    }
  },
  "x.needs": {
    v: "1.2",
    d: [
      { i: 0, need: "Need zero", state: "running" },
      { i: 1, need: "Need one", state: "running" }
    ]
  }
};

for (const scope of [undefined, "v3-data"]) {
  test(`two pages: A adds a need and a person, B with an older copy changes a state and a stage: both stay${scope ? " (scope " + scope + ")" : ""}`, async () => {
    const pre = scope ? "@" + scope + "/" : "";
    const db = fakeDb(Object.fromEntries(Object.entries(SEED).map(([k, v]) => [pre + k, v])));
    const A = await openPage(db, scope),
      B = await openPage(db, scope);
    const an = A.get("x.needs", [], "1.2"),
      ad = A.get("data", {}, 2),
      bn = B.get("x.needs", [], "1.2"),
      bd = B.get("data", {}, 2);
    an.push({ i: 2, need: "Need added by A", state: "running" });
    A.save("x.needs");
    ad.people.push({ id: "sample-3", stage: "Sourced" });
    A.save("data");
    await A.flush();
    bn[0].state = "paused";
    B.save("x.needs");
    const second = bd.people.find(p => p.id === "sample-2");
    assert.ok(second);
    second.stage = "Replied";
    B.save("data");
    await B.flush();
    assert.equal(B.error(), null, "B saved without an error");
    const C = await openPage(db, scope);
    const cn = C.get("x.needs", [], "1.2"),
      cd = C.get("data", {}, 2);
    assert.deepEqual(
      cn.map(n => n.need),
      ["Need zero", "Need one", "Need added by A"],
      "A's need is still there"
    );
    assert.equal(cn[0].state, "paused", "B's state change is there");
    assert.deepEqual(
      cd.people.map(p => p.id),
      ["sample-1", "sample-2", "sample-3"],
      "A's person is still there"
    );
    assert.equal(cd.people[1].stage, "Replied", "B's stage change is there");
    assert.ok(
      bn.some(n => n.need === "Need added by A"),
      "page B's own copy now holds A's need too (merged in place)"
    );
    if (scope)
      assert.ok(
        [...db.table.keys()].every(k => k.startsWith("@")),
        "the test scope wrote no normal row"
      );
  });
}

test("the merge keeps a delete of the writer when the other side did not touch the record", async () => {
  const db = fakeDb(SEED);
  const A = await openPage(db),
    B = await openPage(db);
  const ad = A.get("data", {}, 2),
    bd = B.get("data", {}, 2);
  ad.need.title = "Title by A";
  A.save("data");
  await A.flush();
  bd.people.splice(0, 1);
  B.save("data");
  await B.flush();
  const cd = (await openPage(db)).get("data", {}, 2);
  assert.deepEqual(
    cd.people.map(p => p.id),
    ["sample-2"]
  );
  assert.equal(cd.need.title, "Title by A");
});

test("the merge with no common copy never doubles a list kept by place", async () => {
  const S = (await openPage(fakeDb({}))).merge;
  const seed = [
    { need: "Zero", state: "running" },
    { need: "One", state: "running" }
  ];
  const out = S(
    undefined,
    [
      { need: "Zero", state: "paused" },
      { need: "One", state: "running" }
    ],
    seed
  );
  assert.equal(Array.isArray(out) && out.length, 2, "two needs, not four");
  assert.equal(out[0].state, "paused");
});

/*
   store.ts leaves "x.people-raw." out of its start load and fetches one such key on demand (AppStore.load). Invented values only. */
/* the page adds a note to a private record */
const PRIV: { [id: string]: { gender: string; birthDate: string; note?: string } } = {
  "pdl-a": { gender: "female", birthDate: "1979-03-14" }
};
const R4 = {
  ...NORMAL,
  "x.searches": {
    v: "1.1",
    d: [{ name: "Invented search", pdlRawKey: "x.people-raw.k1", pdlPeople: [{ id: "pdl-a", name: "Invented A" }] }]
  },
  "x.people-raw.k1": {
    v: 1,
    d: {
      people: [{ id: "pdl-a", name: "Invented A" }],
      priv: PRIV
    }
  },
  "x.people-raw.k2": { v: 1, d: { people: [], priv: {} } }
};
/* the router's own code-to-status table (router.ts ERROR_STATUS), so a not-found answers 404 as in the app */
const { ERROR_STATUS } = await import(
  pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../router.ts")).href
);
async function call4(route, ctx) {
  try {
    return { status: 200, body: await route.handler(ctx) };
  } catch (e) {
    if (e.sent) return e.sent;
    return { status: ERROR_STATUS[e.code] || 500, body: { error: { code: e.code, message: e.message } } };
  }
}
const ONE = () => M.routes.find(r => r.method === "GET" && r.path === "/api/v3/state/:key");
const ctxQ = (db, query, key?) => ({
  ...ctxOf(db, { key }),
  query: new URLSearchParams(query),
  req: { method: "GET", headers: ctxOf(db).req.headers }
});

test("U1 GET with skip=x.people-raw. leaves those documents out and every other document byte-equal", async () => {
  const db = fakeDb(R4);
  const all = await call(GET, ctxOf(db));
  const some = await call(GET, ctxQ(db, "skip=x.people-raw."));
  assert.equal(some.status, 200);
  assert.deepEqual(
    Object.keys(some.body.docs).sort(),
    Object.keys(all.body.docs)
      .filter(k => !k.startsWith("x.people-raw."))
      .sort()
  );
  for (const k of Object.keys(some.body.docs)) {
    assert.equal(JSON.stringify(some.body.docs[k]), JSON.stringify(all.body.docs[k]));
    assert.equal(some.body.at[k], all.body.at[k]);
  }
  assert.ok(!Object.keys(some.body.at).some(k => k.startsWith("x.people-raw.")));
});

test("U1 a skip prefix that is not a key prefix is refused", async () => {
  const r = await call(GET, ctxQ(fakeDb(R4), "skip=" + encodeURIComponent("x pdl;drop")));
  assert.equal(r.status, 400);
});

test("U2 GET /state/:key answers one document with its version; a missing key is 404; a bad key 400", async () => {
  const route = ONE();
  assert.ok(route, "a GET route for one key exists");
  const db = fakeDb(R4);
  const r = await call4(route, ctxQ(db, "", "x.people-raw.k1"));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.value, R4["x.people-raw.k1"]);
  assert.equal(r.body.key, "x.people-raw.k1");
  assert.equal(typeof r.body.at, "string");
  assert.equal((await call4(route, ctxQ(db, "", "x.people-raw.none"))).status, 404);
  assert.equal((await call4(route, ctxQ(db, "", "Bad Key!"))).status, 400);
});

test("U2 GET /state/:key reads in the test scope only", async () => {
  const route = ONE();
  assert.ok(route, "a GET route for one key exists");
  const db = fakeDb({
    "x.people-raw.k1": R4["x.people-raw.k1"],
    "@v3-data/x.people-raw.k1": { v: 1, d: { people: [], priv: { scoped: true } } }
  });
  const r = await call4(route, ctxQ(db, "scope=v3-data", "x.people-raw.k1"));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.value.d.priv, { scoped: true });
});

/* Every request is counted. */
async function openPage4(db, { failOne = false } = {}) {
  const seen: { start: string[]; one: string[]; put: string[] } = { start: [], one: [], put: [] };
  const ctx: Sandbox = {
    console,
    URLSearchParams,
    JSON,
    Promise,
    Error,
    Map,
    Set,
    Object,
    Array,
    String,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    location: { search: "" },
    document: { body: null, getElementById: () => null, addEventListener: () => {} },
    XMLHttpRequest: class {
      url = "";
      status = 0;
      responseText = "";
      open(m, url) {
        this.url = url;
      }
      send(): Promise<void> | void {
        seen.start.push(this.url);
        const u = new URL(this.url, "http://localhost");
        const c = ctxQ(db, u.search.slice(1));
        return call(GET, c).then(g => {
          this.status = g.status;
          this.responseText = JSON.stringify(g.body);
        });
      }
    },
    fetch: async (url, init: { method?: string; body?: string } = {}) => {
      const u = new URL(url, "http://localhost"),
        key = decodeURIComponent(u.pathname.split("/").pop() ?? "");
      if (!init.method || init.method === "GET") {
        seen.one.push(key);
        if (failOne)
          return { ok: false, status: 503, json: async () => ({ error: { code: "unavailable", message: "test" } }) };
        const r = await call4(ONE(), ctxQ(db, u.search.slice(1), key));
        return { ok: r.status === 200, status: r.status, json: async () => r.body };
      }
      seen.put.push(key);
      const r = await call(PUT, ctxOf(db, { key, body: JSON.parse(String(init.body)) }));
      return { ok: r.status === 200, status: r.status, json: async () => r.body };
    }
  };
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  vm.createContext(ctx);
  /* the start GET is synchronous in store.ts: answer it before the script runs */
  /* the page asks with its OWN list of prefixes (LAZY in store.ts); the stand-in answers that exact list, so a prefix added to the page cannot leave this test answering the full state */
  const storeText = scriptOf(storeFile);
  const lazyFound = /const LAZY = (\[[^\]]*\])/.exec(storeText);
  assert.ok(lazyFound?.[1]);
  const lazy = JSON.parse(lazyFound[1]).join(",");
  const g = await call(GET, ctxQ(db, "skip=" + lazy));
  const gAll = await call(GET, ctxOf(db));
  ctx.XMLHttpRequest = class {
    url = "";
    status = 0;
    responseText = "";
    open(m, url) {
      this.url = url;
    }
    send() {
      seen.start.push(this.url);
      const u = new URL(this.url, "http://localhost");
      const r = u.searchParams.get("skip") === lazy ? g : gAll;
      this.status = r.status;
      this.responseText = JSON.stringify(r.body);
    }
  };
  vm.runInContext(storeText, ctx);
  assert.ok(ctx.AppStore);
  return { S: ctx.AppStore, seen };
}

test("U1 U3 at start the page asks once, leaves x.people-raw.* out, and holds every other document as before", async () => {
  const db = fakeDb(R4);
  const { S, seen } = await openPage4(db);
  assert.equal(seen.start.length, 1);
  assert.match(seen.start[0], /[?&]skip=x\.people-raw\./);
  assert.ok(!S.keys().some(k => k.startsWith("x.people-raw.")), "no x.people-raw document at start");
  assert.deepEqual(S.get("x.searches", null, "1.1"), R4["x.searches"].d);
  assert.deepEqual(S.get("data", null, 2), NORMAL.data.d);
  assert.deepEqual(S.get("x.needs", null, 1), NORMAL["x.needs"].d);
  assert.equal(seen.one.length + seen.put.length, 0);
});

test("U2 load(key) fetches one document once; a second load makes no request; the document is then saved with its version", async () => {
  const db = fakeDb(R4);
  const { S, seen } = await openPage4(db);
  assert.equal(typeof S.load, "function", "AppStore.load exists");
  const d = await S.load("x.people-raw.k1", 1);
  assert.deepEqual(d, R4["x.people-raw.k1"].d);
  assert.deepEqual(seen.one, ["x.people-raw.k1"]);
  const d2 = await S.load("x.people-raw.k1", 1);
  assert.equal(d2, d);
  assert.equal(seen.one.length, 1);
  assert.deepEqual(S.get("x.people-raw.k1", null, 1), R4["x.people-raw.k1"].d);
  d.priv["pdl-a"].note = "kept";
  S.save("x.people-raw.k1");
  await S.flush();
  assert.equal(S.error(), null, "saved without a conflict (the version read on load is sent)");
  const saved = db.table.get("x.people-raw.k1");
  assert.ok(saved);
  assert.equal(JSON.parse(saved).d.priv["pdl-a"].note, "kept");
});

test("U4 load(key) rejects when the route fails, and a later load tries again", async () => {
  const db = fakeDb(R4);
  const { S, seen } = await openPage4(db, { failOne: true });
  await assert.rejects(() => S.load("x.people-raw.k1", 1));
  await assert.rejects(() => S.load("x.people-raw.k1", 1));
  assert.equal(seen.one.length, 2);
});

test("U2 load(key) of a key that does not exist yet resolves with null, and a later set saves it as new", async () => {
  const db = fakeDb(R4);
  const { S } = await openPage4(db);
  assert.equal(typeof S.load, "function", "AppStore.load exists");
  assert.equal(await S.load("x.people-raw.new1", 1), null);
  S.set("x.people-raw.new1", { people: [], priv: {} }, 1);
  await S.flush();
  assert.equal(S.error(), null);
  assert.ok(db.table.has("x.people-raw.new1"));
});

test("R3 the scope server is refused (400 invalid, field scope) on the list read, the one-key read and the write: no document answered, nothing written; every other scope name works", async () => {
  const SERVER_DOCS = {
    "@server/people-run.0000aaaa-run": { v: 2, status: "done", criteria: { invented: true } },
    "@server/similar-run.0000bbbb-run": { v: 1, need: "need-inv" },
    "@server/client-logo.none.77": { r: "none" }
  };
  const db = fakeDb({ ...NORMAL, ...SERVER_DOCS });
  const before = new Map(db.table);
  const ONE = M.routes.find(r => r.method === "GET" && r.path === "/api/v3/state/:key");
  const withField = ctx => ({
    ...ctx,
    fail: (code, message, field = null) => {
      throw Object.assign(new Error(message), { code, field });
    }
  });
  const refusal = async p => {
    let e: (Error & { code?: string; field?: string }) | null = null,
      out;
    try {
      out = await p;
    } catch (x) {
      if (!(x instanceof Error)) throw x;
      e = x;
    }
    assert.equal(out, undefined, `answered ${JSON.stringify(out)}`);
    return e;
  };
  for (const [name, p] of [
    ["list", GET.handler(withField(ctxOf(db, { scope: "server" })))],
    [
      "one key",
      ONE.handler(
        withField({
          ...ctxOf(db, { scope: "server", key: "people-run.0000aaaa-run" }),
          req: { method: "GET", headers: ctxOf(db).req.headers }
        })
      )
    ],
    [
      "write",
      PUT.handler(
        withField(
          ctxOf(db, { scope: "server", key: "people-run.0000aaaa-run", body: { value: { v: 9, status: "running" } } })
        )
      )
    ],
    [
      "write, with base",
      PUT.handler(
        withField(ctxOf(db, { scope: "server", key: "similar-run.new", body: { value: { v: 1 }, base: null } }))
      )
    ]
  ]) {
    const e = await refusal(p);
    assert.deepEqual([e && e.code, e && e.field], ["invalid", "scope"], `${name}: ${e && e.message}`);
  }
  assert.deepEqual(new Map(db.table), before, "nothing was written");
  for (const scope of ["servers", "server-1", "test", "t9"]) {
    await PUT.handler(ctxOf(db, { scope, key: "ui.dash", body: { value: { v: 1, d: { scope } } } }));
    const r = await GET.handler(ctxOf(db, { scope }));
    assert.deepEqual(Object.keys(r.docs), ["ui.dash"], scope);
    assert.equal(r.docs["ui.dash"].d.scope, scope);
    assert.equal(
      (
        await ONE.handler({
          ...ctxOf(db, { scope, key: "ui.dash" }),
          req: { method: "GET", headers: ctxOf(db).req.headers }
        })
      ).value.d.scope,
      scope
    );
  }
  const normal = await GET.handler(ctxOf(db));
  assert.ok(!Object.keys(normal.docs).some(k => k.includes("run.")), "the normal read never carries a server document");
});
