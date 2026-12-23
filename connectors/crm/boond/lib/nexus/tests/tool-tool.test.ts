// node --test server/app/adapters/nexus/tests/firm-tool.test.ts : executeFirmTool and the CRM boot wiring,
// against a FAKE Nexus on 127.0.0.1 (made-up keys, ids, names). No call leaves this machine.
// FIRM_TOOL_FILE / CRM_WIRING_FILE=<absolute path> test other copies (red first: stubs and mutations).
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portOf } from "../../../../../../server/port-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const CRM = path.resolve(ADAPTER, "..");
const load = (envVar, file) => import(pathToFileURL(process.env[envVar] || path.join(ADAPTER, file)).href);
const { executeFirmTool } = await load("FIRM_TOOL_FILE", "tool-tool.ts");
const { wireCrmAtBoot } = await load("CRM_WIRING_FILE", "crm-wiring.ts");
const { executeTool } = await import(
  pathToFileURL(path.resolve(ADAPTER, "../../../../_lib/nexus-client/execute-tool.ts")).href
);
const { createCrmPort, wireCrmExecute } = await import(pathToFileURL(path.join(CRM, "select.ts")).href);
const { createCopyCaller, CopyError } = await import(
  pathToFileURL(path.resolve(ADAPTER, "../../../../../server/app/crm-copy/call.ts")).href
);

const FIRST = "first-test-key-4c1d";
const FIRM = "firm-test-key-9b2e";
const TOOL = "tool-made-up-1";
const CRED = "cred-made-up-1";
const PERSON = "Zorvana Testlinde"; // made up
const INPUT = { keywords: PERSON, page: 1, maxResults: 5 };
const RESULT = {
  meta: { totals: { rows: 1 } },
  data: [{ id: "7", type: "candidate", attributes: { firstName: "Zorvana", lastName: "Testlinde" } }],
  included: []
};

export type FakeReply = { status: number; body: unknown };
type Fake = {
  seen: {
    method: string | undefined;
    url: string | undefined;
    key: string | string[] | undefined;
    body: { action?: string; credentialId?: string } | null;
  }[];
  reply: () => FakeReply;
  server: http.Server;
  url: string;
};
const fake: Fake = {
  seen: [],
  reply: () => ({
    status: 200,
    body: { success: true, toolId: TOOL, action: "x", result: RESULT }
  }),
  server: http.createServer((req, res) => {
    let raw = "";
    req.on("data", c => {
      raw += c;
    });
    req.on("end", () => {
      fake.seen.push({
        method: req.method,
        url: req.url,
        key: req.headers["api-key"],
        body: raw ? JSON.parse(raw) : null
      });
      const r = fake.reply();
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(typeof r.body === "string" ? r.body : JSON.stringify(r.body));
    });
  }),
  url: ""
};
let logs: string[], keep;
before(async () => {
  await new Promise(ok => fake.server.listen(0, "127.0.0.1", () => ok(undefined)));
  fake.url = `http://127.0.0.1:${portOf(fake.server)}`;
});
after(() => new Promise(ok => fake.server.close(ok)));
beforeEach(() => {
  fake.seen.length = 0;
  fake.reply = () => ({
    status: 200,
    body: { success: true, toolId: TOOL, action: "searchCandidates", result: RESULT }
  });
  for (const k of Object.keys(process.env)) if (/^(NEXUS_|APP_FIRM_|CRM_|APP_LINKEDIN_)/.test(k)) delete process.env[k];
  Object.assign(process.env, {
    NEXUS_API_KEY: FIRST,
    NEXUS_BASE_URL: fake.url,
    CRM_RELAY_API_KEY: FIRM,
    APP_LINKEDIN_TOOL_ID: TOOL,
    APP_LINKEDIN_CREDENTIAL_ID: CRED
  });
  logs = [];
  keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
  wireCrmExecute(null);
});
const restore = () => Object.assign(console, keep);
const run = () => executeFirmTool({ toolId: TOOL, action: "searchCandidates", input: INPUT, credentialId: CRED });

