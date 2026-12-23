/* The chat stub: it answers each step from that step's own cases, a plainly wrong answer for an input no case holds,
   and the same over HTTP (the common chat interface) on port 0, so a runner can be pointed at it. Invented data only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChatStub, startChatStubServer, UNKNOWN_CASE } from "./chat-stub.ts";
import { readStep } from "../step.ts";
import { STEPS } from "../../../scripts/lib/steps.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ask = (chat, step, input) =>
  chat
    .complete({
      model: "stub",
      messages: [
        { role: "system", content: "x" },
        { role: "user", content: JSON.stringify({ step, input }) }
      ]
    })
    .then(r => JSON.parse(r.content));

/* Runs the script with the given environment; resolves { code, lines } (async: the stub server answers in this process). */
const runAsync = (args: string[], extraEnv: { [name: string]: string } = {}) =>
  new Promise<{ code: number | null; out: string; lines: string[] }>(resolve => {
    const env = { ...process.env, ...extraEnv };
    delete env.MOONSHINE_SETTINGS;
    const p = spawn(process.execPath, args, { cwd: ROOT, env });
    let out = "";
    p.stdout.on("data", d => {
      out += d;
    });
    p.stderr.on("data", d => {
      out += d;
    });
    p.on("close", code => resolve({ code, out: out.trim(), lines: out.trim().split("\n") }));
  });

test("the stub answers a case's input with that case's expected answer", async () => {
  const chat = createChatStub();
  const s = readStep("read-need");
  for (const c of s.cases) assert.deepEqual(await ask(chat, "read-need", c.input), c.expected, c.name);
  assert.equal(chat.calls, s.cases.length);
});

test("an input no case holds gets a plainly wrong answer", async () => {
  const chat = createChatStub();
  assert.deepEqual(await ask(chat, "read-need", { text: "no case holds this invented input" }), UNKNOWN_CASE);
  assert.deepEqual(await ask(chat, "no-such-step", {}), UNKNOWN_CASE);
});

test("fixture-echo still echoes", async () => {
  assert.deepEqual(await ask(createChatStub(), "fixture-echo", { text: "x" }), { echo: "x" });
});

test("over HTTP on port 0: /chat/completions answers like the stub, /models answers, a request without a key is refused", async () => {
  const srv = await startChatStubServer({ port: 0 });
  try {
    const c = readStep("write-reasons").cases[0];
    const r = await fetch(srv.url + "/chat/completions", {
      method: "POST",
      headers: { authorization: "Bearer invented", "content-type": "application/json" },
      body: JSON.stringify({
        model: "stub",
        messages: [{ role: "user", content: JSON.stringify({ step: "write-reasons", input: c.input }) }]
      })
    });
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse((await r.json()).choices[0].message.content), c.expected);
    assert.equal((await fetch(srv.url + "/models", { headers: { authorization: "Bearer invented" } })).status, 200);
    assert.equal((await fetch(srv.url + "/models")).status, 401);
  } finally {
    await srv.close();
  }
});

for (const step of STEPS) {
  test(`${step}: the fixture runner over the stub passes every case`, async () => {
    const n = readStep(step).cases.length;
    const r = await runAsync(["scripts/cases.ts", step, "--runner", "fixture"]);
    assert.equal(r.lines.at(-1), `${n} of ${n} pass`, `step ${step}:\n${r.out}`);
    assert.equal(r.code, 0);
  });
}

test("the direct runner pointed at the stub over HTTP passes every case of every step", async () => {
  const srv = await startChatStubServer({ port: 0 });
  try {
    const env = {
      MOONSHINE_AI_DIRECT_ADDRESS: srv.url,
      MOONSHINE_AI_DIRECT_KEY: "invented-stub-key",
      MOONSHINE_AI_DIRECT_MODEL: "stub"
    };
    for (const step of STEPS) {
      const n = readStep(step).cases.length;
      const r = await runAsync(["scripts/cases.ts", step, "--runner", "direct"], env);
      assert.equal(r.lines.at(-1), `${n} of ${n} pass`, `step ${step}:\n${r.out}`);
    }
  } finally {
    await srv.close();
  }
});
