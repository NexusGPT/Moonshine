/* Tests of the Nexus AI runner (connectors/ai-steps/nexus/), its Connect window and its set-up command, against the
   task API stand-in of server/ai/fixtures/task-api-stub.mjs and small stand-ins of this file, all on 127.0.0.1 port 0.
   Every key, task id and answer here is invented test data; no call leaves this machine.
   Run: node --test connectors/ai-steps/nexus/nexus.test.mjs */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { promptText } from "../../../server/ai/step.mjs";
import http from "node:http";
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { startTaskApiStub, alternativesOf, MAX_ALTERNATIVES } from "../../../server/ai/fixtures/task-api-stub.mjs";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import create, { taskVar } from "./index.mjs";
import { planTasks, settingLines, makeTasks, modelOf, writeOut, fieldMap, simplify } from "./setup.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KEY = "invented-stand-in-key-4821";
const STEP_FOLDERS = readdirSync(path.join(ROOT, "ai-steps"))
  .filter(d => existsSync(path.join(ROOT, "ai-steps", d, "prompt.md")))
  .sort();

let api;
before(async () => {
  api = await startTaskApiStub({
    answers: {
      "task-echo": { echo: "invented" },
      "task-text": JSON.stringify({ echo: "from a text" }),
      "task-list": [1, 2]
    }
  });
});
after(async () => {
  await api.close();
});

const req = (step, input = { text: "invented" }) => ({
  step,
  prompt: "Invented prompt.",
  input,
  inputSchema: { type: "object" },
  outputSchema: { type: "object" },
  cases: []
});
const envOf = (more = {}) => ({
  NEXUS_BASE_URL: api.url,
  NEXUS_API_KEY: KEY,
  NEXUS_TASK_FIXTURE_ECHO: "task-echo",
  ...more
});
const rejectsCode = async (p, code) => {
  let err;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  assert.ok(err, `expected ConnectorError ${code}, it answered`);
  assert.equal(err.name, "ConnectorError", String(err));
  assert.equal(err.code, code, err.message);
  assert.ok(!err.message.includes(KEY), "the key is in an error text");
  return err;
};

/** A stand-in on 127.0.0.1 port 0 that answers every request with one status and body, and keeps the calls. */
async function fixed(status, body) {
  const calls = [];
  const server = http.createServer((q, s) => {
    let raw = "";
    q.on("data", c => {
      raw += c;
    });
    q.on("end", () => {
      calls.push({ method: q.method, path: q.url, body: raw ? JSON.parse(raw) : null });
      s.writeHead(status, { "content-type": "application/json" });
      s.end(typeof body === "string" ? body : JSON.stringify(body));
    });
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    close: () =>
      new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      })
  };
}

test("the task variable of a step: NEXUS_TASK_ and the step name upper case, dashes to underscores", () => {
  assert.equal(taskVar("read-need"), "NEXUS_TASK_READ_NEED");
  assert.equal(taskVar("fixture-echo"), "NEXUS_TASK_FIXTURE_ECHO");
});

test("run() posts { input } to /api/public/v1/skills/tasks/<id>/execute with the key in api-key and answers { output, sample: false }", async () => {
  const before = api.calls.length;
  const r = await create({ env: envOf() }).run(req("fixture-echo"));
  assert.deepEqual(r, { output: { echo: "invented" }, sample: false });
  assert.deepEqual(api.calls.slice(before), [
    { method: "POST", path: "/api/public/v1/skills/tasks/task-echo/execute", body: { input: { text: "invented" } } }
  ]);
});

test("the stand-in answers 404 on the old addresses, with any header, and 401 on a real one without api-key", async () => {
  const headers = { "content-type": "application/json", authorization: `Bearer ${KEY}`, "api-key": KEY };
  const post = (p, h = headers) =>
    fetch(api.url + p, { method: "POST", headers: h, body: JSON.stringify({ input: { text: "invented" } }) });
  assert.equal((await post("/v1/tasks/task-echo/run")).status, 404);
  assert.equal((await post("/v1/tasks")).status, 404);
  assert.equal((await fetch(api.url + "/v1/tasks", { headers })).status, 404);
  assert.equal(
    (
      await post("/api/public/v1/skills/tasks/task-echo/execute", {
        "content-type": "application/json",
        authorization: `Bearer ${KEY}`
      })
    ).status,
    401
  );
  assert.equal((await post("/api/public/v1/skills/tasks/task-echo/execute")).status, 200);
});

