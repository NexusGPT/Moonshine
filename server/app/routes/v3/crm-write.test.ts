// node --test server/app/routes/v3/crm-write.test.ts : the CRM write route of "Add to the CRM" (W6). GET says whether the CRM
// connector can write (it has writeCandidate); POST checks the body, writes a candidate record through the connector and answers
// { written: true, crmId }, 409 { exists, crmId } when the CRM holds the person, { available: false, reason } when the connector
// only reads. The connector is a stub that counts its writes. No network, no database. Every value is invented.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { ApiError, ERROR_STATUS } from "../../router.ts";
import type { Ctx } from "../../router.ts";
import { ConnectorError } from "../../../connectors/errors.ts";

/* The route file is loaded softly so that, before it exists, every test fails on its assertion (no route), not on an import crash. */
let routes: typeof import("./crm-write.ts").routes = [];
let wireCrmWriter: typeof import("./crm-write.ts").wireCrmWriter = () => {};
let NO_WRITE = "",
  KIND_OFF = "";
try {
  ({ routes, wireCrmWriter, NO_WRITE, KIND_OFF } = await import("./crm-write.ts"));
} catch (e) {
  routes = [];
}

const PATH = "/api/v3/crm/write";
const refuseDb = async () => {
  throw new Error("the CRM write route reads no database");
};
let writes: unknown[] = [];
const held = new Set();
const writing = {
  label: "Invented CRM",
  async writeCandidate(a) {
    writes.push(a);
    const crmId = `candidate-${a.personId}`;
    if (held.has(crmId)) return { crmId, created: false };
    held.add(crmId);
    return { crmId, created: true };
  }
};
const reading = { label: "Invented CRM" };
const env = { ...process.env };