test("the request path and body equal those of execute-tool.ts, except for the key; the result object is returned", async () => {
  let out;
  try {
    await executeTool("linkedin", "searchCandidates", INPUT);
    out = await run();
  } finally {
    restore();
  }
  assert.equal(fake.seen.length, 2);
  const [first, firm] = fake.seen;
  assert.equal(firm.method, first.method);
  assert.equal(firm.url, first.url);
  assert.equal(firm.url, `/api/public/v1/tools/${TOOL}/execute`);
  assert.deepEqual(firm.body, first.body);
  assert.deepEqual(firm.body, { action: "searchCandidates", input: INPUT, credentialId: CRED });
  assert.equal(first.key, FIRST);
  assert.equal(firm.key, FIRM);
  assert.deepEqual(out, RESULT);
});

const SHAPES: [string, () => FakeReply, string][] = [
  [
    "the envelope is not success (HTTP 200, success false)",
    () => ({ status: 200, body: { success: false, error: `no access for ${PERSON}` } }),
    "envelope-not-success"
  ],
  [
    "the envelope has no success field",
    () => ({ status: 200, body: { toolId: TOOL, result: RESULT } }),
    "envelope-not-success"
  ],
  [
    "result is a string",
    () => ({ status: 200, body: { success: true, result: `Pipedream action failed: ${PERSON} not found` } }),
    "result-text"
  ],
  ["result is missing", () => ({ status: 200, body: { success: true, toolId: TOOL } }), "result-missing"],
  [
    "result.os holds an error entry",
    () => ({
      status: 200,
      body: { success: true, result: { ...RESULT, os: [{ k: "error", err: { message: `bad row ${PERSON}` } }] } }
    }),
    "result-os-error"
  ]
];
for (const [name, reply, cls] of SHAPES) {
  test(`unavailable when ${name}; the log names the action and the class only`, async () => {
    fake.reply = reply;
    let err;
    try {
      await run();
    } catch (e) {
      err = e;
    } finally {
      restore();
    }
    assert.ok(err, "no error was thrown");
    assert.equal(err.code, "unavailable", `code ${err.code}`);
    assert.ok(!String(err.message).includes(PERSON), "a body reached the error text");
    assert.deepEqual(logs, [`[app:nexus-firm] searchCandidates: ${cls}`]);
  });
}

const toolFailure = (status, path) => ({
  status: 502,
  body: {
    error: {
      message: `API error (502): Tool endpoint responded with HTTP ${status}: {"error":"CrmManager API GET ${path} failed with ${status}"}`,
      code: "EXTERNAL_TOOL_EXECUTION_FAILED"
    }
  }
});
const BODY_WORDS = [
  "CrmManager",
  "/candidates/424242424",
  "API error",
  "Tool endpoint",
  "EXTERNAL_TOOL_EXECUTION_FAILED"
];
const TOOL_CASES: [string, FakeReply, string, string][] = [
  ["the tool endpoint answered 404", toolFailure(404, "/candidates/424242424"), "not-found", "not-found"],
  ["the tool endpoint answered 403", toolFailure(403, "/candidates/424242424"), "refused", "refused"],
  ["the tool endpoint answered 401", toolFailure(401, "/candidates/424242424"), "refused", "refused"],
  ["the tool endpoint answered 500", toolFailure(500, "/candidates/424242424"), "unavailable", "http-error"],
  [
    "Nexus answered 500 with no tool status",
    { status: 500, body: { error: { message: "internal error /candidates/424242424", code: "INTERNAL" } } },
    "unavailable",
    "http-error"
  ],
  [
    "a 404 text without the tool code",
    {
      status: 502,
      body: { error: { message: "Tool endpoint responded with HTTP 404: /candidates/424242424", code: "OTHER" } }
    },
    "unavailable",
    "http-error"
  ]
];
for (const [name, reply, code, cls] of TOOL_CASES) {
  test(`${name}: code ${code}, log class ${cls}, no body text in the error or the log`, async () => {
    fake.reply = () => reply;
    let err;
    try {
      await run();
    } catch (e) {
      err = e;
    } finally {
      restore();
    }
    assert.ok(err, "no error was thrown");
    assert.equal(err.code, code);
    assert.notEqual(err.rateLimited, true, "only a 429 is marked rate-limited");
    for (const w of BODY_WORDS) assert.ok(!String(err.message).includes(w), `body text in the error: ${w}`);
    assert.deepEqual(logs, [`[app:nexus-firm] searchCandidates: ${cls}`]);
  });
}

