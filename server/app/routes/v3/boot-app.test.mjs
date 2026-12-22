/* GET /api/v3/boot/app on the real start (node server/server.mjs, the shipped settings: local sign-in, the fixture CRM and
   messaging connectors), with the test opening on (MOONSHINE_TEST_HOOKS=1) so its journal shows every connector call.
   - With no session: the settings' words, brand and the connectors' own names and labels; no view, no channel; 5 requests
     make 0 connector calls.
   - With a session: the views and the channels are there; 5 requests make the describing calls once per connector (kept a
     short time in the server's memory, boot.mjs DESCRIBE_KEEP_MS).
   A free port of its own; a scratch database ms_scratch_copysrv_b<pid>_<hex> made from DATABASE_URL (the start applies its
   steps), dropped at the end. Invented e-mail at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { portOf } from "../../../port-of.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.mjs");
let name,
  child,
  base,
  port,
  out = "",
  cookie;

const freePort = () =>
  new Promise(ok => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = portOf(s);
      s.close(() => ok(p));
    });
  });
const get = async (p, headers = {}) => {
  const r = await fetch(base + p, { headers });
  return { status: r.status, body: await r.json() };
};
const describing = async since =>
  (await get(`/api/test-hooks/journal?since=${since}`)).body.calls.filter(c => c.fn === "views" || c.fn === "channels");
const seqNow = async () => (await get("/api/test-hooks")).body.seq;

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_copysrv_b${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `/${name}`;
  port = await freePort();
  base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), DATABASE_URL: u.toString(), MOONSHINE_TEST_HOOKS: "1" };
  for (const k of ["APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_SETTINGS", "NODE_ENV", "BETTER_AUTH_URL", "CRM_MODE"])
    delete env[k];
  child = spawn(process.execPath, [SERVER], { cwd: ROOT, env });
  child.stdout.on("data", d => {
    out += d;
  });
  child.stderr.on("data", d => {
    out += d;
  });
  const t0 = Date.now();
  while (!out.includes(` on :${port}`) && Date.now() - t0 < 60_000 && child.exitCode === null)
    await new Promise(r => setTimeout(r, 200));
  assert.ok(out.includes(` on :${port}`), out.slice(-2000));
  const up = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ email: "lena.boot@example.com", password: "Invented-pass-8820!", name: "Lena Boot" })
  });
  assert.equal(up.status, 200, await up.text());
  cookie = up.headers
    .getSetCookie()
    .map(s => s.split(";")[0])
    .find(p => /session_token=/.test(p));
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill("SIGTERM");
    await new Promise(r => {
      child.once("exit", r);
      setTimeout(r, 5000);
    });
  }
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

test("with no session, boot/app answers the settings' words and brand only, with no connector call", async () => {
  const since = await seqNow();
  let last;
  for (let i = 0; i < 5; i++) {
    last = await get("/api/v3/boot/app");
    assert.equal(last.status, 200);
  }
  assert.ok(last);
  assert.deepEqual(await describing(since), [], "connector calls with no session");
  /* F3: the words and the brand only; which CRM, messaging and AI services the installation uses comes only with a session. */
  assert.deepEqual(Object.keys(last.body).sort(), ["brand", "words"], JSON.stringify(last.body).slice(0, 300));
});

test("with a session, the views and the channels are there, and 5 requests make each describing call once", async () => {
  const since = await seqNow();
  let last;
  for (let i = 0; i < 5; i++) {
    last = await get("/api/v3/boot/app", { cookie });
    assert.equal(last.status, 200);
  }
  assert.ok(last);
  assert.ok(Array.isArray(last.body.crm?.views), JSON.stringify(last.body).slice(0, 300));
  assert.ok(last.body.connectors?.crm?.label, "with a session: the connectors' names and labels");
  assert.ok(Array.isArray(last.body.messaging?.channels));
  const calls = await describing(since);
  assert.deepEqual(
    calls.map(c => `${c.kind}.${c.fn}`).sort(),
    ["crm.views", "messaging.channels"],
    JSON.stringify(calls)
  );
  assert.deepEqual(last?.body.sending, { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" });
});
