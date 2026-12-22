/* The invitation by e-mail: with the e-mail connector smtp pointed at the stand-in mail server of this machine
   (connectors/email/smtp/stand-in.mjs), the team lead's add-member sends the invited address one e-mail with the code and
   the app's own address, and the Team screen's list (public/app/ui/screen-team.js, window.O01TLIST, drawn in jsdom
   against this server) says the code was sent; with the stand-in stopped, the invitation is made and the screen says
   the e-mail could not be sent. No log line holds the code or the address.
   Run in-process with the start's own request handler (gate.mjs) and the local sign-in connector, on a scratch database
   ms_scratch_e2_email_<pid>_<hex> made from DATABASE_URL and dropped at the end. Every connection to a host other than
   127.0.0.1 is refused by the test's guard. Invented names, e-mails at example.test. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import tls from "node:tls";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { createAppRouter } from "../../router.mjs";
import { createDatabase } from "../../db/index.mjs";
import { useSignIn } from "../../identity/signin.mjs";
import { createRequestHandler } from "../../identity/gate.mjs";
import { invitationCheck, hashCode, INVITE_PREFIX } from "../../identity/invitations.mjs";
import { currentConnectors, forgetConnectors } from "../../../connectors/registry.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import createLocal from "../../../../connectors/sign-in/local/index.mjs";
import { startStandIn } from "../../../../connectors/email/smtp/stand-in.mjs";
import { scriptOf } from "../../../../scripts/lib/module-as-script.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const MIGRATE = path.resolve(HERE, "../../migrations/run.mjs");
const PASSWORD = "Invented-pass-6631!";
const MAIL_PASSWORD = "invented-mail-password";
const FROM = "moonshine.mail@example.test";

let adminUrl, name, url, db, raw, server, base, local, lead, teamId, standIn;
const real = { net: net.connect, tls: tls.connect };
const logged = [];
const keepConsole = { log: console.log, error: console.error, info: console.info, warn: console.warn };

/** @param {string} method @param {string} p @param {{ cookie?: string | null, body?: string }} [options] */
async function call(method, p, { cookie, body } = {}) {
  const h = { origin: base };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const r = await real.fetch(base + p, { method, headers: h, body: body ?? undefined });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, text, setCookie: r.headers.getSetCookie() };
}
real.fetch = globalThis.fetch;
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  /* the guard: 127.0.0.1 only; the stand-in's certificate is trusted for that address alone */
  const host = a =>
    a && typeof a === "object" ? (a.socket ? "127.0.0.1" : a.host) : a === undefined ? undefined : String(a);
  const guardedNet = (
    /** @type {net.NetConnectOpts | number} */ first,
    /** @type {string | (() => void) | undefined} */ second,
    /** @type {(() => void) | undefined} */ third
  ) => {
    const h = typeof first === "object" ? host(first) : second;
    if (h !== "127.0.0.1" && h !== "localhost" && h !== undefined)
      throw new Error(`test guard: ${h} is not this machine`);
    if (typeof first === "object") return real.net(first, typeof second === "function" ? second : undefined);
    return real.net(
      first,
      typeof second === "string" ? second : undefined,
      third ?? (typeof second === "function" ? second : undefined)
    );
  };
  /* installed by defineProperty: node:net's connect is overloaded, and one guard answers all its forms */
  Object.defineProperty(net, "connect", { value: guardedNet, writable: true, configurable: true, enumerable: true });
  tls.connect = (...a) => {
    const o = a[0];
    if (host(o) !== "127.0.0.1") throw new Error(`test guard: ${host(o)} is not this machine`);
    return real.tls({ ...o, ca: standIn.ca }, ...a.slice(1));
  };
  standIn = await startStandIn({ security: "starttls", user: FROM, password: MAIL_PASSWORD });

  name = `ms_scratch_e2_email_${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, DATABASE_URL: url };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  db = createDatabase({ connectionString: url, applicationName: "invite-mail-test" });
  raw = new pg.Client({ connectionString: url });
  await raw.connect();

  /* the connectors of this process: the fixtures, and e-mail through smtp to the stand-in, its password the connector's key */
  const s = structuredClone(loadSettings("server/connectors/fixtures/settings.yaml"));
  s.connectors.email = "smtp";
  s.connector_settings = { email: { smtp: { host: "127.0.0.1", port: standIn.port, from: FROM } } };
  forgetConnectors();
  const cs = await currentConnectors(s, { env: { MOONSHINE_KEY_EMAIL_SMTP: MAIL_PASSWORD } });
  assert.equal(cs.email.name, "smtp");

  let handleApi = null;
  server = http.createServer((req, res) => handleApi(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  const address = server.address();
  const port = String(typeof address === "object" && address ? address.port : 0);
  base = `http://127.0.0.1:${port}`;
  process.env.BETTER_AUTH_URL = base;
  local = createLocal({ settings: null, env: { DATABASE_URL: url, PORT: port }, mayJoin: invitationCheck(db) });
  useSignIn(local, "local");
  const app = await createAppRouter({ db, twin: false });
  handleApi = createRequestHandler({ app, signIn: local, productName: "Invented Product", env: { PORT: port } });
  const up = await call("POST", "/api/auth/sign-up/email", {
    body: JSON.stringify({ email: "lena.lead@example.test", password: PASSWORD, name: "Lena Lead" })
  });
  assert.equal(up.status, 200, up.text);
  lead = sessionPair(up.setCookie);
  const team = await call("POST", "/api/welcome/first-team", {
    cookie: lead,
    body: JSON.stringify({ teamName: "Invented Team" })
  });
  assert.equal(team.status, 200, team.text);
  teamId = team.body.teamId;
  for (const k of Object.keys(keepConsole)) console[k] = (...a) => logged.push(a.map(String).join(" "));
});