const CRM_429 = {
  status: 502,
  body: {
    error: {
      message:
        'API error (502): Tool endpoint responded with HTTP 429: {"error":"Too many requests, please try again later"}',
      code: "EXTERNAL_TOOL_EXECUTION_FAILED"
    }
  }
};
test("T-pace-9 the tool endpoint answered 429: class rate-limited, code unavailable, the error marked rateLimited, no body text", async () => {
  fake.reply = () => CRM_429;
  let err;
  try {
    await run();
  } catch (e) {
    err = e;
  } finally {
    restore();
  }
  assert.ok(err, "no error was thrown");
  assert.equal(err.code, "unavailable", "the contract code stays unavailable");
  assert.equal(err.rateLimited, true);
  for (const w of [...BODY_WORDS, "Too many requests"])
    assert.ok(!String(err.message).includes(w), `body text in the error: ${w}`);
  assert.deepEqual(logs, ["[app:nexus-firm] searchCandidates: rate-limited"]);
});

test("T-pace-9 end to end: the import's caller (no pace) turns the firm tool's 429 into the code rate-limited; 404 stays not-found, 403 unavailable", async () => {
  const lines: unknown[] = [];
  const caller = createCopyCaller({
    execute: (action, input) => executeFirmTool({ toolId: TOOL, action, input, credentialId: CRED }),
    log: l => lines.push(l)
  });
  const codes: string[] = [];
  try {
    for (const reply of [
      CRM_429,
      toolFailure(404, "/candidates/424242424"),
      toolFailure(403, "/candidates/424242424"),
      toolFailure(401, "/candidates/424242424")
    ]) {
      fake.reply = () => reply;
      try {
        await caller.call("getCandidateInformation", { id: "7" });
        codes.push("answered");
      } catch (e) {
        codes.push(e instanceof CopyError ? e.code : `other:${e?.name}`);
      }
    }
  } finally {
    restore();
  }
  assert.deepEqual(codes, ["rate-limited", "not-found", "unavailable", "unavailable"]);
  assert.deepEqual(lines, [
    "[crm-copy] getCandidateInformation: rate-limited",
    "[crm-copy] getCandidateInformation: not-found",
    "[crm-copy] getCandidateInformation: unavailable",
    "[crm-copy] getCandidateInformation: unavailable"
  ]);
});

const CRM_422 = {
  status: 502,
  body: {
    error: {
      message:
        'API error (502): Tool endpoint responded with HTTP 422: {"error":"CrmManager API GET /candidates/424242424/information failed with 422"}',
      code: "EXTERNAL_TOOL_EXECUTION_FAILED"
    }
  }
};
test("T-pace-12 the error carries the tool endpoint's own status as a number (toolStatus): 422, 429, 404, 403, 500; none without a tool status", async () => {
  const got: (string | (string | boolean | number | null)[])[] = [];
  try {
    for (const reply of [
      CRM_422,
      CRM_429,
      toolFailure(404, "/candidates/424242424"),
      toolFailure(403, "/candidates/424242424"),
      toolFailure(500, "/candidates/424242424"),
      { status: 500, body: { error: { message: "internal", code: "INTERNAL" } } }
    ]) {
      fake.reply = () => reply;
      try {
        await run();
        got.push("answered");
      } catch (e) {
        got.push([e.code, e.toolStatus ?? null, e.rateLimited === true]);
        for (const w of BODY_WORDS) assert.ok(!String(e.message).includes(w), `body text: ${w}`);
      }
    }
  } finally {
    restore();
  }
  assert.deepEqual(got, [
    ["unavailable", 422, false],
    ["unavailable", 429, true],
    ["not-found", 404, false],
    ["refused", 403, false],
    ["unavailable", 500, false],
    ["unavailable", null, false]
  ]);
  assert.deepEqual(logs.slice(0, 2), [
    "[app:nexus-firm] searchCandidates: http-error",
    "[app:nexus-firm] searchCandidates: rate-limited"
  ]);
});