test("a model named for the step goes in modelOverride { modelName, modelProvider }, the provider from the connector's settings", async () => {
  const before = api.calls.length;
  const r = await create({ env: envOf(), own: { model_provider: "ANTHROPIC" } }).run({
    ...req("fixture-echo"),
    model: "invented-model"
  });
  assert.deepEqual(r, { output: { echo: "invented" }, sample: false });
  assert.deepEqual(
    api.calls.slice(before).map(c => c.body),
    [{ input: { text: "invented" }, modelOverride: { modelName: "invented-model", modelProvider: "ANTHROPIC" } }]
  );
  const e = await rejectsCode(
    create({ env: envOf() }).run({ ...req("fixture-echo"), model: "invented-model" }),
    "invalid"
  );
  assert.match(e.message, /model_provider/);
  await rejectsCode(
    create({ env: envOf(), own: { model_provider: "anthropic" } }).run({
      ...req("fixture-echo"),
      model: "invented-model"
    }),
    "invalid"
  );
  assert.equal(api.calls.length, before + 1, "a model without a known provider makes no call");
});

test("an output sent as a JSON text is read as the object it holds", async () => {
  const r = await create({ env: envOf({ NEXUS_TASK_FIXTURE_ECHO: "task-text" }) }).run(req("fixture-echo"));
  assert.deepEqual(r, { output: { echo: "from a text" }, sample: false });
});

test("an output that is not an object is refused (the contract's output is a map)", async () => {
  await rejectsCode(
    create({ env: envOf({ NEXUS_TASK_FIXTURE_ECHO: "task-list" }) }).run(req("fixture-echo")),
    "refused"
  );
});

test("no key, no address or no task id for the step: not-connected, naming the variable and never a value", async () => {
  const e1 = await rejectsCode(create({ env: envOf({ NEXUS_API_KEY: "" }) }).run(req("fixture-echo")), "not-connected");
  assert.match(e1.message, /NEXUS_API_KEY/);
  const e2 = await rejectsCode(
    create({ env: envOf({ NEXUS_BASE_URL: " " }) }).run(req("fixture-echo")),
    "not-connected"
  );
  assert.match(e2.message, /NEXUS_BASE_URL/);
  const e3 = await rejectsCode(create({ env: envOf() }).run(req("read-need")), "not-connected");
  assert.match(e3.message, /NEXUS_TASK_READ_NEED/);
  assert.match(e3.message, /setup:nexus-ai/);
});

test("an input outside the contract's shape is invalid and makes no call", async () => {
  const before = api.calls.length;
  await rejectsCode(create({ env: envOf() }).run({ step: "Not A Step", input: {} }), "invalid");
  assert.equal(api.calls.length, before);
});

test("the service's answers map to the contract's error words", async () => {
  await rejectsCode(
    create({ env: envOf({ NEXUS_TASK_FIXTURE_ECHO: "task-unknown" }) }).run(req("fixture-echo")),
    "not-found"
  );
  for (const [status, code] of [
    [401, "refused"],
    [403, "refused"],
    [429, "rate-limited"],
    [500, "unavailable"],
    [400, "refused"]
  ]) {
    const s = await fixed(status, { error: { code: "invented", message: `echo of ${KEY}` } });
    try {
      await rejectsCode(create({ env: envOf({ NEXUS_BASE_URL: s.url }) }).run(req("fixture-echo")), code);
    } finally {
      await s.close();
    }
  }
  const s = await fixed(200, "not json");
  try {
    await rejectsCode(create({ env: envOf({ NEXUS_BASE_URL: s.url }) }).run(req("fixture-echo")), "refused");
  } finally {
    await s.close();
  }
  const gone = await fixed(200, {});
  const url = gone.url;
  await gone.close();
  await rejectsCode(create({ env: envOf({ NEXUS_BASE_URL: url }) }).run(req("fixture-echo")), "unavailable");
});

