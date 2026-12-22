/* The AI step contract: the step folder, the canned runner, pnpm run cases, and the protected-attribute lint.
   Every step and case here is invented test data (server/ai/fixtures/). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStep, runStep, promptText } from "./step.mjs";
import { createChatStub } from "./fixtures/chat-stub.mjs";
import { createFixtureRunner } from "../connectors/fixtures/ai-steps/index.mjs";
import { loadSettings } from "../settings/load.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/** @param {string[]} args */
const run = args => {
  const env = { ...process.env };
  delete env.MOONSHINE_SETTINGS;
  const r = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: "utf8" });
  return { code: r.status, lines: (r.stdout + r.stderr).trim().split("\n") };
};

test("the fixture step folder reads: prompt, two schemas, three cases", () => {
  const s = readStep("fixture-echo");
  assert.equal(s.cases.length, 3);
  assert.deepEqual(
    s.cases.map(c => c.name),
    ["a-sentence", "empty-text", "one-word"]
  );
  assert.match(s.prompt, /echo/);
});

test("cases with the canned runner: one line per case and the canned sentence, exit 0", () => {
  const r = run(["scripts/cases.mjs", "fixture-echo"]);
  assert.equal(r.code, 0);
  assert.equal(r.lines.length, 4);
  assert.equal(
    r.lines.at(-1),
    "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt"
  );
});

test("cases with a direct-kind runner against the chat stub: one line per case and 3 of 3 pass", () => {
  const r = run(["scripts/cases.mjs", "fixture-echo", "--runner", "fixture"]);
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ["pass  case a-sentence", "pass  case empty-text", "pass  case one-word", "3 of 3 pass"]);
});

test("the canned runner: a case's own input answers its expected output; any other input answers the first case's with sample true", async () => {
  const settings = loadSettings();
  assert.equal(settings.connectors["ai-steps"], "canned");
  assert.deepEqual(await runStep("fixture-echo", { text: "invented" }, { settings }), {
    output: { echo: "invented" },
    sample: false
  });
  assert.deepEqual(await runStep("fixture-echo", { text: "not a case" }, { settings }), {
    output: { echo: "An invented sentence for the echo step." },
    sample: true
  });
});

test("a runner that calls a chat: the stub is called once per run", async () => {
  const chat = createChatStub();
  const out = await runStep(
    "fixture-echo",
    { text: "x" },
    { settings: loadSettings(), connector: createFixtureRunner({ chat }) }
  );
  assert.deepEqual(out, { output: { echo: "x" }, sample: false });
  assert.equal(chat.calls, 1);
});

test("an answer that does not hold in the step's own output.schema.json throws StepError with the first fault in words", async () => {
  const answering = output => ({ run: async () => ({ output, sample: false }) });
  const settings = loadSettings();
  await assert.rejects(
    runStep("fixture-echo", { text: "x" }, { settings, connector: answering({ echo: 7 }) }),
    e =>
      e instanceof Error &&
      e.name === "StepError" &&
      /does not hold in its format/.test(e.message) &&
      /echo/.test(e.message)
  );
  await assert.rejects(
    runStep("fixture-echo", { text: "x" }, { settings, connector: answering({ echo: "x", extra: "invented" }) }),
    { name: "StepError" }
  );
  assert.deepEqual(await runStep("fixture-echo", { text: "x" }, { settings, connector: answering({ echo: "x" }) }), {
    output: { echo: "x" },
    sample: false
  });
});

test("the task API stub: a run answers the task's invented output; no key is refused; an unknown task is not found", async () => {
  const { startTaskApiStub } = await import("./fixtures/task-api-stub.mjs");
  const api = await startTaskApiStub({ answers: { "task-echo": { echo: "invented" } } });
  try {
    const post = (p, auth) =>
      fetch(api.url + p, {
        method: "POST",
        headers: { "content-type": "application/json", ...(auth ? { "api-key": "invented" } : {}) },
        body: JSON.stringify({ input: { text: "invented" } })
      });
    const ok = await post("/api/public/v1/skills/tasks/task-echo/execute", true);
    assert.deepEqual([ok.status, await ok.json()], [200, { success: true, data: { output: { echo: "invented" } } }]);
    assert.equal((await post("/api/public/v1/skills/tasks/task-echo/execute", false)).status, 401);
    assert.equal((await post("/api/public/v1/skills/tasks/no-such-task/execute", true)).status, 404);
    assert.equal((await post("/v1/tasks/task-echo/run", true)).status, 404);
    assert.equal(api.calls.length, 4);
  } finally {
    await api.close();
  }
});

test("the protected-attribute lint passes the fixtures and stops on the planted field gender", () => {
  const ok = run(["server/connectors/lint-inputs.mjs", "server/connectors/fixtures", "server/ai/fixtures"]);
  assert.equal(ok.code, 0, ok.lines.join("\n"));
  const bad = run(["server/connectors/lint-inputs.mjs", "server/connectors/fixtures/lint-planted"]);
  assert.equal(bad.code, 1);
  assert.match(bad.lines.join("\n"), /person\.gender is a protected field/);
});

test("the head comment of a prompt.md is dropped: no step prompt carries it, and a comment later in the text stays", () => {
  assert.equal(
    promptText("<!-- for the editor -->\n\n<!-- two -->\nYou read.\n<!-- kept -->\n"),
    "You read.\n<!-- kept -->\n"
  );
  assert.equal(promptText("You read."), "You read.");
  for (const name of ["write-keywords", "read-need", "judge-profile"]) {
    const p = readStep(name).prompt;
    assert.ok(!p.includes("Set a real runner") && !p.startsWith("<!--"), name);
  }
});
