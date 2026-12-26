/* The real server (server/server.ts) booted as a child process, twice:
   1. with DATABASE_URL unset (the hosted state today): it boots, /api/healthz says
      "not configured", /api/health answers 503 "not configured";
   2. with DATABASE_URL set to the test database: /api/health runs ONE statement
      (header x-app-sql: 1 and one `[sql]` log line for that request id) and returns the
      database time.
   Both runs: it listens on 127.0.0.1 and PORT only (a third run: MOONSHINE_LISTEN=all tries PORT, 3000 and 8080
   on every interface and says so first), the router reports the real route roots, an
   unknown /api/ path is a contract 404, and no file is written in the repo.

   Port: APP_BOOT_TEST_PORT or 8811. Stops only the child it started, by its pid.
   The database run needs DATABASE_URL (no URL = red, never a skip). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const PORT = Number(process.env.APP_BOOT_TEST_PORT ?? 8811);
const BASE = `http://127.0.0.1:${PORT}`;

function boot(extraEnv) {
  const env = { ...process.env, PORT: String(PORT), ...extraEnv };
  delete env.NODE_ENV;
  for (const [k, v] of Object.entries(extraEnv)) if (v === undefined) delete env[k];
  const child = spawn(process.execPath, ["server/server.ts"], { cwd: REPO, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", d => {
    log += d;
  });
  child.stderr.on("data", d => {
    log += d;
  });
  const ready: Promise<void> = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no listen line on :${PORT} within 20 s. Log:\n${log}`)), 20_000);
    const check = () => {
      if (log.includes(`on :${PORT}`)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on("data", check);
    child.on("exit", code => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code} before listening. Log:\n${log}`));
    });
  });
  const stop: () => Promise<void> = () =>
    new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", resolve);
      child.kill("SIGTERM");
    });
  return { ready, stop, log: () => log, pid: child.pid };
}

/** Files under the repo (not node_modules, .git, dist) changed after `since`. */
function filesChangedSince(since) {
  const out: string[] = [];
  const walk = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".git", "dist", ".worktrees"].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (statSync(p).mtimeMs > since) out.push(path.relative(REPO, p));
    }
  };
  walk(REPO);
  return out;
}

async function commonChecks(log) {
  const nope = await fetch(`${BASE}/api/no-such-route`);
  assert.equal(nope.status, 404);
  assert.deepEqual(await nope.json(), {
    error: { code: "not-found", message: "no route for GET /api/no-such-route", field: null }
  });
  // By default one port on 127.0.0.1 (MOONSHINE_LISTEN unset); the three ports of a host only with MOONSHINE_LISTEN=all (test below).
  const text = log();
  assert.match(text, new RegExp(`on :${PORT} \\(127\\.0\\.0\\.1\\)`), `the server must listen on 127.0.0.1:${PORT}`);
  for (const p of [3000, 8080]) {
    assert.doesNotMatch(
      text,
      new RegExp(`on :${p}\\b|port ${p}: EADDRINUSE`),
      `by default the server must not try port ${p}`
    );
  }
}

test("boots with DATABASE_URL unset and reports the database not configured", async () => {
  const since = Date.now();
  // No database is allowed only under the test switch (server.ts): set here, the start still reports "not configured".
  const s = boot({
    DATABASE_URL: undefined,
    APP_TWIN: undefined,
    MOONSHINE_LISTEN: undefined,
    MOONSHINE_TEST_HOOKS: "1"
  });
  try {
    await s.ready;
    const hz = await fetch(`${BASE}/api/healthz`);
    assert.equal(hz.status, 200);
    assert.equal((await hz.json()).database, "not configured");
    const h = await fetch(`${BASE}/api/health`);
    assert.equal(h.status, 503);
    const body = await h.json();
    assert.deepEqual(body.database, { state: "not configured" });
    assert.deepEqual(body.routes.roots, ["server/app/routes", "server/app/proofs"]);
    assert.deepEqual(body.routes.failed, []);
    assert.equal(body.routes.twin, false);
    await commonChecks(s.log);
  } finally {
    await s.stop();
  }
  assert.deepEqual(filesChangedSince(since), [], "the server wrote a file in the repo");
});

test("with DATABASE_URL set, GET /api/health runs one statement and answers the database time", async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this check needs the test database (no URL = red)");
  const since = Date.now();
  const s = boot({ DATABASE_URL: process.env.DATABASE_URL, MOONSHINE_LISTEN: undefined, MOONSHINE_SQL_LOG: "1" });
  try {
    await s.ready;
    assert.equal((await (await fetch(`${BASE}/api/healthz`)).json()).database, "configured");
    const h = await fetch(`${BASE}/api/health`);
    const body = await h.json();
    assert.equal(h.status, 200, JSON.stringify(body));
    assert.equal(h.headers.get("x-app-sql"), "1");
    assert.equal(body.ok, true);
    assert.equal(body.database.state, "up");
    assert.match(body.database.now, /Z$/);
    assert.equal(typeof body.database.queryMs, "number");
    const id = h.headers.get("x-app-request-id");
    await new Promise(r => setTimeout(r, 100)); // let the log line reach the pipe
    const lines = s
      .log()
      .split("\n")
      .filter(l => l.startsWith(`[sql] req=${id} `));
    assert.equal(lines.length, 1, `expected one [sql] line for req=${id}, got:\n${lines.join("\n")}`);
    assert.match(lines[0], /select now\(\) as now/);
    await commonChecks(s.log);
  } finally {
    await s.stop();
  }
  assert.deepEqual(filesChangedSince(since), [], "the server wrote a file in the repo");
});

test("with MOONSHINE_LISTEN=all the server says so first, then tries PORT, 3000 and 8080 on every interface", async () => {
  const s = boot({ DATABASE_URL: undefined, APP_TWIN: undefined, MOONSHINE_LISTEN: "all", MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    await new Promise(r => setTimeout(r, 500)); // the lines of the other two ports
    const text = s.log();
    assert.match(
      text.split("\n")[0],
      /LISTENING ON EVERY INTERFACE \(MOONSHINE_LISTEN=all\)/,
      "the first line says it"
    );
    for (const p of [PORT, 3000, 8080]) {
      assert.match(
        text,
        new RegExp(`on :${p} \\(every interface\\)|port ${p}: EADDRINUSE`),
        `the server must try port ${p} on every interface`
      );
    }
  } finally {
    await s.stop();
  }
});

test("a request being sent when the server is told to stop is still answered", async () => {
  const s = boot({
    DATABASE_URL: undefined,
    APP_TWIN: undefined,
    MOONSHINE_LISTEN: undefined,
    MOONSHINE_TEST_HOOKS: "1"
  });
  try {
    await s.ready;
    const sock = net.connect(PORT, "127.0.0.1");
    let got = "";
    sock.on("data", d => {
      got += d;
    });
    const over = new Promise(ok => sock.once("close", ok));
    sock.on("error", () => {});
    sock.write("GET /api/healthz HTTP/1.1\r\nHost: 127.0.0.1\r\n");
    await new Promise(ok => setTimeout(ok, 200));
    const stopped = s.stop();
    await new Promise(ok => setTimeout(ok, 700));
    sock.write("Connection: close\r\n\r\n");
    await over;
    await stopped;
    assert.match(got, /^HTTP\/1\.1 200 /);
  } finally {
    await s.stop();
  }
});
