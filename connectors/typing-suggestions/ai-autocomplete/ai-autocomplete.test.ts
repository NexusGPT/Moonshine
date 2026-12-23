/* The ai-autocomplete typing-suggestions connector: the kind's contract tests (with no key, and on the recorded replies),
   readSentence() and suggest() against a stand-in of the service on 127.0.0.1 (port 0) that answers the recorded, invented
   replies of recorded/replies.json, and the Connect window. Every key here is invented and built in the test; no call leaves
   this machine (a fetch to any other address throws).
   Run: node --test connectors/typing-suggestions/ai-autocomplete/ai-autocomplete.test.ts */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { mountWindow } from "../window-harness.ts";
import { portOf } from "../../../server/port-of.ts";
import { el } from "../../../server/page-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const RECORDED = path.join(here, "recorded/replies.json");
const REPLIES = JSON.parse(readFileSync(RECORDED, "utf8"));
const create = (await import(pathToFileURL(path.join(here, "index.ts")).href)).default;

const FAKE_KEY = "sk_v1_" + "F".repeat(43); /* invented, the shape of a secret key */
const FAKE_PUB = "pk_v1_" + "P".repeat(60); /* invented, the shape of a public key */
const PRODUCT = "00000000-0000-4000-8000-000000000001";
const SENT = REPLIES.suggest[0].raw_query;
const dir = mkdtempSync(path.join(tmpdir(), "ts-ac-"));
const keyFile = path.join(dir, "fake.key"),
  pubFile = path.join(dir, "fake-public.key");
writeFileSync(keyFile, FAKE_KEY + "\n");
writeFileSync(pubFile, FAKE_PUB + "\n");
const NO_FILE = path.join(dir, "missing.key");

/* every fetch that is not to 127.0.0.1 throws: nothing leaves this machine */
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => {
  if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(String(u))) throw new Error("a test called outside this machine: " + u);
  return realFetch(u, o);
};

/* The stand-in: answers the recorded replies; `mode` changes its behaviour per test. */
type Call = { path: string | undefined; auth: string | undefined; body: Body; raw: string };
type Body = {
  product_id: string;
  data: { raw_query: string; identified_params: unknown };
  meta: { request_at: string; request_id: string; session_id: string; language: string };
};
let server: http.Server,
  base: string,
  mode: { hang?: boolean; refuseToken?: boolean; expireOnce?: boolean; status?: number } = {},
  calls: Call[] = [];
before(async () => {
  server = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : null;
    calls.push({ path: req.url, auth: req.headers.authorization, body: json, raw: body });
    const send = (status, j) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(j));
    };
    if (mode.hang) return; /* no answer: the connector's time limit ends it */
    if (req.url === "/api/auth/token") {
      if (mode.refuseToken)
        return send(401, { error: { code: "INVALID_KEY", message: "bad key " + req.headers.authorization } });
      return send(200, REPLIES.token);
    }
    if (req.url === "/api/suggest") {
      if (mode.expireOnce) {
        mode.expireOnce = false;
        return send(401, { error: { code: "TOKEN_EXPIRED" } });
      }
      if (mode.status) return send(mode.status, { error: { code: "X" } });
      const hit = REPLIES.suggest.find(s => s.raw_query === json?.data?.raw_query);
      return send(200, hit ? hit.answer : REPLIES.otherwise);
    }
    send(404, {});
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  globalThis.fetch = realFetch;
  server.closeAllConnections?.();
  await new Promise(ok => server.close(ok));
});
beforeEach(() => {
  mode = {};
  calls = [];
});

const envOf = (o = {}) => ({
  APP_AUTOCOMPLETE_BASE: base,
  APP_AUTOCOMPLETE_KEY_FILE: NO_FILE,
  APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE,
  ...o
});
const secretEnv = (o?) => envOf({ APP_AUTOCOMPLETE_KEY_FILE: keyFile, APP_AUTOCOMPLETE_PRODUCT_ID: PRODUCT, ...o });
const codeOf = async p => {
  try {
    await p;
    return null;
  } catch (e) {
    return e;
  }
};

