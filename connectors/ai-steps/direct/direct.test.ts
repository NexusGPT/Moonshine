/* Tests of the direct AI runner (connectors/ai-steps/direct/). Every key, model, address and answer here is invented
   test data; the chat is the stub of server/ai/fixtures/chat-stub.ts, in this process or behind the stand-in on
   127.0.0.1 (port 0: the system gives one). Nothing leaves this machine.
   Run: node --test connectors/ai-steps/direct/direct.test.ts */

import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChatStub } from "../../../server/ai/fixtures/chat-stub.ts";
import { readStep } from "../../../server/ai/step.ts";
import { loadConnector } from "../../../server/connectors/registry.ts";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { runOutput } from "../../../server/connectors/contracts/ai-steps.ts";
import create, { createDirectRunner, ENV, readAnswer } from "./index.ts";
import { startChatStandIn } from "./tests/chat-stand-in.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const KEY = "invented-key-4821";
const echo = readStep("fixture-echo");
const req = (input, more = {}) => ({
  step: "fixture-echo",
  prompt: echo.prompt,
  input,
  inputSchema: echo.inputSchema,
  outputSchema: echo.outputSchema,
  cases: echo.cases,
  ...more
});
/** A chat that answers the given contents in turn and keeps what it was asked. */
const scripted = (...contents) => {
  const asked: { model: string; messages: { role: string; content: string }[] }[] = [];
  return {
    asked,
    complete: async a => {
      asked.push(a);
      return { content: contents[Math.min(asked.length - 1, contents.length - 1)] };
    }
  };
};
const codeOf = async p => {
  try {
    await p;
    return "answered";
  } catch (e) {
    return e?.code ?? e?.name;
  }
};

let s;
before(async () => {
  s = await startChatStandIn({ port: 0 });
});
after(async () => {
  await s.close();
});
afterEach(() => {
  s.answerWith(null);
}); /* a failed test leaves no planted answer to the next one */
const envOf = (more = {}) => ({ [ENV.address]: s.url, [ENV.key]: KEY, [ENV.model]: "invented-model", ...more });

test("over the chat stub, the three cases of fixture-echo answer their expected output, sample false", async () => {
  const r = createDirectRunner({ chat: createChatStub(), model: "invented-model" });
  for (const c of echo.cases) {
    const out = await r.run(req(c.input));
    assert.ok(runOutput.safeParse(out).success, JSON.stringify(out));
    assert.deepEqual(out, { output: c.expected, sample: false });
  }
});

test("the messages: the prompt and the output format as the system message, { step, input } as JSON in the user message", async () => {
  const chat = scripted('{"echo":"invented"}');
  await createDirectRunner({ chat, model: "invented-default" }).run(req({ text: "invented" }));
  const [a] = chat.asked;
  assert.equal(a.model, "invented-default", "the default model when the step names none");
  assert.equal(a.messages[0].role, "system");
  assert.ok(a.messages[0].content.includes(echo.prompt.trim()), "the step's prompt");
  assert.ok(a.messages[0].content.includes(JSON.stringify(echo.outputSchema)), "the output format");
  assert.deepEqual(a.messages.at(-1), {
    role: "user",
    content: JSON.stringify({ step: "fixture-echo", input: { text: "invented" } })
  });
  await createDirectRunner({ chat, model: "invented-default" }).run(
    req({ text: "invented" }, { model: "invented-step-model" })
  );
  assert.equal(chat.asked[1].model, "invented-step-model", "the step's model of the settings wins");
});

test("an answer outside the output format is asked again once, then refused with invalid", async () => {
  const twice = scripted('{"answer":"invented"}', '{"echo":"invented"}');
  assert.deepEqual(await createDirectRunner({ chat: twice, model: "m" }).run(req({ text: "invented" })), {
    output: { echo: "invented" },
    sample: false
  });
  assert.equal(twice.asked.length, 2);
  assert.match(twice.asked[1].messages.at(-1)?.content ?? "", /output format/, "the second ask names what was wrong");
  const never = scripted('{"answer":"invented"}');
  assert.equal(await codeOf(createDirectRunner({ chat: never, model: "m" }).run(req({ text: "invented" }))), "invalid");
  assert.equal(never.asked.length, 2, "two asks, no more");
  const notJson = scripted("invented words, not JSON");
  assert.equal(
    await codeOf(createDirectRunner({ chat: notJson, model: "m" }).run(req({ text: "invented" }))),
    "invalid"
  );
});

test("words around the JSON object cost no second ask; a list is no object", async () => {
  for (const said of [
    'Here is the answer:\n{"echo":"invented"}',
    'Sure.\n```json\n{"echo":"invented"}\n```\nTell me if you need more.'
  ]) {
    const chat = scripted(said);
    const out = await createDirectRunner({ chat, model: "invented-model" }).run(req({ text: "invented" }));
    assert.deepEqual([out.output, chat.asked.length], [{ echo: "invented" }, 1], said);
  }
  assert.equal(readAnswer('[{"echo":"invented"}]'), undefined);
  assert.equal(readAnswer("no object here"), undefined);
});

