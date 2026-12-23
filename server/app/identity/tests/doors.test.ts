/* No door: once the start has handed over a sign-in connector (useSignIn), no header, query, other cookie or
   environment name gives an identity; only a session of that connector does. The test identity (twin) needs the
   four guards of test-opening.ts. No database: the route of fixtures/whoami answers the caller.
   Connector: the contract's fixture sign-in connector (server/connectors/fixtures/sign-in/, invented person). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Socket } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAppRouter } from "../../router.ts";
import { fakeDatabase } from "../../db/fake-database.ts";
import { useSignIn, SESSION_COOKIE } from "../signin.ts";
import { twinSessionCookie } from "../twin-session.ts";
import fixture from "../../../connectors/fixtures/sign-in/index.mjs";
import { portOf } from "../../../port-of.ts";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "fixtures", "whoami");
const PATH = "/api/screens/zz-whoami";
const servers: http.Server[] = [];

async function serve(twin) {
  const router = await createAppRouter({ db: fakeDatabase(), twin, roots: [ROOT] });
  const srv = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => srv.listen(0, "127.0.0.1", () => ok(undefined)));
  servers.push(srv);
  return { router, base: `http://127.0.0.1:${portOf(srv)}` };
}
const get = async (base, headers = {}, query = "") => {
  const r = await fetch(base + PATH + query, { headers });
  return { status: r.status, body: await r.json() };
};

const DOORS = {
  "edge headers (session)": {
    "x-vibe-auth-via": "session",
    "x-vibe-user-id": "u-invented-door",
    "x-vibe-user-email": "door.one@example.com"
  },
  "edge app-token with the probe headers": {
    "x-vibe-auth-via": "app-token",
    "x-app-probe-secret": "invented-probe-secret",
    "x-app-probe-person": "member-door-1"
  },
  "the twin's test header": { "x-app-test-person": "member-door-1" },
  "a signed twin cookie": { cookie: twinSessionCookie("member-door-1").split(";")[0] },
  "a cookie of another name": { cookie: "nx_session=member-door-1; app_twin_person=member-door-1" }
};
const keepEnv = { ...process.env };

before(() => {
  process.env.APP_PROBE_SECRET = "invented-probe-secret";
  useSignIn(fixture, "fixture");
});
after(async () => {
  useSignIn(null);
  for (const k of Object.keys(process.env)) if (!(k in keepEnv)) delete process.env[k];
  Object.assign(process.env, keepEnv);
  for (const s of servers) await new Promise(ok => s.close(() => ok(undefined)));
});

test("with a sign-in connector in use, no header, query or other cookie gives an identity (twin off)", async () => {
  const { base } = await serve(false);
  const opened: string[] = [];
  for (const [name, headers] of Object.entries(DOORS)) {
    const r = await get(base, headers);
    if (r.status !== 401) opened.push(`${name}: ${r.status} ${JSON.stringify(r.body)}`);
  }
  for (const q of ["?userId=member-door-1", "?person=member-door-1", "?identity=member-door-1"]) {
    const r = await get(base, {}, q);
    if (r.status !== 401) opened.push(`query ${q}: ${r.status}`);
  }
  assert.deepEqual(opened, [], "a door gives an identity");
});

test("environment names give no identity", async () => {
  Object.assign(process.env, {
    APP_TWIN: "1",
    APP_TEST_PERSON: "member-door-1",
    MOONSHINE_USER: "member-door-1",
    USER_ID: "member-door-1"
  });
  try {
    const { base } = await serve(false);
    assert.equal((await get(base)).status, 401);
  } finally {
    for (const k of ["APP_TWIN", "APP_TEST_PERSON", "MOONSHINE_USER", "USER_ID"]) delete process.env[k];
  }
});

test("the twin's identity needs MOONSHINE_TEST_HOOKS=1 outside production, even on a twin router", async () => {
  const { base } = await serve(true);
  delete process.env.MOONSHINE_TEST_HOOKS;
  assert.equal((await get(base, DOORS["the twin's test header"])).status, 401, "twin without MOONSHINE_TEST_HOOKS");
  process.env.MOONSHINE_TEST_HOOKS = "1";
  process.env.NODE_ENV = "production";
  assert.equal((await get(base, DOORS["the twin's test header"])).status, 401, "twin in production");
  delete process.env.NODE_ENV;
  const ok = await get(base, DOORS["the twin's test header"]);
  assert.equal(ok.status, 200, "the guarded test identity from this machine");
  assert.equal(ok.body.userId, "member-door-1");
  delete process.env.MOONSHINE_TEST_HOOKS;
});

test("the twin's identity is refused to a forwarded request (x-forwarded-for, forwarded, x-real-ip), as the test opening", async () => {
  process.env.MOONSHINE_TEST_HOOKS = "1";
  try {
    const { base } = await serve(true);
    for (const h of [
      { "x-forwarded-for": "203.0.113.7" },
      { forwarded: "for=203.0.113.7" },
      { "x-real-ip": "203.0.113.7" }
    ]) {
      const r = await get(base, { ...DOORS["the twin's test header"], ...h });
      assert.equal(r.status, 401, `${JSON.stringify(h)}: ${r.status}`);
    }
  } finally {
    delete process.env.MOONSHINE_TEST_HOOKS;
  }
});

test("a failure of the sign-in connector answers 503 with a plain sentence, never the database's own words", async () => {
  const { createRequestHandler } = await import("../gate.ts");
  const broken = {
    ...fixture,
    sessionOf: async () => {
      throw new Error("invented internal detail: too many clients already");
    }
  };
  useSignIn(broken, "broken");
  try {
    const router = await createAppRouter({ db: fakeDatabase(), twin: false, roots: [ROOT] });
    const handle = createRequestHandler({
      app: router,
      signIn: broken,
      productName: "Invented Product",
      env: { PORT: "1" }
    });
    const srv = http.createServer((req, res) => handle(req, res, new URL(req.url ?? "/", "http://x")));
    await new Promise(ok => srv.listen(0, "127.0.0.1", () => ok(undefined)));
    servers.push(srv);
    const r = await fetch(`http://127.0.0.1:${portOf(srv)}${PATH}`, {
      headers: { cookie: "moonshine.session_token=x" }
    });
    const text = await r.text();
    assert.equal(r.status, 503, text);
    assert.doesNotMatch(text, /invented internal detail|too many clients/, "the answer carries the internal words");
  } finally {
    useSignIn(fixture, "fixture");
  }
});

test("the twin's identity is refused to a request from another machine", async () => {
  process.env.MOONSHINE_TEST_HOOKS = "1";
  try {
    const { router } = await serve(true);
    const out = { status: 0, body: "" };
    const socket = Object.defineProperty(new Socket(), "remoteAddress", { value: "10.0.0.5" });
    const req = Object.assign(new http.IncomingMessage(socket), {
      method: "GET",
      url: PATH,
      headers: { "x-app-test-person": "member-door-1" }
    });
    const res = new http.ServerResponse(req);
    res.end = b => {
      out.body += b ?? "";
      return res;
    };
    await router.handle(req, res, new URL(PATH, "http://x"));
    out.status = res.headersSent ? res.statusCode : 0;
    assert.equal(out.status, 401, `answered ${out.status} ${out.body}`);
  } finally {
    delete process.env.MOONSHINE_TEST_HOOKS;
  }
});

test("a session of the sign-in connector in use gives its person", async () => {
  const { base } = await serve(false);
  const s = await fixture.signIn({ email: "ines.vandaal@example.test", password: "invented-password" });
  assert.equal(s.ok, true);
  const r = await get(base, { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.session)}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.userId, "member-fixture-1");
  assert.equal(
    (await get(base, { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.session)}x` })).status,
    401,
    "a changed session"
  );
});