test("a refusal of the service carries its own message in the error, any long token masked", async () => {
  const s = await startTaskApiStub({
    keys: [KEY],
    tasks: {
      "task-bad": { generation: { jsonOutputSchema: { cases: { type: "array", items: { $ref: "#/$defs/case" } } } } }
    }
  });
  try {
    const e = await rejectsCode(
      create({ env: envOf({ NEXUS_BASE_URL: s.url, NEXUS_TASK_FIXTURE_ECHO: "task-bad" }) }).run(req("fixture-echo")),
      "refused"
    );
    assert.match(
      e.message,
      /^the task API answered the step fixture-echo with status 400: jsonOutputSchema references "#\/\$defs\/case", which does not resolve/
    );
  } finally {
    await s.close();
  }
  const token = "invented0token0abcdefghij0123456789";
  const j = await fixed(400, {
    success: false,
    error: { code: "BAD_REQUEST", message: `the key ${KEY} or ${token} is wrong` }
  });
  try {
    const e = await rejectsCode(create({ env: envOf({ NEXUS_BASE_URL: j.url }) }).run(req("fixture-echo")), "refused");
    assert.match(e.message, /with status 400: the key \S+ or \S+ is wrong$/);
    assert.ok(!e.message.includes(token));
  } finally {
    await j.close();
  }
  const t = await fixed(502, "<html>" + "x ".repeat(400) + "</html>");
  try {
    const e = await rejectsCode(
      create({ env: envOf({ NEXUS_BASE_URL: t.url }) }).run(req("fixture-echo")),
      "unavailable"
    );
    assert.equal(
      e.message,
      "the task API answered the step fixture-echo with status 502: <html>" + "x ".repeat(147).trimEnd()
    );
  } finally {
    await t.close();
  }
});

test("a wrong key is refused by the service: refused", async () => {
  const s = await fixed(401, { error: { code: "refused" } });
  try {
    await rejectsCode(create({ env: envOf({ NEXUS_BASE_URL: s.url }) }).run(req("fixture-echo")), "refused");
  } finally {
    await s.close();
  }
});

test("connect.test: no key is failed in words; a key the service takes is connected; a typed key wins over the environment's", async () => {
  const none = await create({ env: envOf({ NEXUS_API_KEY: "" }) }).connect.test({});
  assert.equal(none.state, "failed");
  assert.match(none.reason, /key/);
  assert.deepEqual(await create({ env: envOf() }).connect.test({}), { state: "connected" });
  const s = await fixed(401, { error: { code: "refused" } });
  try {
    const r = await create({ env: envOf({ NEXUS_BASE_URL: s.url }) }).connect.test({ key: "invented-typed-key" });
    assert.equal(r.state, "failed");
    assert.ok(!r.reason.includes("invented-typed-key"));
    assert.equal(s.calls.length, 1);
  } finally {
    await s.close();
  }
  const before = api.calls.length;
  await create({ env: envOf({ NEXUS_API_KEY: "" }) }).connect.test({ key: "invented-typed-key" });
  assert.equal(api.calls.length, before + 1, "the typed key was used");
  const gone = await fixed(200, {});
  const url = gone.url;
  await gone.close();
  const down = await create({ env: envOf({ NEXUS_BASE_URL: url }) }).connect.test({});
  assert.equal(down.state, "failed");
});

test("connect.test lists the tasks on GET /api/public/v1/skills/tasks?limit=1; a wrong key answers in plain words", async () => {
  const strict = await startTaskApiStub({ keys: [KEY] });
  try {
    assert.deepEqual(await create({ env: envOf({ NEXUS_BASE_URL: strict.url }) }).connect.test({}), {
      state: "connected"
    });
    assert.deepEqual(
      strict.calls.map(c => [c.method, c.path]),
      [["GET", "/api/public/v1/skills/tasks?limit=1"]]
    );
    const wrong = await create({ env: envOf({ NEXUS_BASE_URL: strict.url }) }).connect.test({
      key: "invented-wrong-key"
    });
    assert.deepEqual(wrong, {
      state: "failed",
      reason: "the task API refused the key: check that it is the organisation's key, whole"
    });
  } finally {
    await strict.close();
  }
  const nowhere = await fixed(404, { success: false });
  try {
    const r = await create({ env: envOf({ NEXUS_BASE_URL: nowhere.url }) }).connect.test({});
    assert.equal(r.state, "failed");
    assert.match(r.reason, /NEXUS_BASE_URL/);
  } finally {
    await nowhere.close();
  }
});

test("every contract test of the kind passes on connectors/ai-steps/nexus against the stand-in", async () => {
  const keep = { ...process.env };
  Object.assign(process.env, { NEXUS_BASE_URL: api.url, NEXUS_API_KEY: KEY, NEXUS_TASK_CONTRACT_TEST: "task-echo" });
  try {
    const results = await runContract("ai-steps", "nexus");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    assert.ok(results.some(r => r.test === "connect-window" && r.ok));
    assert.ok(results.some(r => r.test === "window-calls" && r.ok));
  } finally {
    for (const k of ["NEXUS_BASE_URL", "NEXUS_API_KEY", "NEXUS_TASK_CONTRACT_TEST"])
      if (k in keep) process.env[k] = keep[k];
      else delete process.env[k];
  }
});

