/* The core route of the kind, server/app/routes/v3/autocomplete.ts, through the app's own router on 127.0.0.1 (port 0):
   it asks the connector the settings name (a settings file written for each case from moonshine.settings.yaml) and never
   names a service itself. Cases: off (no field: the page's own reader lights the chips), ai-autocomplete on the recorded,
   invented replies, ai-autocomplete with no key, a failing service (a stand-in on 127.0.0.1), the caller and the input
   rules, and the suggest route. No call leaves this machine.
   Run: node --test connectors/typing-suggestions/route.test.ts */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAppRouter } from "../../server/app/router.ts";
import { fakeDatabase } from "../../server/app/db/fake-database.ts";
import { forgetSettings, ROOT } from "../../server/settings/load.ts";
import { forgetConnectors } from "../../server/connectors/registry.ts";
import { portOf } from "../../server/port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROUTE = path.join(ROOT, "server/app/routes/v3/autocomplete.ts");
const RECORDED = path.join(here, "ai-autocomplete/recorded/replies.json");
const SENT = JSON.parse(readFileSync(RECORDED, "utf8")).suggest[0].raw_query;
const dir = mkdtempSync(path.join(tmpdir(), "ts-route-"));
const NO_FILE = path.join(dir, "missing.key");
const FAKE_KEY = "sk_v1_" + "R".repeat(43); /* invented, the shape of a secret key */
const keyFile = path.join(dir, "fake.key");
writeFileSync(keyFile, FAKE_KEY + "\n");

/* every fetch that is not to 127.0.0.1 throws */
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => {
  if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(String(u))) throw new Error("a test called outside this machine: " + u);
  return realFetch(u, o);
};

const ENV_NAMES = [
  "MOONSHINE_SETTINGS",
  "APP_TWIN",
  "APP_AUTOCOMPLETE_BASE",
  "APP_AUTOCOMPLETE_KEY_FILE",
  "APP_AUTOCOMPLETE_KEY",
  "APP_AUTOCOMPLETE_PUBLIC_KEY_FILE",
  "APP_AUTOCOMPLETE_PUBLIC_KEY",
  "APP_AUTOCOMPLETE_PRODUCT_ID",
  "APP_AUTOCOMPLETE_RECORDED"
];
const kept = Object.fromEntries(ENV_NAMES.map(n => [n, process.env[n]]));
let app,
  base,
  standIn,
  standBase,
  logs: string[] = [];
const err = console.error;

before(async () => {
  const roots = path.join(dir, "routes");
  mkdirSync(roots);
  symlinkSync(ROUTE, path.join(roots, "autocomplete.ts"));
  const router = await createAppRouter({ db: fakeDatabase(), twin: false, roots: [roots] });
  app = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "", "http://127.0.0.1")));
  await new Promise(ok => app.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(app)}`;
  standIn = http.createServer((req, res) => {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { code: "DOWN", message: "down for " + req.headers.authorization } }));
  });
  await new Promise(ok => standIn.listen(0, "127.0.0.1", () => ok(undefined)));
  standBase = `http://127.0.0.1:${portOf(standIn)}`;
  console.error = (...a) => logs.push(a.join(" "));
});
after(async () => {
  console.error = err;
  globalThis.fetch = realFetch;
  for (const n of ENV_NAMES) {
    if (kept[n] === undefined) delete process.env[n];
    else process.env[n] = kept[n];
  }
  forgetSettings();
  forgetConnectors();
  for (const s of [app, standIn]) {
    s.closeAllConnections?.();
    await new Promise(ok => s.close(ok));
  }
});
beforeEach(() => {
  logs = [];
});

/** The settings name this connector for typing-suggestions; env: the service's settings of this case. */
function use(name, env = {}) {
  const src = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8");
  const out = src.replace(/^(\s*typing-suggestions:\s*)\S+.*$/m, `$1${name}`);
  assert.match(out, new RegExp(`^\\s*typing-suggestions: ${name}$`, "m"), "the settings line was replaced");
  const file = path.join(dir, `settings-${name}.yaml`);
  writeFileSync(file, out);
  for (const n of ENV_NAMES) delete process.env[n];
  Object.assign(
    process.env,
    { MOONSHINE_SETTINGS: file, APP_AUTOCOMPLETE_KEY_FILE: NO_FILE, APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE },
    env
  );
  forgetSettings();
  forgetConnectors();
}
async function post(p, body, { signed = true } = {}) {
  const r = await realFetch(base + p, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signed ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-1" } : {})
    },
    body: JSON.stringify(body)
  });
  const text = await r.text();
  return { status: r.status, text, body: text ? JSON.parse(text) : null };
}