test("an answer in a fenced code block is read", async () => {
  const chat = scripted('```json\n{"echo":"invented"}\n```');
  assert.deepEqual((await createDirectRunner({ chat, model: "m" }).run(req({ text: "invented" }))).output, {
    echo: "invented"
  });
});

test("an input outside the input format, or with a protected field, is refused before any call", async () => {
  const chat = scripted('{"echo":"invented"}');
  const r = createDirectRunner({ chat, model: "m" });
  assert.equal(await codeOf(r.run(req({ words: "invented" }))), "invalid");
  assert.equal(
    await codeOf(
      r.run(req({ text: "invented" }, { inputSchema: { type: "object" }, input: { text: "invented", gender: "x" } }))
    ),
    "invalid"
  );
  assert.equal(await codeOf(r.run({ step: "fixture-echo" })), "invalid", "a request without the contract's shape");
  assert.equal(chat.asked.length, 0);
});

test("over the stand-in: the cases pass, the key goes as a bearer, the model from the step else the environment", async () => {
  const r = create({ env: envOf() });
  s.calls.length = 0;
  for (const c of echo.cases) assert.deepEqual(await r.run(req(c.input)), { output: c.expected, sample: false });
  await r.run(req({ text: "invented" }, { model: "invented-step-model" }));
  assert.deepEqual(
    s.calls.map(c => [c.method, c.path, c.last4, c.body.model]),
    [
      ["POST", "/chat/completions", "4821", "invented-model"],
      ["POST", "/chat/completions", "4821", "invented-model"],
      ["POST", "/chat/completions", "4821", "invented-model"],
      ["POST", "/chat/completions", "4821", "invented-step-model"]
    ]
  );
});

test("a key typed on Connections wins over the environment's", async () => {
  const r = create({ env: envOf(), typedKey: () => "invented-typed-7310" });
  s.calls.length = 0;
  await r.run(req({ text: "invented" }));
  assert.equal(s.calls[0].last4, "7310");
});

test("no address, no key or no model: not-connected; connect.test says which setting is missing, never a value", async () => {
  const unset: [string, ReturnType<typeof envOf>][] = [
    [ENV.address, envOf({ [ENV.address]: "" })],
    [ENV.key, envOf({ [ENV.key]: undefined })]
  ];
  for (const [missing, env] of unset) {
    const r = create({ env });
    assert.equal(await codeOf(r.run(req({ text: "invented" }))), "not-connected", missing);
    const t = await r.connect.test({});
    assert.equal(t.state, "failed");
    assert.ok(t.reason != null);
    assert.ok(t.reason.includes(missing), t.reason);
    assert.ok(!t.reason.includes(KEY) && !t.reason.includes(s.url), t.reason);
  }
  try {
    await create({ env: envOf({ [ENV.model]: " " }) }).run(req({ text: "invented" }));
    assert.fail("answered");
  } catch (e) {
    assert.equal(e.code, "not-connected");
    assert.ok(e.message.includes(ENV.model), e.message);
  }
  assert.equal(
    (await create({ env: envOf({ [ENV.model]: "" }) }).run(req({ text: "invented" }, { model: "invented-step-model" })))
      .sample,
    false,
    "a step's model is enough"
  );
});

test("an address that is not http(s), or that carries a password, is refused as a setting", async () => {
  for (const a of ["ftp://127.0.0.1/v1", "http://user:invented@127.0.0.1/v1", "not an address"]) {
    const r = create({ env: envOf({ [ENV.address]: a }) });
    assert.equal(await codeOf(r.run(req({ text: "invented" }))), "not-connected", a);
    assert.equal((await r.connect.test({})).state, "failed");
  }
});

test("the service's answers: 401 refused, 429 rate-limited, 500 and a late answer unavailable; the key is in no message", async () => {
  const cases = [
    [401, "refused"],
    [403, "refused"],
    [429, "rate-limited"],
    [500, "unavailable"],
    [404, "refused"]
  ];
  for (const [status, code] of cases) {
    s.answerWith(() => ({ status, body: { error: { message: "invented" } } }));
    try {
      await create({ env: envOf() }).run(req({ text: "invented" }));
      assert.fail("answered");
    } catch (e) {
      assert.equal(e.code, code, String(status));
      assert.ok(!String(e.message).includes(KEY));
    }
  }
  s.answerWith(() => new Promise(r => setTimeout(() => r({ status: 200, body: {} }), 300)));
  assert.equal(await codeOf(create({ env: envOf(), timeoutMs: 50 }).run(req({ text: "invented" }))), "unavailable");
  s.answerWith(() => ({ status: 200, body: { choices: [] } }));
  assert.equal(
    await codeOf(create({ env: envOf() }).run(req({ text: "invented" }))),
    "invalid",
    "an answer with no message"
  );
  s.answerWith(null);
  const closed = await startChatStandIn({ port: 0 });
  const url = closed.url;
  await closed.close();
  assert.equal(
    await codeOf(create({ env: envOf({ [ENV.address]: url }) }).run(req({ text: "invented" }))),
    "unavailable",
    "nobody listens"
  );
});