after(async () => {
  Object.assign(console, keepConsole);
  net.connect = real.net;
  tls.connect = real.tls;
  delete process.env.BETTER_AUTH_URL;
  forgetConnectors();
  useSignIn(null);
  if (server)
    await new Promise(ok => {
      server.closeAllConnections?.();
      server.close(ok);
    });
  await local?.close?.();
  if (raw) await raw.end();
  if (db) await db.close();
  await standIn?.stop().catch(() => {});
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

/* The Team screen's list (team-list.js) in jsdom; its fetch goes to this server as the team lead. */
function teamScreen() {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", url: base });
  const w = dom.window;
  w.APPBRAND = { name: "Invented Product" };
  w.APPWORDS = { roleOf: r => (r === "lead" ? "Team lead" : "Recruiter") };
  w.fetch = async (p, init = {}) => {
    const r = await call(init.method || "GET", String(p), {
      cookie: lead,
      body: typeof init.body === "string" ? init.body : undefined
    });
    return Response.json(r.body, { status: r.status });
  };
  w.eval(scriptOf(path.join(ROOT, "public/app/ui/team-list.js")));
  const K = {
    esc: s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]),
    ic: () => ""
  };
  const words = () => {
    w.document.body.innerHTML = w.O01TLIST.html(K);
    return w.document.querySelector("[data-ta-code]")?.textContent.replace(/\s+/g, " ").trim() ?? "";
  };
  return { T: w.O01TLIST, words };
}

test("with e-mail on, the invitation sends one e-mail with the code and the app's address; the Team screen says so; with the send failing, the invitation stays and the screen says the e-mail could not be sent", async () => {
  const page = teamScreen();
  const to = "noor.halvik@example.test";
  assert.equal(await page.T.invite({ name: "Noor Halvik", email: to, role: "member" }), null);
  const code = page.T.state().code.code;
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(page.T.state().code.sent, "sent");

  assert.equal(standIn.received.length, 1, "one e-mail received");
  const m = standIn.received[0];
  assert.equal(m.to, to);
  assert.equal(m.from, FROM);
  const body = Buffer.from(m.data.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8");
  assert.ok(body.includes(code), "the e-mail holds the code");
  assert.ok(body.includes(`${base}/`), "the e-mail holds the app's own address");
  const kept = (await raw.query("select value from verification where identifier = $1", [INVITE_PREFIX + to])).rows[0]
    .value;
  assert.ok(kept.startsWith(`h=${hashCode(code)};`), "the code is kept only as its hash");
  const sentWords = page.words();
  assert.match(sentWords, /The code was sent by e-mail to Noor Halvik/);
  assert.ok(sentWords.includes(code), "the code is still shown once");
  keepConsole.log(`page check, e-mail sent: ${sentWords.replace(code, "<code>")}`);

  await standIn.stop();
  const to2 = "ilse.marrow@example.test";
  assert.equal(await page.T.invite({ name: "Ilse Marrow", email: to2, role: "member" }), null);
  const code2 = page.T.state().code.code;
  assert.equal(page.T.state().code.sent, "failed");
  const pending = (await raw.query("select identity_kind from member where identity = $1", [to2])).rows;
  assert.deepEqual(pending, [{ identity_kind: "local-pending" }], "the invitation exists");
  const failWords = page.words();
  assert.match(failWords, /The e-mail could not be sent: give this code to Ilse Marrow yourself/);
  assert.ok(failWords.includes(code2));
  keepConsole.log(`page check, send failed: ${failWords.replace(code2, "<code>")}`);

  for (const l of logged)
    for (const secret of [code, code2, to, to2, "Your one-time code"])
      assert.ok(!l.includes(secret), `a log line holds ${secret}: ${l}`);
  assert.ok(
    logged.some(l => /the invitation e-mail was not sent: unavailable/.test(l)),
    logged.join("\n")
  );
});