/* ---- the Connect window ---- */
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
async function render(answer, state = { state: "not-connected", last4: "invented9xyz" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) });
    return { json: async () => answer };
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done = [];
  dom.window.ConnectKit.open(mod, {
    kind: "ai-steps",
    name: "nexus",
    state,
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}

test("the window draws through the kit only and names no route", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
});

test("the window shows a key box with the last 4 characters only, the Test button, the state line, and how tasks are made", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key").getAttribute("type"), "password");
  assert.equal(doc.querySelector(".ck-last4").textContent, "Kept key ends in 9xyz");
  assert.ok(!doc.body.innerHTML.includes("invented9xyz"));
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1);
  assert.equal(doc.querySelector(".ck-state").textContent, "Not connected yet");
  assert.match(doc.body.textContent, /pnpm run setup:nexus-ai/);
  assert.match(doc.querySelector("[data-ck-veil]").getAttribute("style"), /backdrop-filter:blur/);
});

test("Test posts the typed key to the connector's own test route and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  doc.querySelector(".ck-key").value = "invented-typed-key";
  doc.querySelector(".ck-test").click();
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(calls, [
    { url: "/api/v3/connections/ai-steps/nexus/test", method: "POST", body: { key: "invented-typed-key" } }
  ]);
  assert.equal(doc.querySelector(".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test shows the reason in words and answers nothing yet", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the service refused the key" });
  doc.querySelector(".ck-test").click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(
    doc.querySelector(".ck-state").textContent,
    "Not connected: the test failed: the service refused the key"
  );
  assert.deepEqual(done, []);
});

/* ---- the set-up command ---- */
function runNode(args, env) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, args, { cwd: ROOT, env: { PATH: process.env.PATH, ...env } });
    let out = "";
    p.stdout.on("data", c => {
      out += c;
    });
    p.stderr.on("data", c => {
      out += c;
    });
    p.on("close", code => resolve({ code, out }));
  });
}

test("planTasks: one task per step folder of ai-steps/, with its prompt, schemas and variable", () => {
  const plan = planTasks();
  assert.deepEqual(
    plan.map(t => t.step),
    STEP_FOLDERS
  );
  assert.equal(plan.length, 12);
  for (const t of plan) {
    assert.equal(t.name, `moonshine-${t.step}`);
    assert.equal(t.variable, taskVar(t.step));
    assert.ok(t.prompt.length > 0);
    if (t.missing.length) assert.deepEqual([t.inputSchema, t.outputSchema], [null, null]);
    else assert.ok(typeof t.inputSchema === "object" && typeof t.outputSchema === "object");
  }
});

/** The plan of the twelve folders with an invented schema where a folder has none yet (the folders' lane fills them). */
const readyPlan = () =>
  planTasks().map(t => ({
    ...t,
    inputSchema: t.inputSchema ?? { type: "object" },
    outputSchema: t.outputSchema ?? { type: "object" },
    missing: []
  }));

test("a step folder without its schemas stops the set-up in words before any call", async () => {
  const s = await fixed(201, { id: "task-never" });
  try {
    const plan = [
      ...readyPlan().slice(1),
      { ...readyPlan()[0], inputSchema: null, outputSchema: null, missing: ["input.schema.json", "output.schema.json"] }
    ];
    const e = await rejectsCode(
      makeTasks({
        env: { NEXUS_BASE_URL: s.url, NEXUS_API_KEY: KEY },
        plan,
        model: { modelName: "invented-model", modelProvider: "ANTHROPIC" }
      }),
      "invalid"
    );
    assert.match(e.message, new RegExp(`${plan.at(-1).folder} has no input.schema.json, output.schema.json`));
    assert.equal(s.calls.length, 0);
  } finally {
    await s.close();
  }
});

test("settingLines: one environment line per task and the ai_steps lines of the settings file", () => {
  const lines = settingLines([{ step: "read-need", variable: "NEXUS_TASK_READ_NEED", id: "task-a" }]);
  assert.ok(lines.includes("NEXUS_TASK_READ_NEED=task-a"));
  assert.ok(lines.includes("ai_steps:"));
  assert.ok(lines.includes("  read-need: { runner: nexus }"));
});

