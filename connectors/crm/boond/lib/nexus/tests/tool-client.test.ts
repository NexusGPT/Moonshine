// node --test server/app/adapters/nexus/tests/firm-client.test.ts : the second Nexus key (the firm's organisation).
// A FAKE Nexus runs on 127.0.0.1 in this process; every key value here is made up. No call leaves this machine.
// FIRM_CLIENT_FILE=<absolute path> tests another copy of firm-client.mjs (red first: a stub that reuses the first key).
// KEY_FILE_DIR=<folder> is where the made-up key file is written (default: the system temp folder).
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../../../../server/port-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const { callFirmNexus } = await import(
  pathToFileURL(process.env.FIRM_CLIENT_FILE || path.join(ADAPTER, "tool-client.ts")).href
);
const { callNexus } = await import(
  pathToFileURL(path.resolve(ADAPTER, "../../../../_lib/nexus-client/client.ts")).href
);

const FIRST = "first-test-key-4c1d";
const FIRM = "firm-test-key-9b2e";
const FIRM_FROM_FILE = "firm-file-test-key-5a7f";
const VARS = ["NEXUS_API_KEY", "NEXUS_BASE_URL", "CRM_RELAY_API_KEY", "CRM_RELAY_KEY_FILE", "CRM_RELAY_BASE_URL"];

export type Seen = { url: string | undefined; key: string | string[] | undefined };
type Fake = {
  seen: Seen[];
  reply: (seen: Seen) => { status: number; body: unknown };
  server: http.Server;
  url: string;
};
function fake() {
  const f: Fake = {
    seen: [],
    reply: () => ({ status: 200, body: { data: { ok: true } } }),
    server: http.createServer((req, res) => {
      let raw = "";
      req.on("data", c => {
        raw += c;
      });
      req.on("end", () => {
        const seen = { url: req.url, key: req.headers["api-key"] };
        f.seen.push(seen);
        const r = f.reply(seen);
        res.writeHead(r.status, { "content-type": "application/json" });
        res.end(JSON.stringify(r.body));
      });
    }),
    url: ""
  };
  return f;
}
const listen = (f: Fake) =>
  new Promise(ok =>
    f.server.listen(0, "127.0.0.1", () => {
      f.url = `http://127.0.0.1:${portOf(f.server)}`;
      ok(undefined);
    })
  );
let A, B, logs, keep, env;
before(async () => {
  A = fake();
  B = fake();
  await listen(A);
  await listen(B);
});
after(async () => {
  await new Promise(ok => A.server.close(ok));
  await new Promise(ok => B.server.close(ok));
});
beforeEach(() => {
  A.seen.length = 0;
  B.seen.length = 0;
  A.reply = B.reply = () => ({ status: 200, body: { data: { ok: true } } });
  env = { NEXUS_API_KEY: FIRST, NEXUS_BASE_URL: A.url, CRM_RELAY_API_KEY: FIRM };
  for (const v of VARS) delete process.env[v];
  Object.assign(process.env, env);
  logs = [];
  keep = { error: console.error, log: console.log, warn: console.warn };
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
});
const restore = () => Object.assign(console, keep);
const noKey = text => ![FIRST, FIRM, FIRM_FROM_FILE].some(k => String(text).includes(k));

test("a call through the firm client carries the firm's key; a call through callNexus carries the first key", async () => {
  try {
    await callFirmNexus("/probe", { method: "GET" });
    await callNexus("/probe", { method: "GET" });
    await callFirmNexus("/probe", { method: "GET" });
  } finally {
    restore();
  }
  assert.deepEqual(
    A.seen.map(s => s.key),
    [FIRM, FIRST, FIRM]
  );
  assert.ok(A.seen.every(s => s.url === "/api/public/v1/probe"));
});

test("the firm key comes from the file named by CRM_RELAY_KEY_FILE, read at call time and trimmed", async () => {
  const dir = mkdtempSync(path.join(process.env.KEY_FILE_DIR || os.tmpdir(), "firm-key-"));
  const file = path.join(dir, "firm.key");
  writeFileSync(file, `  ${FIRM_FROM_FILE}\n`);
  delete process.env.CRM_RELAY_API_KEY;
  process.env.CRM_RELAY_KEY_FILE = file;
  try {
    await callFirmNexus("/probe", { method: "GET" });
  } finally {
    restore();
  }
  assert.equal(A.seen[0].key, FIRM_FROM_FILE);
  assert.ok(logs.every(noKey));
});

test("the variable wins over the file", async () => {
  process.env.CRM_RELAY_KEY_FILE = "/nonexistent/firm.key";
  try {
    await callFirmNexus("/probe", { method: "GET" });
  } finally {
    restore();
  }
  assert.equal(A.seen[0].key, FIRM);
});

test("CRM_RELAY_BASE_URL sends the firm call to its own address; callNexus stays on the first", async () => {
  process.env.CRM_RELAY_BASE_URL = B.url;
  try {
    await callFirmNexus("/probe", { method: "GET" });
    await callNexus("/probe", { method: "GET" });
  } finally {
    restore();
  }
  assert.deepEqual(
    B.seen.map(s => s.key),
    [FIRM]
  );
  assert.deepEqual(
    A.seen.map(s => s.key),
    [FIRST]
  );
});

test("neither variable set: a clear 'not set up' error, and no request", async () => {
  delete process.env.CRM_RELAY_API_KEY;
  let err;
  try {
    await callFirmNexus("/probe", { method: "GET" });
  } catch (e) {
    err = e;
  } finally {
    restore();
  }
  assert.ok(err, "the call did not fail");
  assert.equal(err.code, "unavailable");
  assert.match(err.message, /firm's Nexus is not set up/);
  assert.match(err.message, /CRM_RELAY_API_KEY/);
  assert.equal(A.seen.length + B.seen.length, 0);
});

test("a key file that cannot be read: 'not set up', no request, no path content in the message", async () => {
  delete process.env.CRM_RELAY_API_KEY;
  process.env.CRM_RELAY_KEY_FILE = "/nonexistent/firm.key";
  let err;
  try {
    await callFirmNexus("/probe", { method: "GET" });
  } catch (e) {
    err = e;
  } finally {
    restore();
  }
  assert.equal(err?.code, "unavailable");
  assert.match(err.message, /not set up/);
  assert.equal(A.seen.length, 0);
});

test("neither key reaches a log line or an error text, when Nexus echoes both", async () => {
  const echo = () => ({ status: 500, body: { error: { message: `bad keys ${FIRST} and ${FIRM}` } } });
  A.reply = echo;
  const errors: string[] = [];
  try {
    for (const call of [
      () => callFirmNexus("/probe", { method: "GET" }),
      () => callNexus("/probe", { method: "GET" })
    ]) {
      try {
        await call();
      } catch (e) {
        errors.push(String(e.message));
      }
    }
  } finally {
    restore();
  }
  assert.equal(errors.length, 2);
  assert.ok(logs.length >= 2, "the failures are logged");
  for (const l of logs)
    assert.ok(noKey(l), `a key is in the log line: ${l.replace(FIRST, "<first>").replace(FIRM, "<firm>")}`);
  for (const e of errors) assert.ok(noKey(e), "a key is in an error text");
});
