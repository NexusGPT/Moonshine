// node --test server/app/routes/v3/crm-views.test.mjs : the views of the CRM for the People page. GET /api/v3/crm/views answers the
// views of the CRM connector ([] when it offers none); GET /api/v3/crm/view?id= answers a page of the people of one view, with the
// cursor of the next page. The connector is the fixture CRM connector, or a stub. No network, no database. Every value is invented.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { ApiError, ERROR_STATUS } from "../../router.mjs";
/** @import { Ctx } from "../../router.mjs" */
import { ConnectorError } from "../../../connectors/errors.mjs";
import fixture from "../../../connectors/fixtures/crm/index.mjs";
import { routes, wireCrmViews } from "./crm-views.mjs";

const SIGNED_IN = { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" };

const refuseDb = async () => {
  throw new Error("the CRM views routes read no database");
};

/** @param {string} path @param {{ query?: string, headers?: { [name: string]: string } }} [o] */
async function call(path, { query = "", headers = SIGNED_IN } = {}) {
  const route = routes.find(r => r.method === "GET" && r.path === path);
  assert.ok(route, `no route GET ${path}`);
  const req = Object.assign(new IncomingMessage(new Socket()), { headers });
  /** @type {Ctx} */
  const ctx = {
    req,
    res: new ServerResponse(req),
    url: new URL(`http://x${path}`),
    db: { configured: false, query: refuseDb, transaction: refuseDb, close: refuseDb },
    requestId: "test-req",
    twin: false,
    params: {},
    query: new URLSearchParams(query),
    readJson: async () => undefined,
    json: () => {},
    fail: (code, message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  try {
    return { status: 200, body: JSON.parse(JSON.stringify(await route.handler(ctx))) };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return { status: ERROR_STATUS[e.code], body: { error: { code: e.code, field: e.field } } };
  }
}

/* A connector with three invented people in one view, two to a page. */
const PEOPLE = ["Neliah Brustor", "Tobiah Quellmar", "Ysolde Vantreck"].map((name, i) => ({
  id: `person-${i + 1}`,
  name,
  headline: null,
  email: `invented-${i + 1}@example.test`,
  location: null,
  skills: [],
  positions: [],
  history: []
}));
const paged = {
  label: "Invented CRM",
  views: async () => [{ id: "bench", label: "On the bench" }],
  viewPeople: async (/** @type {{ id: string, after?: string }} */ { id, after }) => {
    if (id !== "bench") throw new ConnectorError("not-found");
    const from = after ? Number(after) : 0;
    return { items: PEOPLE.slice(from, from + 2), next: from + 2 < PEOPLE.length ? String(from + 2) : null };
  }
};

afterEach(() => wireCrmViews(null));

test("views: the connector's views; [] for a connector that offers none; signed out 401", async () => {
  wireCrmViews(async () => fixture);
  assert.deepEqual((await call("/api/v3/crm/views")).body, {
    views: [
      { id: "all-people", label: "All people" },
      { id: "my-people", label: "My people" }
    ]
  });
  wireCrmViews(async () => ({ label: "Invented CRM" }));
  assert.deepEqual((await call("/api/v3/crm/views")).body, { views: [] });
  /* a view with no label: the answer of the connector breaks the contract, read as JSON so it is not typed as a View */
  wireCrmViews(async () => ({ label: "Invented CRM", views: async () => JSON.parse('[{"id":"x"}]') }));
  assert.deepEqual((await call("/api/v3/crm/views")).body, { views: [], error: "unavailable" });
  assert.equal((await call("/api/v3/crm/views", { headers: {} })).status, 401);
});

test("view: a page of the people of one view, no mail in a line, the next page by its cursor", async () => {
  wireCrmViews(async () => paged);
  const first = await call("/api/v3/crm/view", { query: "id=bench" });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.deepEqual(first.body.view, { id: "bench", label: "On the bench" });
  assert.deepEqual(
    first.body.people.map(p => p.name),
    ["Neliah Brustor", "Tobiah Quellmar"]
  );
  assert.equal("email" in first.body.people[0], false);
  assert.equal(first.body.next, "2");
  const second = await call("/api/v3/crm/view", { query: "id=bench&after=2" });
  assert.deepEqual(
    second.body.people.map(p => p.name),
    ["Ysolde Vantreck"]
  );
  assert.equal(second.body.next, null);
  wireCrmViews(async () => fixture);
  assert.deepEqual(
    (await call("/api/v3/crm/view", { query: "id=my-people" })).body.people.map(p => p.id),
    ["person-1"]
  );
});

test("view: an unknown view 404, no id 400, no views at all 404, a CRM that fails 503", async () => {
  wireCrmViews(async () => paged);
  assert.equal((await call("/api/v3/crm/view", { query: "id=no-such-view" })).status, 404);
  assert.deepEqual((await call("/api/v3/crm/view")).body.error, { code: "invalid", field: "id" });
  assert.equal((await call("/api/v3/crm/view", { query: "id=bench&after=" })).status, 400);
  wireCrmViews(async () => ({ label: "Invented CRM" }));
  assert.equal((await call("/api/v3/crm/view", { query: "id=bench" })).status, 404);
  wireCrmViews(async () => ({
    ...paged,
    viewPeople: async () => {
      throw new ConnectorError("unavailable");
    }
  }));
  assert.equal((await call("/api/v3/crm/view", { query: "id=bench" })).status, 503);
});