test("connect.test: the key given, else the kept one, reads the list of models; a refused key fails with words", async () => {
  s.calls.length = 0;
  assert.deepEqual(await create({ env: envOf({ [ENV.key]: "" }) }).connect.test({ key: "invented-given-5512" }), {
    state: "connected"
  });
  assert.deepEqual(
    s.calls.map(c => [c.method, c.path, c.last4]),
    [["GET", "/models", "5512"]]
  );
  assert.deepEqual(await create({ env: envOf() }).connect.test({}), { state: "connected" });
  s.answerWith(() => ({ status: 401, body: {} }));
  const t = await create({ env: envOf() }).connect.test({});
  s.answerWith(null);
  assert.equal(t.state, "failed");
  assert.ok(t.reason && !t.reason.includes(KEY), t.reason);
});

test("the address, the model and the key typed on Connections are enough: no environment, the test asks the model itself", async () => {
  const typed = (model: string, key = "invented-given-5512") =>
    [s.url, model, key].map(v => encodeURIComponent(v)).join("|");
  s.calls.length = 0;
  assert.deepEqual(await create({ env: {} }).connect.test({ key: typed("invented model") }), { state: "connected" });
  assert.deepEqual(
    s.calls.map(c => [c.path, c.last4]),
    [["/chat/completions", "5512"]],
    "a key can read the list of models and still have no credit for one: the model is asked"
  );
  const kept = create({ env: {}, typedKey: () => typed("invented model") });
  const out = await kept.run(req({ text: "invented" }));
  assert.equal(out.sample, false);
  assert.deepEqual(
    s.calls.map(c => c.body && typeof c.body === "object" && "model" in c.body && c.body.model).slice(-1),
    ["invented model"]
  );
  await kept.run(req({ text: "invented" }, { model: "the step's own" }));
  assert.match(JSON.stringify(s.calls.at(-1)?.body), /the step's own/);
});

test("what is typed wins over the environment as a whole: the typed address never gets the environment's key or model", async () => {
  const other = await startChatStandIn({ port: 0 });
  try {
    const key = [other.url, "typed-model", "invented-typed-7731"].map(v => encodeURIComponent(v)).join("|");
    s.calls.length = 0;
    await create({ env: envOf(), typedKey: () => key }).run(req({ text: "invented" }));
    assert.equal(s.calls.length, 0);
    assert.deepEqual(
      other.calls.map(c => c.last4),
      ["7731"]
    );
  } finally {
    await other.close();
  }
});

test("a typed address that cannot work is said in words, never with its value", async () => {
  const say = async (address: string) => {
    const r = await create({ env: {} }).connect.test({ key: `${encodeURIComponent(address)}|m|k` });
    return "reason" in r ? (r.reason ?? "") : "";
  };
  for (const bad of ["api.example.com", "ftp://api.example.com", "https://noor:secret@api.example.com"]) {
    assert.match(await say(bad), /address/);
    assert.ok(!(await say(bad)).includes("example.com"), bad);
  }
});

test("it waits for a key only while it has none, its own environment's included", async () => {
  assert.equal(await create({ env: {} }).connect.needsKey(), true);
  assert.equal(await create({ env: envOf() }).connect.needsKey(), false);
});

test("the registry loads it with its environment; every contract test of the kind passes", async () => {
  const l = await loadConnector("ai-steps", "direct", { env: envOf() });
  assert.equal(typeof l.label, "string");
  const keep = Object.fromEntries(Object.values(ENV).map(k => [k, process.env[k]]));
  Object.assign(process.env, envOf());
  try {
    const results = await runContract("ai-steps", "direct");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    assert.ok(results.some(r => r.test === "connect-window" && r.ok));
  } finally {
    for (const [k, v] of Object.entries(keep)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("pnpm run cases fixture-echo --runner direct, over the stand-in, prints a line per case and 3 of 3 pass", async () => {
  const child = spawn(process.execPath, [path.join(ROOT, "scripts/cases.ts"), "fixture-echo", "--runner", "direct"], {
    cwd: ROOT,
    env: { ...process.env, ...envOf() }
  });
  let out = "";
  child.stdout.on("data", d => {
    out += d;
  });
  const code = await new Promise(r => child.on("close", r));
  const lines = out.trim().split("\n");
  assert.equal(lines.filter(l => l.startsWith("pass  case ")).length, 3, out);
  assert.equal(lines.at(-1), "3 of 3 pass");
  assert.equal(code, 0);
});