test("T-pace-12 end to end: the import's caller turns the firm tool's 422 into the code refused (a stop of the run), 429 into rate-limited (wait)", async () => {
  const caller = createCopyCaller({
    execute: (action, input) => executeFirmTool({ toolId: TOOL, action, input, credentialId: CRED }),
    log: () => {}
  });
  const codes: string[] = [];
  try {
    for (const reply of [CRM_422, CRM_429]) {
      fake.reply = () => reply;
      try {
        await caller.call("getCandidateInformation", { id: "7" });
        codes.push("answered");
      } catch (e) {
        codes.push(e instanceof CopyError ? e.code : `other:${e?.name}`);
      }
    }
  } finally {
    restore();
  }
  assert.deepEqual(codes, ["refused", "rate-limited"]);
});

test("nothing is logged on success, and no input, body or result on any outcome", async () => {
  try {
    await run();
    fake.reply = () => ({
      status: 500,
      body: { error: { message: `upstream echo ${PERSON} ${JSON.stringify(INPUT)}` } }
    });
    await run().catch(() => {});
    fake.reply = () => ({ status: 200, body: "not json" });
    await run().catch(() => {});
  } finally {
    restore();
  }
  assert.ok(
    logs.every(l => /^\[app:nexus-firm\] searchCandidates: [a-z-]+$/.test(l)),
    `a log line holds more: ${logs.length} lines`
  );
  assert.ok(logs.every(l => !l.includes("Zorvana") && !l.includes(FIRM) && !l.includes(FIRST)));
  assert.equal(logs.length, 2);
});

test("not set up (no firm key): unavailable naming the variable, no request", async () => {
  delete process.env.CRM_RELAY_API_KEY;
  let err;
  try {
    await run();
  } catch (e) {
    err = e;
  } finally {
    restore();
  }
  assert.equal(err?.code, "unavailable");
  assert.match(err.message, /CRM_RELAY_API_KEY/);
  assert.equal(fake.seen.length, 0);
});

test('CRM_MODE "sample": nothing is wired and no firm request can happen', async () => {
  Object.assign(process.env, { CRM_MODE: "sample", CRM_TOOL_ID: TOOL, CRM_CREDENTIAL_ID: CRED });
  let wired = 0;
  let out;
  try {
    out = wireCrmAtBoot({
      env: process.env,
      wire: () => {
        wired += 1;
      }
    });
  } finally {
    restore();
  }
  assert.equal(wired, 0);
  assert.equal(out.wired, false);
  assert.equal(fake.seen.length, 0);
});

test('CRM_MODE "real" with a missing id: boot does not throw; the adapter answers unavailable with no request; the boot line names the variable', async () => {
  Object.assign(process.env, { CRM_MODE: "real", CRM_TOOL_ID: TOOL });
  let out, err;
  try {
    out = wireCrmAtBoot({ env: process.env });
    const port = createCrmPort({ env: process.env });
    try {
      await port.listBench({ unit: "Unit A" });
    } catch (e) {
      err = e;
    }
  } finally {
    restore();
  }
  assert.equal(out.wired, true);
  assert.deepEqual(out.missing, ["CRM_CREDENTIAL_ID"]);
  assert.ok(
    logs.some(l => l.includes("CRM_CREDENTIAL_ID")),
    "no boot line names the missing variable"
  );
  assert.equal(err?.code, "unavailable");
  assert.equal(fake.seen.length, 0);
});

test('CRM_MODE "real" with both ids: the adapter reads through the firm tool, firm key, path of execute-tool', async () => {
  Object.assign(process.env, { CRM_MODE: "real", CRM_TOOL_ID: TOOL, CRM_CREDENTIAL_ID: CRED });
  fake.reply = () => ({
    status: 200,
    body: { success: true, result: { meta: { totals: { rows: 0 } }, data: [], included: [] } }
  });
  let rows;
  try {
    wireCrmAtBoot({ env: process.env });
    rows = await createCrmPort({ env: process.env }).listPastCandidates({ text: "" });
  } finally {
    restore();
  }
  assert.deepEqual(rows, []);
  assert.equal(fake.seen.length, 1);
  assert.equal(fake.seen[0].key, FIRM);
  assert.equal(fake.seen[0].url, `/api/public/v1/tools/${TOOL}/execute`);
  assert.ok(fake.seen[0].body);
  assert.equal(fake.seen[0].body.action, "searchCandidates");
  assert.equal(fake.seen[0].body.credentialId, CRED);
});
