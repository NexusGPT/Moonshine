/* An AI step while no AI is connected (step.ts, with the door of server/connectors/gate.ts): with the agency's own data no step
   answers a sample, whether its runner is the AI connector in use or another one the settings name for that step. The database is
   held in memory and no call leaves the machine. Invented data only.
   Run: node --test server/ai/step-refusal.test.ts */

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { pathToFileURL } from "node:url";
import { stepReason } from "../app/routes/v3/_ai-map.ts";
import { needSearch } from "../app/routes/v3/ai.ts";
import { MARK } from "../app/usecases/setup/start.ts";
import { currentConnectors, forgetConnectors } from "../connectors/registry.ts";
import { loadSettings, ROOT } from "../settings/load.ts";
import { readStep, runStep } from "./step.ts";

const { fakeDb } = await import(pathToFileURL(path.join(ROOT, "server/app/adapters/providers/fixtures/fakes.ts")).href);
const STEPS = readdirSync(path.join(ROOT, "ai-steps"), { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => d.name);
const REFUSED = { name: "ConnectorError", code: "not-connected" };

afterEach(() => forgetConnectors());

/** A server started on these runners: the AI connector in use, and the runner of the step read-need. */
async function started({ inUse = "canned", own = inUse, sampleAgency = false }) {
  const db = fakeDb(new Map(sampleAgency ? [[MARK, { at: "2026-12-08" }]] : [])),
    ask = db.query;
  db.query = (sql: string, params?: unknown[]) =>
    /to_regclass/.test(sql) ? { rows: [{ t: "app_state" }], rowCount: 1 } : ask(sql, params);
  const settings = structuredClone(loadSettings());
  settings.connectors["ai-steps"] = inUse;
  settings.ai_steps = Object.fromEntries(STEPS.map(step => [step, { runner: step === "read-need" ? own : inUse }]));
  await currentConnectors(settings, { db, env: {} });
  return settings;
}
const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => assert.fail("the step answered"),
    e => e
  );

test("with own data every step is refused, even for the input of one of its cases", async () => {
  const settings = await started({});
  assert.ok(STEPS.length > 0);
  for (const step of STEPS)
    for (const input of [readStep(step).cases[0].input, { invented: "another input" }])
      await assert.rejects(runStep(step, input, { settings }), REFUSED, step);
});

test("a step whose own runner is not the connector in use is refused too", async () => {
  const settings = await started({ inUse: "direct", own: "canned" });
  await assert.rejects(runStep("read-need", readStep("read-need").cases[0].input, { settings }), REFUSED);
});

test("a runner that is picked and has no key: no AI is connected, in words", async () => {
  const settings = await started({ inUse: "direct" });
  const error = await errorOf(runStep("read-need", readStep("read-need").cases[0].input, { settings }));
  assert.equal(error.code, "not-connected");
  assert.equal(stepReason(error, "read-need", 1000), "No AI is connected");
});

test("the search of a need gives the same words, not the connector's own", async () => {
  await started({});
  const { search, reason } = await needSearch("An invented planner in Ghent", null);
  assert.equal(search, null);
  assert.equal(reason, "No AI is connected");
});

test("the sample agency keeps its sample answers, from the runner in use and from a step's own", async () => {
  for (const runners of [{}, { inUse: "direct", own: "canned" }]) {
    forgetConnectors();
    const settings = await started({ ...runners, sampleAgency: true });
    const { cases } = readStep("read-need");
    assert.deepEqual(await runStep("read-need", { needText: "Another invented need" }, { settings }), {
      output: cases[0].expected,
      sample: true
    });
  }
});

test("before any connector was loaded, as the cases script runs, the runner answers its cases", async () => {
  const { cases } = readStep("read-need");
  assert.deepEqual(await runStep("read-need", cases[0].input, { settings: loadSettings() }), {
    output: cases[0].expected,
    sample: false
  });
});

test("a runner that does not load is the error, with its reason", async () => {
  const settings = await started({});
  await assert.rejects(runStep("read-need", {}, { settings, runner: "no-such-runner" }), /did not load: no index\.ts/);
});
