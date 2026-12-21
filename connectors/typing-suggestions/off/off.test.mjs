/* The "off" typing-suggestions connector: the kind's contract tests, no suggestion, no call, and its Connect window.
   Run: node --test connectors/typing-suggestions/off/off.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import { mountWindow } from "../window-harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

test("off: every contract test of the kind passes, connect-window and window-calls included", async () => {
  const results = await runContract("typing-suggestions", "off");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of ["loads", "suggest", "connect-test", "connect-window", "window-calls"])
    assert.ok(
      results.some(r => r.test === t && r.ok),
      `${t} ran and passed`
    );
});

test("off: suggests nothing, reads no sentence, calls nothing", async () => {
  const c = (await import(pathToFileURL(path.join(here, "index.mjs")).href)).default;
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("no call");
  };
  try {
    assert.deepEqual(await c.suggest({ field: "titles", text: "plan" }), { suggestions: [] });
    assert.deepEqual(await c.connect.test({}), { state: "connected" });
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(calls, 0);
  assert.equal(
    typeof c.readSentence,
    "undefined",
    "off has no sentence reading: the core route answers no field and the page's own reader lights the chips"
  );
});

test("off: the Connect window answers connected after its test, and closed when closed", async () => {
  assert.ok(existsSync(path.join(here, "connect-window.js")));
  const w = await mountWindow(path.join(here, "connect-window.js"), {
    state: { state: "connected" },
    answers: { test: { state: "connected" } }
  });
  assert.match(w.text(), /off/i);
  assert.equal(w.keyBoxes, 0, "off asks for no key");
  await w.pressTest();
  assert.deepEqual(w.calls, [["test", {}]]);
  assert.deepEqual(w.done, [{ result: "connected" }]);
  const w2 = await mountWindow(path.join(here, "connect-window.js"), {
    state: { state: "connected" },
    answers: { test: { state: "failed", reason: "the server did not answer" } }
  });
  await w2.pressTest();
  assert.deepEqual(w2.done, [{ result: "failed", reason: "the server did not answer" }]);
  const w3 = await mountWindow(path.join(here, "connect-window.js"), { state: { state: "connected" } });
  w3.close();
  assert.deepEqual(w3.done, [{ result: "closed" }]);
});
