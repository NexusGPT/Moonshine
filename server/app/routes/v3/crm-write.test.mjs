// node --test server/app/routes/v3/crm-write.test.mjs : the CRM write route of the side panel (W6). Writing is switched off on
// every server today: GET says so, POST checks the body and answers { available: false, reason }. No call to CRM: the CRM tool is
// wired to a stub that counts calls, and the count must stay 0. No network, no database. Every value is invented.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { ApiError, ERROR_STATUS } from "../../router.mjs";
import { wireCrmExecute } from "../../../../src/contracts/crm-connector.mjs";

/* The route file is loaded softly so that, before it exists, every test fails on its assertion (no route), not on an import crash. */
let routes = [];
try { ({ routes } = await import("./crm-write.mjs")); } catch (e) { routes = []; }

const PATH = "/api/v3/crm/write";
const OFF = "Writing to the CRM is switched off on this server";
let crmCalls = 0;
const env = { ...process.env };

async function call(method, { body, signedIn = true } = {}) {
  const route = routes.find((r) => r.method === method && r.path === PATH);
  assert.ok(route, `no route ${method} ${PATH}`);
  const ctx = {
    requestId: "test-req", twin: false, params: {}, query: new URLSearchParams(""),
    req: { headers: signedIn ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" } : {} },
    readJson: async () => body,
    fail: (code, message, field = null) => { throw new ApiError(code, message, field); },
  };
  try {
    return { status: 200, body: await route.handler(ctx) };
  } catch (e) {
    if (!(e instanceof ApiError)) return { status: 500, body: { error: { code: "internal", message: String(e?.message ?? e) } } };
    return { status: ERROR_STATUS[e.code], body: { error: { code: e.code, message: e.message, field: e.field } } };
  }
}

const good = (over = {}) => ({ kind: "candidate", person: { id: "sample-7", name: "Invented Person" }, fields: { first: "Invented", last: "Person", email: "invented@example.com" }, leftOut: [], ...over });

beforeEach(() => { crmCalls = 0; wireCrmExecute(async () => { crmCalls++; return {}; }); });
afterEach(() => {
  wireCrmExecute(null);
  if (env.CRM_MODE === undefined) delete process.env.CRM_MODE; else process.env.CRM_MODE = env.CRM_MODE;
});

test("W6 GET: { mode, enabled: false, reason } in sample mode and in real mode, no call to CRM", async () => {
  for (const mode of ["sample", "real"]) {
    process.env.CRM_MODE = mode;
    const r = await call("GET");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(Object.keys(r.body).sort(), ["enabled", "mode", "reason"]);
    assert.equal(r.body.enabled, false);
    assert.equal(r.body.reason, OFF);
    assert.equal(r.body.mode, mode);
  }
  assert.equal(crmCalls, 0);
});

test("W6 POST: a good body for each kind answers { available: false, reason }, no call to CRM", async () => {
  process.env.CRM_MODE = "real";
  for (const b of [good(), good({ kind: "note", fields: { type: "Call", text: "Invented note" } }), good({ kind: "state", fields: { state: "1st Interview" } }), good({ leftOut: ["email"], fields: { first: "Invented", last: "Person" } })]) {
    const r = await call("POST", { body: b });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body, { available: false, reason: OFF });
  }
  assert.equal(crmCalls, 0);
});

test("W6 POST: a wrong body is a 400 naming its field", async () => {
  const cases = [
    [null, null], [[], null], ["text", null],
    [good({ kind: "delete" }), "kind"], [good({ kind: undefined }), "kind"],
    [good({ person: null }), "person"], [good({ person: "x" }), "person"], [good({ person: {} }), "person"],
    [good({ fields: null }), "fields"], [good({ fields: [] }), "fields"], [good({ fields: {} }), "fields"],
    [good({ leftOut: "email" }), "leftOut"], [good({ leftOut: [3] }), "leftOut"],
    [good({ leftOut: ["email"], fields: { first: "A", email: "invented@example.com" } }), "leftOut"],
  ];
  for (const [b, field] of cases) {
    const r = await call("POST", { body: b });
    assert.equal(r.status, 400, `body ${JSON.stringify(b)} gave ${r.status} ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.code, "invalid");
    assert.equal(r.body.error.field, field, `body ${JSON.stringify(b)}`);
  }
  assert.equal(crmCalls, 0);
});

test("W6 who may call: a person not signed in gets 401 on GET and POST", async () => {
  for (const m of ["GET", "POST"]) {
    const r = await call(m, { body: good(), signedIn: false });
    assert.equal(r.status, 401, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "unauthenticated");
  }
  assert.equal(crmCalls, 0);
});