test("--dry-run lists one task per step folder, each body's field names and sizes, and the setting lines, and calls nothing", async () => {
  const before = api.calls.length;
  const r = await runNode(
    ["scripts/setup-nexus-ai.mjs", "--dry-run", "--model-name", "invented-model", "--model-provider", "KIMI"],
    { NEXUS_BASE_URL: api.url, NEXUS_API_KEY: KEY }
  );
  assert.equal(r.code, 0, r.out);
  for (const s of STEP_FOLDERS)
    assert.match(r.out, new RegExp(`^would make task moonshine-${s} from ai-steps/${s}/`, "m"));
  assert.equal(r.out.split("\n").filter(l => l.startsWith("would make task ")).length, STEP_FOLDERS.length);
  const bodies = r.out.split("\n").filter(l => l.startsWith("  body: "));
  assert.equal(bodies.length, STEP_FOLDERS.length);
  for (const b of bodies) {
    assert.deepEqual(
      b
        .slice(8)
        .split(", ")
        .filter(f => !/^\d/.test(f))
        .map(f => f.split(" (")[0]),
      [
        "name",
        "kind",
        "description",
        "modelName",
        "modelProvider",
        "prompt",
        "inputFormat",
        "outputFormat",
        "generation.jsonInputSchema",
        "generation.jsonOutputSchema"
      ]
    );
    assert.match(b, /modelName \(14 characters\)/);
  }
  const formats = r.out.split("\n").filter(l => l.startsWith("  formats: "));
  assert.equal(formats.length, STEP_FOLDERS.length);
  for (const l of formats)
    assert.match(
      l,
      /^ {2}formats: (rewritten|kept as written) \(references written out: \d+; lists rewritten: \d+; (simplified: (input|output|input and output)|not simplified); alternatives: input \d+ to \d+, output \d+ to \d+\)$/
    );
  assert.match(
    r.out,
    /^would make task moonshine-judge-profile .*\n.*\n {2}formats: rewritten \(references written out: 0; lists rewritten: 1; simplified: output; alternatives: input 2 to 2, output 26 to 0\)$/m
  );
  assert.match(
    r.out,
    /^would make task moonshine-read-search .*\n.*\n {2}formats: rewritten \(references written out: 2; lists rewritten: 0; not simplified; alternatives: input 0 to 0, output 0 to 0\)$/m
  );
  assert.match(
    r.out,
    /^would make task moonshine-write-keywords .*\n.*\n {2}formats: kept as written \(references written out: 0; lists rewritten: 0; not simplified; alternatives: input 0 to 0, output 8 to 8\)$/m
  );
  assert.match(
    r.out,
    /^would make task moonshine-read-need .*\n.*\n {2}formats: kept as written \(references written out: 0; lists rewritten: 0; not simplified; alternatives: input 0 to 0, output 0 to 0\)$/m
  );
  assert.doesNotMatch(r.out, /before the real run/);
  assert.match(r.out, /^NEXUS_TASK_READ_NEED=<the id made>$/m);
  assert.match(r.out, /^ {2}fit-application: \{ runner: nexus \}$/m);
  assert.ok(!r.out.includes(KEY), "the key is printed");
  assert.equal(api.calls.length, before);
  const r2 = await runNode(["connectors/ai-steps/nexus/setup.mjs", "--dry-run"], {});
  assert.equal(r2.code, 0, r2.out);
  assert.equal(r2.out.split("\n").filter(l => l.startsWith("would make task ")).length, STEP_FOLDERS.length);
  assert.match(r2.out, /modelName \(not set\)/);
  assert.match(r2.out, /^before the real run: the model of the tasks is not set/m);
});

const MODEL = { modelName: "invented-model", modelProvider: "ANTHROPIC" };

