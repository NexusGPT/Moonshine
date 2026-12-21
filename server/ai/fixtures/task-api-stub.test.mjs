/* Tests of the task API stand-in (task-api-stub.mjs): it refuses a format the service refuses.
   Every key and task here is invented. Run: node --test server/ai/fixtures/task-api-stub.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { startTaskApiStub } from "./task-api-stub.mjs";

const KEY = "invented-stub-key";
const body = jsonOutputSchema => ({
  name: "invented-task",
  modelName: "invented-model",
  modelProvider: "KIMI",
  prompt: "Invented prompt.",
  inputFormat: "json",
  outputFormat: "json",
  generation: { jsonInputSchema: { text: { type: "string" } }, jsonOutputSchema }
});
const UNRESOLVED = { cases: { type: "array", items: { $ref: "#/$defs/case" } } };
const PREFIX = { marks: { type: "array", prefixItems: [{ type: "integer" }, { type: "string" }], items: false } };
const CLEAN = { cases: { type: "array", items: { type: "object", properties: { prefixItems: { type: "string" } } } } };

test("the stand-in refuses the creation of a format with an unresolved reference or prefixItems, with 400 and the service's kind of message", async () => {
  const api = await startTaskApiStub({ keys: [KEY] });
  const post = b =>
    fetch(api.url + "/api/public/v1/skills/tasks", {
      method: "POST",
      headers: { "content-type": "application/json", "api-key": KEY },
      body: JSON.stringify(b)
    });
  try {
    const r1 = await post(body(UNRESOLVED));
    assert.equal(r1.status, 400);
    assert.match(
      (await r1.json()).error.message,
      /^jsonOutputSchema references "#\/\$defs\/case", which does not resolve to a definition in the schema\. Define it under a top-level "\$defs"/
    );
    const r2 = await post(body(PREFIX));
    assert.equal(r2.status, 400);
    assert.match(
      (await r2.json()).error.message,
      /\(HTTP 400\): output_config\.format\.schema: For 'array' type, property 'prefixItems' is not supported\./
    );
    const r3 = await post(body(CLEAN));
    assert.equal(r3.status, 201, "a field named prefixItems is not the keyword");
    assert.equal(api.created.length, 1);
  } finally {
    await api.close();
  }
});

test("the stand-in refuses a format with more than 12 alternative forms (anyOf and oneOf branches added up), with 400 and the service's kind of message", async () => {
  const forms = n =>
    Array.from({ length: n }, (_, i) => ({ type: "object", properties: { factor: { const: `invented-${i}` } } }));
  const MANY = { marks: { type: "array", items: { anyOf: [{ oneOf: forms(7) }, { oneOf: forms(4) }] } } };
  const TWELVE = { marks: { type: "array", items: { anyOf: [{ oneOf: forms(6) }, { oneOf: forms(4) }] } } };
  const api = await startTaskApiStub({ keys: [KEY] });
  const post = b =>
    fetch(api.url + "/api/public/v1/skills/tasks", {
      method: "POST",
      headers: { "content-type": "application/json", "api-key": KEY },
      body: JSON.stringify(b)
    });
  try {
    const r1 = await post(body(MANY));
    assert.equal(r1.status, 400, "2 + 7 + 4 = 13 alternatives");
    assert.match(
      (await r1.json()).error.message,
      /\(HTTP 400\): The compiled grammar is too large, which would cause performance issues\. Simplify your tool schemas or reduce the number of strict tools\.$/
    );
    const r2 = await post(body(TWELVE));
    assert.equal(r2.status, 201, "2 + 6 + 4 = 12 alternatives");
  } finally {
    await api.close();
  }
});

test("the stand-in refuses a run on a task whose format holds either fault, and runs a clean one", async () => {
  const api = await startTaskApiStub({
    keys: [KEY],
    answers: { "task-clean": { ok: true } },
    tasks: { "task-ref": body(UNRESOLVED), "task-prefix": body(PREFIX), "task-clean": body(CLEAN) }
  });
  const run = id =>
    fetch(`${api.url}/api/public/v1/skills/tasks/${id}/execute`, {
      method: "POST",
      headers: { "content-type": "application/json", "api-key": KEY },
      body: JSON.stringify({ input: { text: "invented" } })
    });
  try {
    const r1 = await run("task-ref");
    assert.equal(r1.status, 400);
    assert.match((await r1.json()).error.message, /references "#\/\$defs\/case"/);
    const r2 = await run("task-prefix");
    assert.equal(r2.status, 400);
    assert.match((await r2.json()).error.message, /prefixItems/);
    const r3 = await run("task-clean");
    assert.deepEqual([r3.status, await r3.json()], [200, { success: true, data: { output: { ok: true } } }]);
  } finally {
    await api.close();
  }
});
