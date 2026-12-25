/* Contract tests of the Nexus adapter, against the mock Nexus of
   journeys/fixtures/mock-nexus.ts on port 8813 (one mock, tests in order).
   Run: node --test connectors/_lib/nexus-client/tests/adapter.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { startMockNexus } from "../../../../journeys/fixtures/mock-nexus.ts";
import { NexusAdapterError } from "../errors.ts";
import { executeTool } from "../execute-tool.ts";
import { ALL_VARS, configReport } from "../config.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const PORT = 8813;
const KEY = "nxs_test_KEYCANARY_7f3a9c";

const ENV = {
  NEXUS_API_KEY: KEY,
  NEXUS_BASE_URL: `http://127.0.0.1:${PORT}`,
  APP_LINKEDIN_TOOL_ID: "tool-linkedin-test",
  APP_LINKEDIN_CREDENTIAL_ID: "credential-linkedin-test"
};
const env = () => ({ ...ENV });

let mock;
const silenced: string[] = [];
const realError = console.error;
before(async () => {
  mock = await startMockNexus({ port: PORT, apiKey: KEY });
  console.error = (...args) => silenced.push(args.join(" "));
});
after(() => {
  console.error = realError;
  mock.close();
});

const rejectsWith = async (promise, code, includes) => {
  await assert.rejects(promise, err => {
    assert.ok(err instanceof NexusAdapterError);
    assert.equal(err.name, "NexusAdapterError");
    assert.equal(err.code, code, `code: ${err.code} (${err.message})`);
    for (const piece of includes) assert.ok(err.message.includes(piece), `message "${err.message}" lacks "${piece}"`);
    return true;
  });
};

test("T3 a refusal carries the REAL error body of Nexus, never a generic status", async () => {
  await rejectsWith(
    executeTool("linkedin", "x", {}, {}, { ...env(), APP_LINKEDIN_TOOL_ID: "refuse-tool" }),
    "refused",
    ["TOOL_NOT_FOUND", "No tool with this id in the organisation", "400"]
  );
  assert.ok(
    silenced.some(l => l.includes("No tool with this id in the organisation")),
    "the log line lacks the real body"
  );
  // a wrong key: the real 401 reason
  await rejectsWith(executeTool("linkedin", "x", {}, {}, { ...env(), NEXUS_API_KEY: "nxs_wrong" }), "refused", [
    "UNAUTHORIZED",
    "Invalid or missing API key",
    "401"
  ]);
  // Nexus unreachable: unavailable
  await rejectsWith(
    executeTool("linkedin", "x", {}, {}, { ...env(), NEXUS_BASE_URL: "http://127.0.0.1:9" }),
    "unavailable",
    ["unreachable"]
  );
});

test("T4 a missing variable gives unavailable naming it, and no request is sent", async () => {
  const before = mock.calls.length;
  for (const name of ["NEXUS_API_KEY", "NEXUS_BASE_URL", "APP_LINKEDIN_TOOL_ID", "APP_LINKEDIN_CREDENTIAL_ID"]) {
    const e = env();
    delete e[name];
    await rejectsWith(executeTool("linkedin", "get-profile", {}, {}, e), "unavailable", [name]);
  }
  await rejectsWith(executeTool("no-such-tool", "x", {}, {}, env()), "invalid", ["no-such-tool"]);
  assert.equal(mock.calls.length, before, "a request left with a missing setting");
});

test("T6 executeTool posts the action and returns result index 0; a nested or string failure is refused with its reason", async () => {
  const out = await executeTool("linkedin", "get-profile", { publicIdentifier: "test-p01" }, {}, env());
  assert.deepEqual(out, { action: "get-profile", input: { publicIdentifier: "test-p01" }, echo: true });
  const last = mock.calls.at(-1);
  assert.equal(last.path, "/api/public/v1/tools/tool-linkedin-test/execute");
  assert.equal(last.apiKeyMatches, true);
  assert.deepEqual(last.body, {
    action: "get-profile",
    input: { publicIdentifier: "test-p01" },
    credentialId: "credential-linkedin-test"
  });
  await rejectsWith(executeTool("linkedin", "mock-upstream-error", {}, {}, env()), "refused", [
    "UNAUTHORIZED",
    "The connected account token has expired"
  ]);
  await rejectsWith(executeTool("linkedin", "mock-pipedream-failure", {}, {}, env()), "refused", [
    "Pipedream action failed: profile_id is required"
  ]);
  await rejectsWith(
    executeTool("linkedin", "x", {}, {}, { ...env(), APP_LINKEDIN_TOOL_ID: "refuse-tool" }),
    "refused",
    ["TOOL_NOT_FOUND", "No tool with this id in the organisation"]
  );
  const before = mock.calls.length;
  for (const action of ["send-message", "linkedin_send_inmail", "send-invitation", "invite"]) {
    await rejectsWith(executeTool("linkedin", action, {}, {}, env()), "refused", ["dry run"]);
  }
  assert.equal(mock.calls.length, before, "a send action reached Nexus");
});

test("T7 no id of a tool or credential is a constant in the adapter code", () => {
  const files = readdirSync(ADAPTER).filter(f => f.endsWith(".ts"));
  assert.ok(files.length >= 4);
  const src = files.map(f => readFileSync(path.join(ADAPTER, f), "utf8")).join("\n");
  assert.doesNotMatch(src, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "a UUID literal");
  assert.doesNotMatch(src, /nxs_[A-Za-z0-9]/, "a key literal");
  for (const name of ALL_VARS) assert.ok(src.includes(`"${name}"`), `${name} is not read`);
  // each call builds its path from the environment value: different values, different paths
  assert.match(
    readFileSync(path.join(ADAPTER, "execute-tool.ts"), "utf8"),
    /requireEnv\(toolVar[\s\S]*requireEnv\(credentialVar/
  );
});

/** Run a child node process WITHOUT blocking this one (the mock answers from this process). */
const runChild = (args, childEnv) =>
  new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, args, { env: childEnv });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", d => {
      stdout += d;
    });
    child.stderr.on("data", d => {
      stderr += d;
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`child timed out; stderr: ${stderr}`));
    }, 60000);
    child.on("error", reject);
    child.on("close", status => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr });
    });
  });

