/* Contract tests of the Nexus adapter, against the mock Nexus of
   journeys/fixtures/mock-nexus.ts on port 8813 (one mock, tests in order).
   Run: node --test server/app/adapters/nexus/tests/adapter.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";

import { startMockNexus, MOCK_FACTORS } from "../../../../journeys/fixtures/mock-nexus.ts";
import { NexusAdapterError } from "../errors.ts";
import { runTask, executeTool, ALL_VARS, configReport } from "../index.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADAPTER = path.resolve(HERE, "..");
const REPO = path.resolve(ADAPTER, "../../..");
const FIXTURES = path.join(REPO, "journeys/fixtures/app");
const PORT = 8813;
const KEY = "nxs_test_KEYCANARY_7f3a9c";

const NEED_FILE = readdirSync(FIXTURES).find(f => /^need-.*\.txt$/.test(f));
assert.ok(NEED_FILE);
const NEED_TEXT = readFileSync(path.join(FIXTURES, NEED_FILE), "utf8");
const PEOPLE = JSON.parse(readFileSync(path.join(FIXTURES, "people-search-contract-manager.json"), "utf8")).people;

// The shapes of docs/ai-tasks/task-shapes.md, as the callers will pass them (the real
// schemas land in src/contracts/envelopes.ts; these mirror the ruling for the test).
const factor = z.enum(MOCK_FACTORS);
import { readNeedOutputSchema } from "../../../../src/contracts/ai-tasks.ts";
const judgeProfileOutputSchema = z
  .object({
    marks: z.array(
      z
        .object({
          criterionId: z.string(),
          status: z.enum(["met", "likely", "not met", "not stated"]),
          profileLine: z.string().nullable()
        })
        .strict()
    ),
    traits: z.array(z.object({ trait: z.string(), basisLine: z.string() }).strict()).max(5),
    factorMarks: z
      .array(
        z
          .object({
            factor,
            mark: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable(),
            basisLine: z.string().nullable()
          })
          .strict()
      )
      .length(8),
    reasonLine: z.string()
  })
  .strict();

/** The profile as the app renders it for the judge task: one fact per line, prefixed by its part. */
function profileLines(p) {
  const lines: string[] = [];
  if (p.headline) lines.push(`headline: ${p.headline}`);
  if (p.location) lines.push(`location: ${[p.location.city, p.location.country].filter(Boolean).join(", ")}`);
  for (const e of p.experiences ?? [])
    lines.push(
      `experience: ${e.title}, ${e.company}, ${e.startDate} to ${e.endDate ?? "present"}: ${e.description ?? ""}`
    );
  for (const e of p.education ?? []) lines.push(`education: ${e.degree}, ${e.school}, ${e.start} to ${e.end}`);
  for (const l of p.languages ?? []) lines.push(`language: ${l.name} (${l.level})`);
  for (const c of p.certifications ?? []) lines.push(`certification: ${typeof c === "string" ? c : c.name}`);
  for (const s of p.skills ?? []) lines.push(`skill: ${typeof s === "string" ? s : s.name}`);
  return lines;
}

const ENV = {
  NEXUS_API_KEY: KEY,
  NEXUS_BASE_URL: `http://127.0.0.1:${PORT}`,
  APP_TASK_READ_NEED_ID: "task-read-need-test",
  APP_TASK_JUDGE_PROFILE_ID: "task-judge-profile-test",
  APP_TASK_WRITE_MESSAGE_ID: "task-write-message-test",
  APP_TASK_TRANSLATE_MESSAGE_ID: "task-translate-message-test",
  APP_LINKEDIN_TOOL_ID: "tool-linkedin-test",
  APP_LINKEDIN_CREDENTIAL_ID: "credential-linkedin-test"
};
const env = () => ({ ...ENV });

