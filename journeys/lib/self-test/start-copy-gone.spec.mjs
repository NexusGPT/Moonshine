/* Self-test of the runner part L2 (second half): the app and the database that start-copy-fails.spec.mjs started
   are gone, although that test failed. Must PASS (run after start-copy-fails.spec.mjs, in name order). */

import { test, expect, step } from "../journey.mjs";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

test("self-test L2: a failed test's copy is stopped and its database dropped", async ({ app, plant }) => {
  const runDir = app.runDir;
  if (!runDir) throw new Error("self-test L2: the runner gave no run folder");
  await step("SELF#1", "reads where the failed test's copy ran", async () => {
    expect(
      existsSync(path.join(runDir, "self-test-start-copy.json")),
      "self-test L2: the failed test wrote where its copy ran"
    ).toBe(true);
  });
  await step("SELF#2", "the copy's app does not answer and its database is gone", async () => {
    const was = JSON.parse(readFileSync(path.join(runDir, "self-test-start-copy.json"), "utf8"));
    /** @type {string | number} */
    let status = "no answer";
    try {
      status = (await fetch(`${was.url}/api/healthz`, { signal: AbortSignal.timeout(3000) })).status;
    } catch {
      /* stopped */
    }
    expect(status, "self-test L2: the failed test's copy no longer answers").toBe("no answer");
    const left = await plant.sql("select count(*)::int as n from pg_database where datname = $1", [was.database]);
    expect(left[0].n, "self-test L2: the failed test's database was dropped").toBe(0);
  });
});
