/* Tests of the server's test opening (server/app/test-hooks/hooks.ts, server/app/routes/test-hooks/hooks.ts and the
   journal wrap of server/connectors/registry.ts). The opening is decided when the modules load, so each case runs in
   a child process of its own (this same file, with HOOKS_PROBE=1 and the environment of the case): the child builds
   the real router on the real route folder, loads the invented fixture connector through the real loader, asks its
   own address over HTTP and prints one JSON line. No database is needed (the router runs with none configured).
   Cases: off by default; on with MOONSHINE_TEST_HOOKS=1; a request from an address that is not this machine; production. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SELF = fileURLToPath(import.meta.url);

async function probe() {
  const out: {
    loaded: Record<string, true | string>;
    forwarded?: Record<string, number | string>;
    [key: string]: unknown;
  } = {
    loaded: {}
  };
  const load = async (name, rel) => {
    try {
      const m = await import(pathToFileURL(path.join(HERE, rel)).href);
      out.loaded[name] = true;
      return m;
    } catch (e) {
      out.loaded[name] = `missing: ${String(e.message).split("\n")[0]}`;
      return null;
    }
  };
  const hooks = await load("hooks", "hooks.ts");
  const routesMod = await load("routes", "../routes/test-hooks/hooks.ts");
  const { createAppRouter } = await import(pathToFileURL(path.join(HERE, "../router.ts")).href);
  const { createDatabase } = await import(pathToFileURL(path.join(HERE, "../db/index.ts")).href);
  const { loadConnector } = await import(pathToFileURL(path.join(HERE, "../../connectors/registry.ts")).href);
  out.hooksOn = hooks ? hooks.hooksOn() : null;
  out.routeCount = routesMod ? routesMod.routes.length : null;
  if (hooks) hooks.registerJob("invented-job", async () => ({ ok: true, note: `ran at ${hooks.now().toISOString()}` }));

  const raw = await import(pathToFileURL(path.join(HERE, "../../connectors/fixtures/messaging/index.mjs")).href);
  const loaded = await loadConnector("messaging", "fixture");
  const rawConnector = typeof raw.default === "function" ? null : raw.default;
  out.unwrapped = rawConnector ? loaded.connector === rawConnector : "fixture is a create function";
  await loaded.connector.channels({});
  await loaded.connector
    .send({
      to: "invented.person@example.com",
      text: "invented message of the hooks test",
      channel: "email",
      dryRun: true
    })
    .catch(e => ({ error: e.message }));
  out.recordedDirect = hooks ? hooks.journalCalls({}).length : null;

  const router = await createAppRouter({
    db: createDatabase({ connectionString: undefined }),
    twin: false,
    roots: [path.join(HERE, "../routes/test-hooks")]
  });
  out.routerFailed = router.report().failed;
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "0.0.0.0", () => r(undefined)));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const ask = async (host, method, p, body?) => {
    try {
      const r = await fetch(`http://${host}:${port}${p}`, {
        method,
        headers: body ? { "content-type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined
      });
      return { status: r.status, body: await r.json() };
    } catch (e) {
      return { status: "no answer", error: e.message };
    }
  };
  out.unknown = await ask("127.0.0.1", "GET", "/api/test-hooks-no-such-path");
  out.offers = await ask("127.0.0.1", "GET", "/api/test-hooks");
  out.clock = await ask("127.0.0.1", "POST", "/api/test-hooks/clock", { now: "2027-01-04T09:00:00.000Z" });
  out.after = await ask("127.0.0.1", "GET", "/api/test-hooks");
  out.job = await ask("127.0.0.1", "POST", "/api/test-hooks/jobs/invented-job/run");
  out.noJob = await ask("127.0.0.1", "POST", "/api/test-hooks/jobs/invented-missing/run");
  const journalAll = await ask("127.0.0.1", "GET", "/api/test-hooks/journal?kind=messaging");
  out.journalAll = journalAll;
  out.journalOutside = await ask("127.0.0.1", "GET", "/api/test-hooks/journal?kind=messaging&outside=1");
  const lastSeq = journalAll.body?.seq ?? 0;
  out.journalSince = await ask("127.0.0.1", "GET", `/api/test-hooks/journal?kind=messaging&since=${lastSeq}`);
  out.journalCrm = await ask("127.0.0.1", "GET", "/api/test-hooks/journal?kind=crm");
  await ask("127.0.0.1", "POST", "/api/test-hooks/clock", { now: null });
  // round 4: what the journal keeps, a forwarding header, a connector made from a class
  if (hooks && out.hooksOn) {
    const signIn = hooks.journaled("sign-in", "invented", {
      label: "Invented sign-in",
      signIn: async () => ({ ok: true })
    });
    await signIn.signIn(
      { email: "invented.signin-r4@example.com", password: "invented-password-r4" },
      "second argument"
    );
    const crm = hooks.journaled("crm", "invented", { label: "Invented CRM", listPeople: async () => ({ items: [] }) });
    await crm.listPeople({
      query: "invented query",
      apiKey: "invented-key-r4",
      nested: {
        auth: { token: "invented-token-r4", Authorization: "Bearer invented-r4" },
        list: [{ password: "invented-pw-r4", name: "kept" }]
      },
      cookieJar: "invented-cookie-r4",
      clientSecret: "invented-secret-r4"
    });
    const j = await ask("127.0.0.1", "GET", "/api/test-hooks/journal");
    out.signInEntry = j.body?.calls?.find(c => c.kind === "sign-in") ?? null;
    out.crmEntry = j.body?.calls?.find(c => c.kind === "crm" && c.name === "invented") ?? null;
    out.journalText = JSON.stringify(j.body ?? {});
    class InventedConnector {
      label: string;
      constructor() {
        this.label = "Invented class connector";
      }
      async listPeople() {
        return { items: ["invented"] };
      }
      get size() {
        return 5;
      }
    }
    const made = new InventedConnector();
    const wrapped = hooks.journaled("crm", "class-made", made);
    out.classMade = {
      fnType: typeof wrapped.listPeople,
      answer: typeof wrapped.listPeople === "function" ? await wrapped.listPeople({ q: 1 }) : null,
      size: wrapped.size,
      label: wrapped.label,
      instance: wrapped instanceof InventedConnector
    };
    const after = await ask("127.0.0.1", "GET", "/api/test-hooks/journal?kind=crm");
    out.classMadeRecorded = (after.body?.calls ?? []).some(c => c.name === "class-made" && c.fn === "listPeople");
    out.forwarded = {};
    for (const h of ["x-forwarded-for", "forwarded", "x-real-ip"]) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/api/test-hooks`, {
          headers: { [h]: h === "forwarded" ? "for=203.0.113.5" : "203.0.113.5" }
        });
        out.forwarded[h] = r.status;
      } catch (e) {
        out.forwarded[h] = `no answer: ${e.message}`;
      }
    }
  }
  // a request from an address of this machine that is not the loopback (when the machine has one)
  const outside =
    Object.values(os.networkInterfaces())
      .flat()
      .find(i => i && i.family === "IPv4" && !i.internal)?.address ?? null;
  out.lanAddress = outside ? "found" : "none";
  if (outside) out.fromLan = await ask(outside, "GET", "/api/test-hooks");
  // a request whose socket comes from another machine (the handler, given the socket's address; a header never counts)
  if (routesMod && routesMod.routes.length) {
    const h = routesMod.routes.find(r => r.path === "/api/test-hooks");
    try {
      const v = await h.handler({
        req: { socket: { remoteAddress: "192.0.2.10" }, headers: { "x-forwarded-for": "127.0.0.1" } },
        query: new URLSearchParams(),
        params: {},
        fail: (code, message) => {
          throw Object.assign(new Error(message), { code });
        }
      });
      out.fromOther = { answered: v };
    } catch (e) {
      out.fromOther = { refused: e.code, message: e.message };
    }
  }
  await new Promise(r => {
    server.closeAllConnections();
    server.close(r);
  });
  console.log(`PROBE ${JSON.stringify(out)}`);
}

function run(env) {
  const clean = { ...process.env };
  delete clean.MOONSHINE_TEST_HOOKS;
  delete clean.NODE_ENV;
  const r = spawnSync(process.execPath, [SELF], {
    env: { ...clean, ...env, HOOKS_PROBE: "1" },
    encoding: "utf8",
    timeout: 60_000
  });
  const line = String(r.stdout)
    .split("\n")
    .find(l => l.startsWith("PROBE "));
  assert.ok(
    line,
    `the probe printed its result (exit ${r.status}): ${String(r.stdout).slice(-400)} ${String(r.stderr).slice(-400)}`
  );
  return { ...JSON.parse(line.slice(6)), stdout: String(r.stdout) };
}

if (process.env.HOOKS_PROBE === "1") {
  await probe();
} else {
  test("off by default: no route (404 like any unknown address), the connector unwrapped, nothing recorded", () => {
    const p = run({});
    assert.equal(p.loaded.hooks, true, "the hooks module loads");
    assert.equal(p.hooksOn, false);
    assert.equal(p.routeCount, 0, "no route declared");
    assert.equal(p.offers.status, 404);
    assert.equal(p.offers.body.error.code, p.unknown.body.error.code);
    assert.equal(
      p.offers.body.error.message,
      "no route for GET /api/test-hooks",
      "the same body as any unknown address"
    );
    assert.equal(p.clock.status, 404);
    assert.equal(p.unwrapped, true, "the loader returns the connector unwrapped");
    assert.equal(p.recordedDirect, 0, "nothing recorded");
    assert.doesNotMatch(p.stdout, /test openings are on/i);
  });

  test("on with MOONSHINE_TEST_HOOKS=1: the clock, a registered job run at once, the journal by kind and since", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.equal(p.hooksOn, true);
    assert.match(p.stdout, /TEST OPENINGS ARE ON/, "one loud line at start");
    assert.deepEqual(p.routerFailed, []);
    assert.equal(p.offers.status, 200);
    assert.equal(p.offers.body.clock, true);
    assert.equal(p.offers.body.journal, true);
    assert.deepEqual(p.offers.body.jobs, ["invented-job"]);
    assert.equal(p.clock.body.now, "2027-01-04T09:00:00.000Z");
    const moved = Date.parse(p.after.body.now) - Date.parse("2027-01-04T09:00:00.000Z");
    assert.ok(moved >= 0 && moved < 60_000, `the server's now runs on from the time set (${moved} ms)`);
    assert.equal(p.job.status, 200);
    assert.equal(p.job.body.ok, true);
    assert.match(p.job.body.note, /^ran at 2027-01-04T09:/, "the job reads the moved now");
    assert.equal(p.noJob.status, 404);
    assert.match(p.noJob.body.error.message, /no job named invented-missing; jobs the server has: invented-job/);
    assert.equal(p.unwrapped, false, "the loader wraps the connector");
    assert.deepEqual(
      p.journalAll.body.calls.map(c => [c.kind, c.name, c.fn, c.outside]),
      [
        ["messaging", "fixture", "channels", false],
        ["messaging", "fixture", "send", true]
      ]
    );
    assert.equal(
      p.journalAll.body.calls[1].args[0].to,
      "invented.person@example.com",
      "the journal keeps the arguments"
    );
    assert.deepEqual(
      p.journalOutside.body.calls.map(c => c.fn),
      ["send"],
      "outside=1: only the calls that reach an outside service"
    );
    assert.deepEqual(p.journalSince.body.calls, [], "since the last seq: nothing");
    assert.deepEqual(p.journalCrm.body.calls, [], "by kind: no CRM call");
  });

  test("on, but a request that does not come from this machine is refused", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.ok(p.fromOther, "the route of the opening exists and was asked with another machine's socket address");
    assert.equal(
      p.fromOther.refused,
      "forbidden",
      "a socket address of another machine is refused, a header saying 127.0.0.1 does not count"
    );
    if (p.lanAddress === "found")
      assert.equal(p.fromLan.status, 403, "a request to this machine's network address (not the loopback) is refused");
  });

  test("round 4: a sign-in call keeps its function name and the count of its arguments, never their values", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.ok(p.signInEntry, "the sign-in call is journaled");
    assert.equal(p.signInEntry.fn, "signIn");
    assert.equal(p.signInEntry.argCount, 2, "the count of the arguments");
    assert.equal("args" in p.signInEntry, false, "no argument values for the sign-in kind");
    assert.doesNotMatch(
      p.journalText,
      /invented-password-r4|invented\.signin-r4@example\.com/,
      "neither the e-mail nor the password reaches the journal address"
    );
  });

  test("round 4: for the other kinds, a field whose name holds password, secret, token, key, authorization or cookie is hidden at any depth", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.ok(p.crmEntry, "the CRM call is journaled");
    const a = p.crmEntry.args[0];
    assert.equal(a.query, "invented query", "a plain field is kept");
    assert.equal(a.apiKey, "(hidden)");
    assert.equal(a.clientSecret, "(hidden)");
    assert.equal(a.cookieJar, "(hidden)");
    assert.equal(a.nested.auth.token, "(hidden)");
    assert.equal(a.nested.auth.Authorization, "(hidden)");
    assert.equal(a.nested.list[0].password, "(hidden)");
    assert.equal(a.nested.list[0].name, "kept");
    assert.doesNotMatch(p.journalText, /invented-(key|token|pw|cookie|secret)-r4|Bearer invented-r4/);
  });

  test("round 4: a request carrying a forwarding header is refused, whatever its socket", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.deepEqual(p.forwarded, { "x-forwarded-for": 403, forwarded: 403, "x-real-ip": 403 });
  });

  test("round 4: a connector made from a class keeps every function and property when wrapped, and its calls are journaled", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1" });
    assert.deepEqual(p.classMade, {
      fnType: "function",
      answer: { items: ["invented"] },
      size: 5,
      label: "Invented class connector",
      instance: true
    });
    assert.equal(p.classMadeRecorded, true);
  });

  test("production keeps it off even with the switch", () => {
    const p = run({ MOONSHINE_TEST_HOOKS: "1", NODE_ENV: "production" });
    assert.equal(p.hooksOn, false);
    assert.equal(p.routeCount, 0);
    assert.equal(p.offers.status, 404);
    assert.equal(p.unwrapped, true);
    assert.equal(p.recordedDirect, 0);
    assert.doesNotMatch(p.stdout, /test openings are on/i);
  });
}