const ENV_NAMES = [
  "APP_AUTOCOMPLETE_BASE",
  "APP_AUTOCOMPLETE_KEY_FILE",
  "APP_AUTOCOMPLETE_KEY",
  "APP_AUTOCOMPLETE_PUBLIC_KEY_FILE",
  "APP_AUTOCOMPLETE_PUBLIC_KEY",
  "APP_AUTOCOMPLETE_PRODUCT_ID",
  "APP_AUTOCOMPLETE_RECORDED"
];
async function contractWith(env) {
  const kept = Object.fromEntries(ENV_NAMES.map(n => [n, process.env[n]]));
  for (const n of ENV_NAMES) delete process.env[n];
  Object.assign(process.env, env);
  try {
    return await runContract("typing-suggestions", "ai-autocomplete");
  } finally {
    for (const n of ENV_NAMES) {
      if (kept[n] === undefined) delete process.env[n];
      else process.env[n] = kept[n];
    }
  }
}
const failures = results => results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`);

test("contract, no key on this server: every test passes, suggest() answers no suggestion and calls nothing", async () => {
  const results = await contractWith({
    APP_AUTOCOMPLETE_KEY_FILE: NO_FILE,
    APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE,
    APP_AUTOCOMPLETE_BASE: base
  });
  assert.deepEqual(failures(results), []);
  for (const t of ["loads", "suggest", "connect-test", "connect-window", "window-calls"])
    assert.ok(
      results.some(r => r.test === t && r.ok),
      t
    );
  assert.equal(calls.length, 0);
});

test("contract, on the recorded replies (APP_AUTOCOMPLETE_RECORDED): every test passes and calls nothing", async () => {
  const results = await contractWith({
    APP_AUTOCOMPLETE_RECORDED: RECORDED,
    APP_AUTOCOMPLETE_KEY_FILE: NO_FILE,
    APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: NO_FILE
  });
  assert.deepEqual(failures(results), []);
  assert.equal(calls.length, 0);
  const c = create({ env: { APP_AUTOCOMPLETE_RECORDED: RECORDED } });
  assert.deepEqual(
    await c.suggest({ field: "titles", text: "plan" }),
    { suggestions: ["Planner", "Planning engineer", "Project planner"] },
    "a suggestion typed for another field (a place) is left out"
  );
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
});

test("readSentence, secret key: a token first (the key only there, with the product), then the sentence alone with the token", async () => {
  const c = create({ env: secretEnv() });
  const r = await c.readSentence({ text: SENT });
  assert.equal(
    r.fields.map(x => `${x.field}=${x.text}`).join("|"),
    "Location=Antwerp|Job title=Claims managers|Years of experience=8 years|Languages=Dutch|null=FIDIC",
    "only the pieces read in the sentence; Belgium (not in it) and placeholders dropped"
  );
  assert.equal(r.fields.map(x => x.type).join("|"), "location|job_title|years_of_experience|language|contract_type");
  assert.ok(r.identified.some(x => x.type === "location" && x.value === "Antwerp"));
  assert.equal(typeof r.session, "string");
  assert.deepEqual(
    calls.map(x => x.path),
    ["/api/auth/token", "/api/suggest"]
  );
  assert.equal(calls[0].auth, "Bearer " + FAKE_KEY);
  assert.equal(calls[0].body.product_id, PRODUCT);
  assert.equal(calls[1].auth, "Bearer at_v1_recorded");
  assert.ok(!calls[1].raw.includes(FAKE_KEY));
  assert.deepEqual(Object.keys(calls[1].body.data), ["raw_query"]);
  assert.deepEqual(Object.keys(calls[1].body.meta).sort(), ["request_at", "request_id", "session_id"]);
  assert.ok(
    !JSON.stringify(r).includes(FAKE_KEY) && !JSON.stringify(r).includes("at_v1_recorded"),
    "the answer holds no key and no token"
  );
});

test("readSentence: the token is kept; a 401 refreshes it once and asks again; identified, session and language are passed on", async () => {
  const c = create({ env: secretEnv() });
  await c.readSentence({ text: SENT });
  calls = [];
  mode.expireOnce = true;
  const session = randomUUID();
  await c.readSentence({
    text: SENT,
    identified: [{ type: "location", value: "Antwerp" }],
    session,
    language: "nl-BE"
  });
  assert.deepEqual(
    calls.map(x => x.path),
    ["/api/suggest", "/api/auth/token", "/api/suggest"]
  );
  assert.deepEqual(calls[2].body.data.identified_params, [{ type: "location", value: "Antwerp" }]);
  assert.equal(calls[2].body.meta.session_id, session);
  assert.equal(calls[2].body.meta.language, "nl-BE");
});

test("readSentence, public key: one call with the public key, no product, no token", async () => {
  const c = create({ env: envOf({ APP_AUTOCOMPLETE_PUBLIC_KEY_FILE: pubFile, APP_AUTOCOMPLETE_KEY_FILE: keyFile }) });
  const r = await c.readSentence({ text: SENT });
  assert.equal(r.fields.length, 5);
  assert.deepEqual(
    calls.map(x => [x.path, x.auth]),
    [["/api/suggest", "Bearer " + FAKE_PUB]]
  );
});

test("no key or no product: not-connected with its reason, and no call", async () => {
  let e = await codeOf(create({ env: envOf() }).readSentence({ text: SENT }));
  assert.equal(e?.code, "not-connected");
  assert.match(e.message, /no key/);
  e = await codeOf(create({ env: envOf({ APP_AUTOCOMPLETE_KEY_FILE: keyFile }) }).readSentence({ text: SENT }));
  assert.equal(e?.code, "not-connected");
  assert.match(e.message, /no product/);
  assert.ok(!e.message.includes(FAKE_KEY));
  assert.equal(calls.length, 0);
});

test("a refused key: refused, with the key scrubbed from the error and the log; a failed service: unavailable; no answer in time: unavailable", async () => {
  const logs: string[] = [],
    err = console.error;
  console.error = (...a) => logs.push(a.join(" "));
  try {
    mode.refuseToken = true;
    let e = await codeOf(create({ env: secretEnv() }).readSentence({ text: SENT }));
    assert.equal(e?.code, "refused");
    assert.ok(!e.message.includes(FAKE_KEY));
    mode = { status: 500 };
    e = await codeOf(create({ env: secretEnv() }).readSentence({ text: SENT }));
    assert.equal(e?.code, "unavailable");
    mode = { status: 429 };
    e = await codeOf(create({ env: secretEnv() }).readSentence({ text: SENT }));
    assert.equal(e?.code, "rate-limited");
    mode = { hang: true };
    e = await codeOf(create({ env: secretEnv(), timeoutMs: 150 }).readSentence({ text: SENT }));
    assert.equal(e?.code, "unavailable");
    assert.match(e.message, /no answer within 150 ms/);
  } finally {
    console.error = err;
  }
  assert.ok(
    logs.every(l => !l.includes(FAKE_KEY)),
    "no key in the log"
  );
});

test("the base address is the service's own, or a stand-in on 127.0.0.1: any other address is not used", async () => {
  const { baseOf } = await import(pathToFileURL(path.join(here, "lib/autocomplete.ts")).href);
  assert.equal(baseOf({ APP_AUTOCOMPLETE_BASE: "http://127.0.0.1:6301" }), "http://127.0.0.1:6301");
  assert.equal(baseOf({ APP_AUTOCOMPLETE_BASE: "https://elsewhere.example" }), baseOf({}));
  assert.ok(baseOf({}).startsWith("https://"));
});

test("suggest(): up to ten words for the field, from the service's suggestions; an empty text asks nothing", async () => {
  const c = create({ env: secretEnv() });
  assert.deepEqual(await c.suggest({ field: "titles", text: "plan" }), {
    suggestions: ["Planner", "Planning engineer", "Project planner"]
  });
  calls = [];
  assert.deepEqual(await c.suggest({ field: "titles", text: "  " }), { suggestions: [] });
  assert.equal(calls.length, 0);
  const e = await codeOf(c.suggest({ field: "titles" }));
  assert.equal(e?.code, "invalid");
});

test("connect.test(): a typed key is tried (public: one suggest call; secret: one token call); the answer never holds the key", async () => {
  const c = create({ env: envOf({ APP_AUTOCOMPLETE_PRODUCT_ID: PRODUCT }) });
  assert.equal((await c.connect.test({})).state, "failed");
  assert.deepEqual(await c.connect.test({ key: FAKE_PUB }), { state: "connected" });
  assert.deepEqual(await c.connect.test({ key: FAKE_KEY }), { state: "connected" });
  mode.refuseToken = true;
  const r = await c.connect.test({ key: FAKE_KEY });
  assert.equal(r.state, "failed");
  assert.ok(!JSON.stringify(r).includes(FAKE_KEY));
});

test("the Connect window: a key box showing only the last 4, Test sends the typed key, then connected; failed with a reason; closed", async () => {
  const file = path.join(here, "connect-window.js");
  const w = await mountWindow(file, {
    state: { state: "not-connected", last4: "Q7x9" },
    answers: { test: { state: "connected" } }
  });
  assert.equal(w.keyBoxes, 1);
  assert.equal(el(w.doc, ".ck-key").getAttribute("placeholder"), "•••• Q7x9");
  w.typeKey(FAKE_PUB);
  await w.pressTest();
  assert.deepEqual(w.calls, [["test", { key: FAKE_PUB }]]);
  assert.ok(w.urls.every(u => u.startsWith("/api/v3/connections/typing-suggestions/ai-autocomplete/")));
  assert.deepEqual(w.done, [{ result: "connected" }]);
  const w2 = await mountWindow(file, {
    state: { state: "not-connected" },
    answers: { test: { state: "failed", reason: "the service refused the key" } }
  });
  await w2.pressTest();
  assert.deepEqual(w2.done, [{ result: "failed", reason: "the service refused the key" }]);
  const w3 = await mountWindow(file, { state: { state: "connected" } });
  w3.close();
  assert.deepEqual(w3.done, [{ result: "closed" }]);
});
