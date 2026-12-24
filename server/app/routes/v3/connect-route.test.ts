/* The Connect windows' route through the door of a started server (gate.ts, then the router):
   POST /api/v3/connections/:kind/:name/:path calls connect[path](body) of the connector the settings chose for that kind,
   and only that one: another connector's name answers 404. Only a signed-in person who may change connections (an admin,
   APP_ADMIN_USERS), only under the origin rule; a GET changes nothing.
   The connectors are the contracts' fixtures (server/connectors/fixtures/settings.yaml); the sign-in is a stand-in that
   knows two invented sessions; the database is a fake in memory. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../port-of.ts";

process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const { createRequestHandler } = await import(pathToFileURL(path.join(here, "../../identity/gate.ts")).href);
const { useSignIn, SESSION_COOKIE } = await import(pathToFileURL(path.join(here, "../../identity/signin.ts")).href);
const { currentConnectors } = await import(pathToFileURL(path.join(here, "../../../connectors/registry.ts")).href);
const { loadSettings } = await import(pathToFileURL(path.join(here, "../../../settings/load.ts")).href);

const ADMIN = "u-inv-admin",
  MEMBER = "u-inv-member";
const SESSIONS = {
  "inv-session-admin": { id: ADMIN, email: "admin@example.com" },
  "inv-session-member": { id: MEMBER, email: "member@example.com" }
};
const signIn = { personOf: async ({ session }) => SESSIONS[session] ?? null };
const calls: unknown[] = [];
const db = fakeDb();
let server, base, saved;

before(async () => {
  saved = { admins: process.env.APP_ADMIN_USERS };
  process.env.APP_ADMIN_USERS = ADMIN;
  const connect = (await currentConnectors(loadSettings()))["people-search"].connector.connect;
  const real = connect.test;
  connect.test = async body => {
    calls.push(body);
    return real(body);
  };
  useSignIn(signIn, "stand-in");
  const app = await createAppRouter({ db, twin: false, roots: [here] });
  let handleApi: ((req: IncomingMessage, res: ServerResponse, url: URL) => unknown) | undefined;
  server = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${portOf(server)}`;
  handleApi = createRequestHandler({
    app,
    signIn,
    roots: [here],
    productName: "Invented Product",
    env: { PORT: String(portOf(server)) }
  });
});
after(async () => {
  await new Promise(ok => server.close(ok));
  useSignIn(null);
  if (saved.admins === undefined) delete process.env.APP_ADMIN_USERS;
  else process.env.APP_ADMIN_USERS = saved.admins;
});

async function send(
  method: string,
  p: string,
  {
    session = "inv-session-admin",
    origin = base,
    body
  }: { session?: string | null; origin?: string | null; body?: unknown } = {}
) {
  const headers: { [name: string]: string } = {};
  if (session) headers.cookie = `${SESSION_COOKIE}=${session}`;
  if (origin) headers.origin = origin;
  if (body !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: { state?: string };
  try {
    json = JSON.parse(text);
  } catch {
    json = {};
  }
  return { status: r.status, body: json, text };
}

test("the chosen connector's connect path is called with the body and its answer comes back", async () => {
  calls.length = 0;
  const r = await send("POST", "/api/v3/connections/people-search/fixture/test", { body: {} });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.state, "connected");
  assert.equal(calls.length, 1);
});

test("another connector's name, or a kind that is not one, answers 404 and calls nothing", async () => {
  calls.length = 0;
  const other = await send("POST", "/api/v3/connections/people-search/inv-other/test", { body: {} });
  assert.equal(other.status, 404, other.text);
  const kind = await send("POST", "/api/v3/connections/no-such-kind/fixture/test", { body: {} });
  assert.equal(kind.status, 404, kind.text);
  assert.equal(calls.length, 0);
});

test("no session answers 401; a member who types a key 403; another origin 403; nothing is called", async () => {
  calls.length = 0;
  assert.equal(
    (await send("POST", "/api/v3/connections/people-search/fixture/test", { session: null, body: {} })).status,
    401
  );
  assert.equal(
    (
      await send("POST", "/api/v3/connections/people-search/fixture/test", {
        session: "inv-session-member",
        body: { key: "invented-member-key-0001" }
      })
    ).status,
    403
  );
  assert.equal(
    (
      await send("POST", "/api/v3/connections/people-search/fixture/test", {
        origin: "http://inv-other.example.com",
        body: {}
      })
    ).status,
    403
  );
  assert.equal(calls.length, 0);
});

test("a member tests a connector with the key the server uses now: the test runs, unless one just did", async () => {
  calls.length = 0;
  const r = await send("POST", "/api/v3/connections/people-search/fixture/test", {
    session: "inv-session-member",
    body: {}
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.state, "connected");
  assert.equal(calls.length, 0, "the administrator tested it a moment ago: that answer comes back");
  db.rows.clear();
  const first = await send("POST", "/api/v3/connections/people-search/fixture/test", {
    session: "inv-session-member",
    body: {}
  });
  assert.equal(first.body.state, "connected");
  assert.equal(calls.length, 1);
});

test("a GET of the address answers 404 or 405 and calls nothing", async () => {
  calls.length = 0;
  const r = await send("GET", "/api/v3/connections/people-search/fixture/test");
  assert.ok([404, 405].includes(r.status), String(r.status));
  assert.equal(calls.length, 0);
});