async function call(method: string, { body, signedIn = true }: { body?: unknown; signedIn?: boolean } = {}) {
  const route = routes.find(r => r.method === method && r.path === PATH);
  assert.ok(route, `no route ${method} ${PATH}`);
  let sent: { status: number; body: unknown } | null = null;
  const req = Object.assign(new IncomingMessage(new Socket()), {
    headers: signedIn ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" } : {}
  });
  const ctx: Ctx = {
    req,
    res: new ServerResponse(req),
    url: new URL(`http://x${PATH}`),
    db: { configured: false, query: refuseDb, transaction: refuseDb, close: refuseDb },
    requestId: "test-req",
    twin: false,
    params: {},
    query: new URLSearchParams(""),
    readJson: async () => body,
    json: (status, b) => {
      sent = { status, body: b };
    },
    fail: (code, message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  try {
    const value = await route.handler(ctx);
    const done = sent ?? { status: 200, body: value };
    return { status: done.status, body: done.body === undefined ? undefined : JSON.parse(JSON.stringify(done.body)) };
  } catch (e) {
    if (!(e instanceof ApiError))
      return { status: 500, body: { error: { code: "internal", message: String(e?.message ?? e) } } };
    return { status: ERROR_STATUS[e.code], body: { error: { code: e.code, message: e.message, field: e.field } } };
  }
}

const good = (over = {}) => ({
  kind: "candidate",
  person: { id: "sample-7", name: "Invented Person" },
  fields: { name: "Invented Person", title: "Invented title", email: "invented@example.com" },
  leftOut: [],
  ...over
});

beforeEach(() => {
  writes = [];
  held.clear();
  wireCrmWriter(async () => writing);
});
afterEach(() => {
  wireCrmWriter(null);
  if (env.CRM_MODE === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = env.CRM_MODE;
});

test("W6 GET: enabled true when the CRM connector can write, false with the reason when it only reads", async () => {
  process.env.CRM_MODE = "sample";
  let r = await call("GET");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { mode: "sample", enabled: true, reason: null });
  wireCrmWriter(async () => reading);
  r = await call("GET");
  assert.deepEqual(r.body, { mode: "sample", enabled: false, reason: NO_WRITE });
  wireCrmWriter(async () => {
    throw new Error("invented load failure");
  });
  r = await call("GET");
  assert.equal(r.body.enabled, false);
  assert.ok(r.body.reason);
  assert.equal(writes.length, 0);
});

test("W6 POST: a candidate is written once through the connector; the second write is 409 exists with the same crmId", async () => {
  let r = await call("POST", { body: good() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { written: true, crmId: "candidate-sample-7" });
  assert.deepEqual(writes, [
    {
      personId: "sample-7",
      name: "Invented Person",
      fields: { name: "Invented Person", title: "Invented title", email: "invented@example.com" }
    }
  ]);
  r = await call("POST", { body: good() });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body, { exists: true, crmId: "candidate-sample-7" });
});

test("W6 POST: a field left out is not written; the name falls back to person.name", async () => {
  const r = await call("POST", { body: good({ leftOut: ["email"], fields: { title: "Invented title" } }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(writes[0], { personId: "sample-7", name: "Invented Person", fields: { title: "Invented title" } });
});

test("W6 POST: a first or last name corrected in the panel is the name of the record", async () => {
  await call("POST", { body: good({ fields: { first: "Inventa", last: "Persson", title: "Invented title" } }) });
  assert.deepEqual(writes[0], {
    personId: "sample-7",
    name: "Inventa Persson",
    fields: { first: "Inventa", last: "Persson", title: "Invented title" }
  });
});

test("W6 POST: note and state are not written; a connector that only reads answers { available: false, reason }", async () => {
  for (const b of [
    good({ kind: "note", fields: { type: "Call", text: "Invented note" } }),
    good({ kind: "state", fields: { state: "1st Interview" } })
  ]) {
    const r = await call("POST", { body: b });
    assert.deepEqual(r.body, { available: false, reason: KIND_OFF });
  }
  wireCrmWriter(async () => reading);
  const r = await call("POST", { body: good() });
  assert.deepEqual(r.body, { available: false, reason: NO_WRITE });
  assert.equal(writes.length, 0);
});

test("W6 POST: the CRM's refusal is a 422, its silence a 503", async () => {
  wireCrmWriter(async () => ({
    label: "Invented CRM",
    async writeCandidate() {
      throw new ConnectorError("refused", "invented refusal");
    }
  }));
  assert.equal((await call("POST", { body: good() })).status, 422);
  wireCrmWriter(async () => ({
    label: "Invented CRM",
    async writeCandidate() {
      throw new ConnectorError("unavailable");
    }
  }));
  assert.equal((await call("POST", { body: good() })).status, 503);
});

test("W6 POST: a wrong body is a 400 naming its field", async () => {
  const cases = [
    [null, null],
    [[], null],
    ["text", null],
    [good({ kind: "delete" }), "kind"],
    [good({ kind: undefined }), "kind"],
    [good({ person: null }), "person"],
    [good({ person: "x" }), "person"],
    [good({ person: {} }), "person"],
    [good({ fields: null }), "fields"],
    [good({ fields: [] }), "fields"],
    [good({ fields: {} }), "fields"],
    [good({ person: { id: "sample-7" }, fields: { title: "Invented title" } }), "fields"],
    [good({ leftOut: "email" }), "leftOut"],
    [good({ leftOut: [3] }), "leftOut"],
    [good({ leftOut: ["email"], fields: { first: "A", email: "invented@example.com" } }), "leftOut"]
  ];
  for (const [b, field] of cases) {
    const r = await call("POST", { body: b });
    assert.equal(r.status, 400, `body ${JSON.stringify(b)} gave ${r.status} ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.code, "invalid");
    assert.equal(r.body.error.field, field, `body ${JSON.stringify(b)}`);
  }
  assert.equal(writes.length, 0);
});

test("W6 who may call: a person not signed in gets 401 on GET and POST", async () => {
  for (const m of ["GET", "POST"]) {
    const r = await call(m, { body: good(), signedIn: false });
    assert.equal(r.status, 401, JSON.stringify(r.body));
    assert.equal(r.body.error.code, "unauthenticated");
  }
  assert.equal(writes.length, 0);
});