let mock;
const silenced: string[] = [];
const realError = console.error;
before(async () => {
  mock = await startMockNexus({ port: PORT, apiKey: KEY, taskDelayMs: 0 });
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

test("T1 runTask read-need returns the parsed output in the ruled shape, with the J1 must-haves", async () => {
  const out = await runTask(
    "read-need",
    { needText: NEED_TEXT, today: "2026-12-03" },
    { schema: readNeedOutputSchema },
    env()
  );
  const musts = out.criteria.filter(c => c.priority === "must-have").map(c => c.text);
  assert.deepEqual(musts, [
    "Master, technical, commercial or legal, or equivalent",
    "5 years in contract or claim management"
  ]);
  const deadline = out.conditions.find(c => c.kind === "deadline");
  assert.equal(deadline?.date, "2026-12-11");
  for (const q of [...out.criteria.map(c => c.quote).filter(q => q !== null), ...out.conditions.map(c => c.quote)])
    assert.ok(NEED_TEXT.includes(q), `quote not word for word: ${q}`);
  const last = mock.calls.at(-1);
  assert.equal(last.path, "/api/public/v1/skills/tasks/task-read-need-test/execute");
  assert.equal(last.apiKeyMatches, true);
  assert.deepEqual(last.body, { input: { needText: NEED_TEXT, today: "2026-12-03" } });
  // the prefix form of the task name reaches the same task
  const again = await runTask(
    "app-read-need",
    { needText: "We need a data engineer.", today: "2026-12-03" },
    { schema: readNeedOutputSchema },
    env()
  );
  assert.equal(again.title, "Role to confirm");
});

test("T2 runTask judge-profile parses a JSON-string output; person 01 gets the highest marks", async () => {
  const criteria = [
    {
      id: "c-studies",
      text: "Master, technical, commercial or legal, or equivalent",
      priority: "must-have",
      factor: "studies"
    },
    { id: "c-exp", text: "5 years in contract or claim management", priority: "must-have", factor: "experience" },
    { id: "c-infra", text: "infrastructure projects", priority: "nice-to-have", factor: null }
  ];
  const totals: { id: string; sum: number; met: number; reason: string }[] = [];
  for (const p of PEOPLE) {
    const out = await runTask(
      "judge-profile",
      { asOf: "2026-12-03", needTitle: "Contract & Claim Manager", criteria, profileLines: profileLines(p) },
      { schema: judgeProfileOutputSchema },
      env()
    );
    assert.deepEqual(
      out.factorMarks.map(f => f.factor),
      MOCK_FACTORS
    );
    assert.deepEqual(
      out.marks.map(m => m.criterionId),
      criteria.map(c => c.id)
    );
    for (const f of out.factorMarks) assert.equal(f.mark === null, f.basisLine === null);
    const lines = profileLines(p);
    for (const m of out.marks) if (m.profileLine !== null) assert.ok(lines.includes(m.profileLine));
    const met = out.marks.filter(m => m.status === "met").length;
    totals.push({ id: p.id, sum: out.factorMarks.reduce((s, f) => s + (f.mark ?? 0), 0), met, reason: out.reasonLine });
  }
  const sorted = [...totals].sort((a, b) => b.met - a.met || b.sum - a.sum);
  assert.equal(sorted[0].id, "test-person-01", JSON.stringify(sorted.slice(0, 3)));
  assert.ok(sorted[0].sum > sorted[1].sum, `person 01 not strictly highest: ${JSON.stringify(sorted.slice(0, 2))}`);
  assert.equal(sorted[0].met, 3);
});

test("T3 runTask throws the REAL error body of Nexus on a refusal, never a generic status", async () => {
  await rejectsWith(
    runTask("read-need", { needText: "x" }, {}, { ...env(), APP_TASK_READ_NEED_ID: "refuse-task" }),
    "refused",
    ["TASK_INPUT_REJECTED", "Input is longer than the model context of this task", "422"]
  );
  assert.ok(
    silenced.some(l => l.includes("Input is longer than the model context of this task")),
    "the log line lacks the real body"
  );
  // a wrong key: the real 401 reason
  await rejectsWith(runTask("read-need", { needText: "x" }, {}, { ...env(), NEXUS_API_KEY: "nxs_wrong" }), "refused", [
    "UNAUTHORIZED",
    "Invalid or missing API key",
    "401"
  ]);
  // an output outside the caller's schema is internal, with the schema's issue
  await rejectsWith(
    runTask(
      "judge-profile",
      { asOf: "2026-12-03", needTitle: "x", criteria: [], profileLines: [] },
      { schema: readNeedOutputSchema },
      env()
    ),
    "internal",
    ["outside its schema"]
  );
  // Nexus unreachable: unavailable
  await rejectsWith(
    runTask("read-need", { needText: "x" }, {}, { ...env(), NEXUS_BASE_URL: "http://127.0.0.1:9" }),
    "unavailable",
    ["unreachable"]
  );
});

test("T4 a missing variable gives unavailable naming it, and no request is sent", async () => {
  const before = mock.calls.length;
  for (const name of ["APP_TASK_JUDGE_PROFILE_ID", "NEXUS_API_KEY", "NEXUS_BASE_URL"]) {
    const e = env();
    delete e[name];
    await rejectsWith(runTask("judge-profile", { profileLines: [] }, {}, e), "unavailable", [name]);
  }
  for (const name of ["APP_LINKEDIN_TOOL_ID", "APP_LINKEDIN_CREDENTIAL_ID"]) {
    const e = env();
    delete e[name];
    await rejectsWith(executeTool("linkedin", "get-profile", {}, {}, e), "unavailable", [name]);
  }
  await rejectsWith(runTask("no-such-task", {}, {}, env()), "invalid", ["no-such-task"]);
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

test("T7 no id of a task, agent, deployment, tool or credential is a constant in the adapter code", () => {
  const files = readdirSync(ADAPTER).filter(f => f.endsWith(".ts"));
  assert.ok(files.length >= 5);
  const src = files.map(f => readFileSync(path.join(ADAPTER, f), "utf8")).join("\n");
  assert.doesNotMatch(src, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "a UUID literal");
  assert.doesNotMatch(src, /nxs_[A-Za-z0-9]/, "a key literal");
  for (const name of ALL_VARS) assert.ok(src.includes(`"${name}"`), `${name} is not read`);
  // each call builds its path from the environment value: different values, different paths
  assert.match(readFileSync(path.join(ADAPTER, "run-task.ts"), "utf8"), /requireEnv\(taskEnvVar\(name\)/);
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
      ["read-need", true],
      ["judge-profile", true],
      ["tool", true],
      ["tool-os-error", false],
      ["task-refused", false],
      ["task-echoes-key", false]
    ]
  );
  assert.ok(
    child.stderr.includes("Input is longer than the model context of this task"),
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
      `const m = await import(${JSON.stringify(path.join(ADAPTER, "index.ts"))}); const r = m.configReport(); console.log(JSON.stringify(r));`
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
