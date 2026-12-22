/* The node:test form of a kind's contract tests (server/connectors/contract-tests/<kind>.test.mjs).
   The connector under test: CONNECTOR=<name> in the environment, else the fixture of the kind.
   With the fixture, the planted connectors of the kind (server/connectors/fixtures/planted/) must fail the named
   test with the named words: a test that passes them is a test that proves nothing. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "./run.mjs";

export function kindTests(/** @type {string} */ kind, /** @type {[string, string, string][]} */ planted = []) {
  const name = process.env.CONNECTOR || "fixture";
  test(`${kind}/${name}: every contract test passes`, async () => {
    const results = await runContract(kind, name);
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    assert.ok(results.length >= 5, `${results.length} tests ran`);
  });
  if (name !== "fixture") return;
  for (const [dir, testName, words] of planted) {
    test(`${kind}/fixture-${dir} fails ${testName} with "${words}"`, async () => {
      const results = await runContract(kind, `fixture-${dir}`);
      const hit = results.find(r => r.test === testName);
      assert.ok(hit, `no test ${testName} ran: ${JSON.stringify(results)}`);
      assert.equal(hit.ok, false, `${testName} passed the planted connector ${dir}`);
      assert.ok(hit.detail.includes(words), `${testName} said: ${hit.detail}`);
    });
  }
}