test("makeTasks posts one task per step to /api/public/v1/skills/tasks in the service's shape and answers their ids; a task already set is kept", async () => {
  const s = await startTaskApiStub({ keys: [KEY] });
  try {
    const made = await makeTasks({
      env: { NEXUS_BASE_URL: s.url, NEXUS_API_KEY: KEY, NEXUS_TASK_READ_NEED: "task-kept" },
      plan: readyPlan(),
      model: MODEL
    });
    assert.equal(made.length, 12);
    assert.deepEqual(
      made.find(t => t.step === "read-need"),
      { step: "read-need", variable: "NEXUS_TASK_READ_NEED", id: "task-kept", kept: true }
    );
    assert.equal(s.calls.length, 11);
    assert.ok(s.calls.every(c => c.method === "POST" && c.path === "/api/public/v1/skills/tasks"));
    assert.equal(s.created.length, 11, "the stand-in took every body");
    assert.deepEqual(
      made.filter(t => !t.kept).map(t => t.id),
      s.created.map(t => t.id)
    );
    const one = s.created.find(c => c.body.name === "moonshine-judge-profile").body;
    assert.deepEqual(Object.keys(one).sort(), [
      "description",
      "generation",
      "inputFormat",
      "kind",
      "modelName",
      "modelProvider",
      "name",
      "outputFormat",
      "prompt"
    ]);
    assert.deepEqual(
      [one.modelName, one.modelProvider, one.inputFormat, one.outputFormat, one.kind],
      ["invented-model", "ANTHROPIC", "json", "json", "GENERATIVE"]
    );
    assert.equal(one.prompt, promptText(readFileSync(path.join(ROOT, "ai-steps/judge-profile/prompt.md"), "utf8")));
    assert.ok(!("prompt" in one.generation));
    assert.deepEqual(
      one.generation.jsonInputSchema,
      readyPlan().find(t => t.step === "judge-profile").inputSchema.properties
    );
  } finally {
    await s.close();
  }
});

test("the stand-in takes the body of every one of the 12 step folders: no unresolved reference and no prefixItems", async () => {
  const s = await startTaskApiStub({ keys: [KEY] });
  try {
    const refused = [];
    for (const t of planTasks()) {
      assert.deepEqual(t.missing, [], `${t.folder} is not complete`);
      try {
        await makeTasks({ env: { NEXUS_BASE_URL: s.url, NEXUS_API_KEY: KEY }, plan: [t], model: MODEL });
      } catch (e) {
        refused.push(`${t.step}: ${e.message}`);
      }
    }
    assert.deepEqual(refused, []);
    assert.equal(s.created.length, 12);
    const names = (node, out = new Set()) => {
      if (Array.isArray(node)) node.forEach(n => names(n, out));
      else if (node && typeof node === "object")
        for (const [k, v] of Object.entries(node)) {
          if (k === "enum" || k === "const") continue;
          if (k === "properties" && v && typeof v === "object")
            for (const [p, f] of Object.entries(v)) {
              out.add(p);
              names(f, out);
            }
          else names(v, out);
        }
      return out;
    };
    for (const c of s.created) {
      const text = JSON.stringify(c.body.generation);
      assert.ok(
        !text.includes('"$ref"') && !text.includes('"prefixItems"'),
        `${c.body.name} still holds $ref or prefixItems`
      );
      const t = planTasks().find(p => `moonshine-${p.step}` === c.body.name);
      for (const [own, sent] of [
        [t.inputSchema, c.body.generation.jsonInputSchema],
        [t.outputSchema, c.body.generation.jsonOutputSchema]
      ]) {
        assert.ok(
          alternativesOf(sent) <= MAX_ALTERNATIVES,
          `${c.body.name} sends ${alternativesOf(sent)} alternatives`
        );
        const kept = names({ properties: sent });
        assert.deepEqual(
          [...names(own)].filter(n => !kept.has(n)),
          [],
          `${c.body.name} loses a property name`
        );
      }
    }
    const judge = s.created.find(c => c.body.name === "moonshine-judge-profile").body.generation.jsonOutputSchema;
    assert.ok(alternativesOf(judge) <= MAX_ALTERNATIVES);
  } finally {
    await s.close();
  }
});

test("writeOut: every reference is written out in full at any depth, its own fields kept beside it", () => {
  const schema = {
    type: "object",
    properties: {
      a: { $ref: "#/$defs/outer", description: "invented" },
      b: { type: "array", items: { $ref: "#/definitions/leaf" } }
    },
    $defs: {
      outer: { type: "object", properties: { inner: { type: "array", items: { $ref: "#/$defs/leaf2" } } } },
      leaf2: { type: "string" }
    },
    definitions: { leaf: { type: "number" } }
  };
  const w = writeOut(schema, "fixture-echo");
  assert.equal(w.refs, 3);
  assert.equal(w.lists, 0);
  assert.deepEqual(fieldMap(w.schema), {
    a: { type: "object", properties: { inner: { type: "array", items: { type: "string" } } }, description: "invented" },
    b: { type: "array", items: { type: "number" } }
  });
  assert.ok(!JSON.stringify(w.schema).includes("$ref"));
  assert.ok("$ref" in schema.properties.a, "the step's own schema is not changed");
});

