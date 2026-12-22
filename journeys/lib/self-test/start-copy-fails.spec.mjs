/* Self-test of the runner part L2 (first half): this spec must FAIL, at "SELF#2 fails on purpose after a copy
   started". It writes where its copy's app and database are; start-copy-gone.spec.mjs (run next, files run in
   name order) checks that the runner stopped that app and dropped that database although this test failed. */

import { test, expect, step } from "../journey.mjs";
import { writeFileSync } from "node:fs";
import path from "node:path";

test("self-test L2: a failing test that started a copy", async ({ app, repoCopy }) => {
  const runDir = app.runDir;
  if (!runDir) throw new Error("self-test L2: the runner gave no run folder");
  await step("SELF#1", "starts a copy and writes where it runs", async () => {
    expect(typeof app.startCopy, "self-test L2: app.startCopy is a function").toBe("function");
    const copy = repoCopy();
    const started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
    writeFileSync(
      path.join(runDir, "self-test-start-copy.json"),
      JSON.stringify({ url: started.url, database: new URL(started.databaseUrl).pathname.slice(1) })
    );
  });
  await step("SELF#2", "fails on purpose after a copy started", async () => {
    expect("failed on purpose", "self-test L2: this test fails on purpose after a copy started").toBe("passed");
  });
});