test("off: 200, no field and no 'not available' line: the Search start box lights its fields by the page's own reader", async () => {
  use("off");
  const r = await post("/api/v3/autocomplete", { text: SENT });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body.fields, []);
  assert.deepEqual(r.body.identified, []);
  assert.equal(r.body.live, false);
  assert.notEqual(
    r.body.available,
    false,
    "available false would show the quiet line 'The reading service did not answer' (public/app/ui/screen.js:893)"
  );
});

test("ai-autocomplete on the recorded replies: the fields read in the sentence, the list to send back and a session", async () => {
  use("ai-autocomplete", { APP_AUTOCOMPLETE_RECORDED: RECORDED });
  const r = await post("/api/v3/autocomplete", { text: SENT, identified: [], language: "nl-BE" });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.live, true);
  assert.equal(r.body.available, true);
  assert.equal(
    r.body.fields.map(x => `${x.field}=${x.text}`).join("|"),
    "Location=Antwerp|Job title=Claims managers|Years of experience=8 years|Languages=Dutch|null=FIDIC"
  );
  assert.ok(r.body.fields.every(x => typeof x.type === "string" && typeof x.unsure === "boolean"));
  assert.ok(r.body.identified.length > 0);
  assert.equal(typeof r.body.session, "string");
});

test("ai-autocomplete with no key: 200, available false with its reason, no field", async () => {
  use("ai-autocomplete");
  const r = await post("/api/v3/autocomplete", { text: SENT });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.available, false);
  assert.equal(r.body.live, false);
  assert.deepEqual(r.body.fields, []);
  assert.match(r.body.reason, /no key/);
});

test("a failing service: 503 unavailable, in words, never the key", async () => {
  use("ai-autocomplete", {
    APP_AUTOCOMPLETE_BASE: standBase,
    APP_AUTOCOMPLETE_KEY_FILE: keyFile,
    APP_AUTOCOMPLETE_PRODUCT_ID: "00000000-0000-4000-8000-000000000001"
  });
  const r = await post("/api/v3/autocomplete", { text: SENT });
  assert.equal(r.status, 503, r.text);
  assert.equal(r.body.error.code, "unavailable");
  assert.ok(!r.text.includes(FAKE_KEY));
  assert.ok(logs.every(l => !l.includes(FAKE_KEY)));
});

test("who may call and what: not signed in 401; an empty text or one over 500 characters 400", async () => {
  use("off");
  assert.equal((await post("/api/v3/autocomplete", { text: SENT }, { signed: false })).status, 401);
  const e = await post("/api/v3/autocomplete", { text: "   " });
  assert.equal(e.status, 400);
  assert.equal(e.body.error.field, "text");
  assert.equal((await post("/api/v3/autocomplete", { text: "x".repeat(501) })).status, 400);
});

test("the suggest route asks the connector's suggest(): off none, ai-autocomplete on the recorded replies its words; a bad input 400", async () => {
  use("off");
  let r = await post("/api/v3/autocomplete/suggest", { field: "titles", text: "plan" });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { suggestions: [] });
  use("ai-autocomplete", { APP_AUTOCOMPLETE_RECORDED: RECORDED });
  r = await post("/api/v3/autocomplete/suggest", { field: "titles", text: "plan" });
  assert.deepEqual(r.body, { suggestions: ["Planner", "Planning engineer", "Project planner"] });
  r = await post("/api/v3/autocomplete/suggest", { text: "plan" });
  assert.equal(r.status, 400);
  assert.equal(
    (await post("/api/v3/autocomplete/suggest", { field: "titles", text: "plan" }, { signed: false })).status,
    401
  );
});

test("the core route names no service: no vendor word in server/app/routes/v3/autocomplete.ts", () => {
  const src = readFileSync(ROUTE, "utf8");
  assert.doesNotMatch(src, /ai-autocomplete|intent-1|magicx|pk_v1|sk_v1|APP_AUTOCOMPLETE/i);
});