test("writeOut: a format that refers to itself in a circle stops the set-up in a plain sentence naming the step", () => {
  const schema = {
    type: "object",
    properties: { a: { $ref: "#/$defs/x" } },
    $defs: {
      x: { type: "object", properties: { y: { $ref: "#/$defs/y" } } },
      y: { type: "array", items: { $ref: "#/$defs/x" } }
    }
  };
  assert.throws(
    () => writeOut(schema, "invented-step"),
    e =>
      e.name === "ConnectorError" &&
      e.code === "invalid" &&
      /the step invented-step/.test(e.message) &&
      /circle/.test(e.message)
  );
  assert.throws(
    () => writeOut({ properties: { a: { $ref: "#/$defs/none" } } }, "invented-step"),
    /the step invented-step .*#\/\$defs\/none/
  );
});

test("writeOut: a list written with prefixItems becomes items with anyOf of its forms, minItems and maxItems the count when closed", () => {
  const closed = writeOut(
    {
      properties: {
        l: { type: "array", prefixItems: [{ type: "integer" }, { type: "string" }, { type: "integer" }], items: false }
      }
    },
    "fixture-echo"
  );
  assert.equal(closed.lists, 1);
  assert.deepEqual(closed.schema.properties.l, {
    type: "array",
    items: { anyOf: [{ type: "integer" }, { type: "string" }] },
    minItems: 3,
    maxItems: 3
  });
  const same = writeOut(
    {
      properties: { l: { type: "array", prefixItems: [{ $ref: "#/$defs/n" }, { $ref: "#/$defs/n" }] } },
      $defs: { n: { type: "number" } }
    },
    "fixture-echo"
  );
  assert.deepEqual(same.schema.properties.l, { type: "array", items: { type: "number" } });
  assert.deepEqual([same.refs, same.lists], [2, 1]);
  const open = writeOut(
    { properties: { l: { type: "array", prefixItems: [{ type: "integer" }], items: { type: "string" } } } },
    "fixture-echo"
  );
  assert.deepEqual(open.schema.properties.l, {
    type: "array",
    items: { anyOf: [{ type: "integer" }, { type: "string" }] }
  });
});

test("simplify: past the limit, a group of alternative object forms becomes one object form holding every property, nested groups the same; within it the format is kept", () => {
  const mark = factor => ({
    oneOf: [
      {
        type: "object",
        additionalProperties: false,
        required: ["factor", "mark", "line"],
        properties: {
          factor: { const: factor },
          mark: { type: "integer", minimum: 0, maximum: 4 },
          line: { type: "string", minLength: 1 }
        }
      },
      {
        type: "object",
        additionalProperties: false,
        required: ["factor", "mark"],
        properties: { factor: { const: factor }, mark: { type: "null" }, note: { type: "string" } }
      }
    ]
  });
  const label = { anyOf: [{ type: "string" }, { type: "null" }] };
  const schema = {
    type: "object",
    properties: { marks: { type: "array", items: { anyOf: [mark("a"), mark("b"), mark("c"), mark("d")] } }, label }
  };
  const s = simplify(schema);
  assert.deepEqual(
    [s.before, s.after, s.simplified],
    [14, 2, true],
    "4 + 4 x 2 + 2 alternatives, then only the label's 2"
  );
  assert.deepEqual(s.schema.properties.marks.items, {
    type: "object",
    additionalProperties: false,
    required: ["factor", "mark"],
    properties: {
      factor: { type: "string", enum: ["a", "b", "c", "d"] },
      mark: { type: ["integer", "null"] },
      line: { type: "string", minLength: 1 },
      note: { type: "string" }
    }
  });
  assert.deepEqual(s.schema.properties.label, label, "a group of forms that are not objects is kept");
  assert.equal(schema.properties.marks.items.anyOf.length, 4, "the step's own schema is not changed");
  const small = simplify({ properties: { marks: { type: "array", items: mark("a") }, label } });
  assert.deepEqual([small.before, small.after, small.simplified], [4, 4, false]);
  assert.deepEqual(small.schema.properties.marks.items, mark("a"));
});

