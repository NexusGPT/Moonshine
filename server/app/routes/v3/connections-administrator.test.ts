// Who may type a connector's key: the administrator of the installation (the sign-in connector's own session says so),
// never a recruiter, never a caller with no session, and never because a request says so itself.
// Every account, key and address here is invented; a provider is a stand-in on 127.0.0.1.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const FX = await import(pathToFileURL(path.join(here, "../../adapters/providers/fixtures/fakes.ts")).href);
const { INVENTED, NO_FILE, SECRET_A, fakeDb, startProviders, guardFetch } = FX;
const guard = guardFetch();
process.env.APP_RENIDLY_KEY_FILE = NO_FILE("renidly.key");
process.env.APP_PDL_KEY_FILE = NO_FILE("pdl.key");
process.env.APP_UNIPILE_KEY_FILE = NO_FILE("unipile.key");
process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
process.env.APP_KEYS_SECRET = SECRET_A;
const keep = process.env.APP_ADMIN_USERS;
delete process.env.APP_ADMIN_USERS; // a fresh installation names nobody in the setting

const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
const { useSignIn } = await import(pathToFileURL(path.join(here, "../../identity/signin.ts")).href);

/* A stand-in sign-in connector: the session cookie names one of two invented accounts. */
const ACCOUNTS = {
  "inv-session-administrator": {
    id: "acc-inv-1",
    email: null,
    name: "Invented Administrator",
    role: "lead",
    administrator: true
  },
  "inv-session-recruiter": {
    id: "acc-inv-2",
    email: null,
    name: "Invented Recruiter",
    role: "recruiter",
    administrator: false
  }
};
const signIn = {
  sessionOf: async headers =>
    ACCOUNTS[/(?:^|;\s*)inv_session=([a-z-]+)/.exec(String(headers.cookie ?? ""))?.[1] ?? ""] ?? null
};

let P, base, server;
before(async () => {
  P = await startProviders();
  process.env.APP_RENIDLY_BASE = P.renidlyBase;
  process.env.APP_PDL_BASE = P.pdlBase;
  useSignIn(signIn, "stand-in");
  const router = await createAppRouter({ db: fakeDb(), twin: false, roots: [here] });
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  useSignIn(null);
  if (keep === undefined) delete process.env.APP_ADMIN_USERS;
  else process.env.APP_ADMIN_USERS = keep;
  await new Promise(ok => server.close(ok));
  await P.stop();
  guard.restore();
});

async function ask(
  method: string,
  p: string,
  {
    session,
    body,
    headers = {}
  }: { session?: string | null; body?: unknown; headers?: { [name: string]: string } } = {}
) {
  const r = await fetch(base + p, {
    method,
    headers: {
      ...(session ? { cookie: `inv_session=${session}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  return { status: r.status, text, body: text ? JSON.parse(text) : null };
}

test("the administrator's session may type a key: the list says so and the key is kept, shown by its last 4 characters only", async () => {
  const list = await ask("GET", "/api/v3/connections", { session: "inv-session-administrator" });
  assert.equal(list.status, 200);
  assert.equal(list.body.me.admin, true, "the first account is the administrator, with nobody named in the setting");
  assert.deepEqual(list.body.leaves, { crms: [], sample: false }, "and is told whose people a new CRM would replace");
  const put = await ask("PUT", "/api/v3/connections/pdl/key", {
    session: "inv-session-administrator",
    body: { key: INVENTED.pdl }
  });
  assert.equal(put.status, 200, put.text);
  assert.ok(!put.text.includes(INVENTED.pdl), "the key never comes back");
  const after = await ask("GET", "/api/v3/connections", { session: "inv-session-administrator" });
  assert.ok(!after.text.includes(INVENTED.pdl), "nor in the list");
  assert.ok(after.text.includes(INVENTED.pdl.slice(-4)), "its last 4 characters show");
});

test("a recruiter's session is refused, whatever the request says about itself", async () => {
  const list = await ask("GET", "/api/v3/connections", { session: "inv-session-recruiter" });
  assert.equal(list.status, 200, "everyone signed in reads the list");
  assert.equal(list.body.me.admin, false);
  assert.equal(list.body.leaves, undefined);
  const forged = { "x-administrator": "true", "x-vibe-auth-via": "session", "x-vibe-user-id": "acc-inv-1" };
  const attempts: [string, string, unknown?][] = [
    ["PUT", "/api/v3/connections/pdl/key", { key: INVENTED.pdl, administrator: true }],
    ["DELETE", "/api/v3/connections/pdl/key"],
    ["PUT", "/api/v3/connections/default", { provider: "renidly" }],
    ["POST", "/api/v3/connections/renidly/test"]
  ];
  for (const [method, p, body] of attempts) {
    const r = await ask(method, p, { session: "inv-session-recruiter", body, headers: forged });
    assert.ok(r.status === 403 || r.status === 400, `${method} ${p}: ${r.status}`);
    if (r.status === 400) assert.doesNotMatch(r.text, /"ok":\s*true/);
  }
  const strict = await ask("PUT", "/api/v3/connections/pdl/key", {
    session: "inv-session-recruiter",
    body: { key: INVENTED.pdl },
    headers: forged
  });
  assert.equal(strict.status, 403, "a well-formed write of a recruiter is refused");
  const paid = await ask("POST", "/api/v3/connections/people-search/fixture/paid", {
    session: "inv-session-recruiter",
    body: { on: true },
    headers: forged
  });
  assert.equal(paid.status, 403, "only an administrator turns on what costs money");
  for (const fn of ["groups", "group"]) {
    const group = await ask("POST", `/api/v3/connections/crm/fixture/${fn}`, {
      session: "inv-session-recruiter",
      body: { id: null },
      headers: forged
    });
    assert.equal(group.status, 403, "only an administrator reads the CRM's groups, or chooses which people are copied");
  }
});

test("a caller with no session is refused before anything is read", async () => {
  const calls = P.calls.length;
  assert.equal((await ask("GET", "/api/v3/connections")).status, 401);
  assert.equal((await ask("PUT", "/api/v3/connections/pdl/key", { body: { key: INVENTED.pdl } })).status, 401);
  assert.equal(
    (
      await ask("PUT", "/api/v3/connections/pdl/key", {
        body: { key: INVENTED.pdl },
        headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "acc-inv-1" }
      })
    ).status,
    401,
    "the edge's header names give no identity when a sign-in connector is in use"
  );
  assert.equal(P.calls.length, calls, "no provider called");
});