test("T8 the key never reaches a browser-bound value or a log line, even when Nexus echoes it", async () => {
  const child = await runChild([path.join(HERE, "key-scenario.ts")], { PATH: process.env.PATH, ...env() });
  assert.equal(child.status, 0, child.stderr);
  const results = JSON.parse(child.stdout.trim().split("\n").at(-1) ?? "");
  assert.deepEqual(
    results.map(r => [r.label, r.ok]),
    [
      ["tool", true],
      ["tool-os-error", false],
      ["tool-refused", false],
      ["tool-echoes-key", false]
    ]
  );
  assert.ok(
    child.stderr.includes("No tool with this id in the organisation"),
    "the refusal was not logged with its real body"
  );
  assert.ok(child.stderr.includes("[key]"), "the echoed key was not scrubbed in the log");
  assert.ok(!child.stdout.includes(KEY), "the key is in a browser-bound value");
  assert.ok(!child.stderr.includes(KEY), "the key is in a log line");
  assert.ok(!child.stdout.includes("KEYCANARY") && !child.stderr.includes("KEYCANARY"));
});

test("T9 the adapter loads with no setting at all (boot never needs Nexus)", () => {
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const m = await import(${JSON.stringify(path.join(ADAPTER, "config.ts"))}); const r = m.configReport(); console.log(JSON.stringify(r));`
    ],
    {
      env: { PATH: process.env.PATH },
      encoding: "utf8",
      timeout: 30000
    }
  );
  assert.equal(child.status, 0, child.stderr);
  const report = JSON.parse(child.stdout.trim());
  assert.deepEqual(Object.keys(report), [...ALL_VARS]);
  assert.ok(Object.values(report).every(v => v === false));
  assert.deepEqual(Object.values(configReport(env())).every(Boolean), true);
});