test("a step's schema with a nested object and an array reaches the stand-in as a flat map of fields, every level kept", async () => {
  const s = await startTaskApiStub({ keys: [KEY] });
  const inputSchema = {
    type: "object",
    required: ["person"],
    properties: {
      person: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string" }, place: { type: "object", properties: { city: { type: "string" } } } }
      },
      lines: {
        type: "array",
        items: { type: "object", properties: { text: { type: "string" }, kind: { enum: ["a", "b"] } } }
      }
    }
  };
  const outputSchema = { type: "object", properties: { scores: { type: "array", items: { type: "number" } } } };
  const plan = [
    {
      step: "fixture-echo",
      name: "moonshine-fixture-echo",
      variable: taskVar("fixture-echo"),
      folder: "ai-steps/fixture-echo/",
      prompt: "Invented prompt.",
      inputSchema,
      outputSchema,
      cases: 0,
      missing: []
    }
  ];
  try {
    const made = await makeTasks({ env: { NEXUS_BASE_URL: s.url, NEXUS_API_KEY: KEY }, plan, model: MODEL });
    assert.deepEqual(made, [
      { step: "fixture-echo", variable: "NEXUS_TASK_FIXTURE_ECHO", id: "task-made-1", kept: false }
    ]);
    const g = s.created[0].body.generation;
    assert.deepEqual(g.jsonInputSchema, inputSchema.properties);
    assert.deepEqual(g.jsonOutputSchema, outputSchema.properties);
    assert.deepEqual(g.jsonInputSchema.person.properties.place.properties.city, { type: "string" });
    assert.deepEqual(g.jsonInputSchema.lines.items.properties.kind, { enum: ["a", "b"] });
    assert.ok(!("type" in g.jsonInputSchema) && !("properties" in g.jsonInputSchema));
  } finally {
    await s.close();
  }
});

test("the model of the tasks: the two flags win over the settings file; a missing part or an unknown provider stops in words before any call", async () => {
  const settings = {
    connector_settings: { "ai-steps": { nexus: { model_name: "invented-from-file", model_provider: "OPEN_AI" } } }
  };
  assert.deepEqual(modelOf({ settings }), { modelName: "invented-from-file", modelProvider: "OPEN_AI" });
  assert.deepEqual(modelOf({ argv: ["--model-name", "invented-flag", "--model-provider=KIMI"], settings }), {
    modelName: "invented-flag",
    modelProvider: "KIMI"
  });
  assert.deepEqual(modelOf({}), { modelName: "", modelProvider: "" });
  const s = await startTaskApiStub({ keys: [KEY] });
  try {
    const env = { NEXUS_BASE_URL: s.url, NEXUS_API_KEY: KEY };
    const e = await rejectsCode(
      makeTasks({ env, plan: readyPlan(), model: { modelName: "invented-model", modelProvider: "" } }),
      "invalid"
    );
    assert.match(e.message, /--model-provider/);
    await rejectsCode(
      makeTasks({ env, plan: readyPlan(), model: { modelName: "invented-model", modelProvider: "anthropic" } }),
      "invalid"
    );
    assert.equal(s.calls.length, 0);
  } finally {
    await s.close();
  }
  const r = await runNode(["scripts/setup-nexus-ai.mjs"], { NEXUS_BASE_URL: api.url, NEXUS_API_KEY: KEY });
  assert.equal(r.code, 1);
  assert.match(r.out, /^set-up stopped: invalid: the model of the tasks is not set/m);
  assert.ok(!r.out.includes(KEY));
});

test("the set-up without a key stops in words before any call", async () => {
  const r = await runNode(["scripts/setup-nexus-ai.mjs"], { NEXUS_BASE_URL: api.url });
  assert.equal(r.code, 1);
  assert.match(r.out, /NEXUS_API_KEY/);
});

/* ---- the cases of a step on the stand-in ---- */
test("cases-on-stub runs pnpm run cases of a step on the Nexus runner against the stand-in: one line per case and a total", async () => {
  const r = await runNode(["connectors/ai-steps/nexus/cases-on-stub.mjs", "fixture-echo"], {});
  const lines = r.out.trim().split("\n");
  const caseLines = lines.filter(l => /^(pass|FAIL) {2}case /.test(l));
  assert.equal(caseLines.length, 3, r.out);
  assert.match(lines.at(-1), /^\d of 3 pass$/);
  assert.ok(
    caseLines.some(l => l.startsWith("pass  case a-sentence")),
    r.out
  );
});
