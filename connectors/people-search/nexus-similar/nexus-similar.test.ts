// node --test connectors/people-search/nexus-similar/nexus-similar.test.ts : the people-search connector "nexus-similar".
// Invented data only: every person, handle, id and key here is invented (names from sample/invented-names.json).
// Nothing leaves this machine: the recorded replies are answered in the process, the live path talks to a stand-in
// on 127.0.0.1 that listens on port 0.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import create, { TOOL_VAR, CREDENTIAL_VAR, inputOfSearch } from "./index.ts";
import { replay, REPLIES } from "./lib/recorded.ts";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { portOf } from "../../../server/port-of.ts";
import { el, input } from "../../../server/page-of.ts";

const KEY = "invented-nexus-key-0042";
const quiet = async fn => {
  const e = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = e;
  }
};

test("the kind's contract tests pass on the recorded replies, page-text included: a page text it never named is refused, never read as page 1", async () => {
  const results = await quiet(() => runContract("people-search", "nexus-similar"));
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.ok(results.some(r => r.test === "page-text"));
});

test("recorded replies: with no tool ids set, search, getProfile, similar and cost answer from the invented replies", async () => {
  const c = create({ env: {} });
  assert.equal(typeof c.label, "string");
  const s = await c.search({ sections: {}, keywords: "planner" });
  assert.ok(s.people.length >= 2, "people for planner");
  assert.ok(s.people.every(p => p.id && p.name && Array.isArray(p.positions)));
  const names = JSON.parse(
    readFileSync(new URL("../../../sample/invented-names.json", import.meta.url), "utf8")
  ).people;
  for (const p of s.people) assert.ok(names.includes(p.name), `${p.name} is an invented name`);
  const one = await c.getProfile({ id: s.people[0].id });
  assert.equal(one.id, s.people[0].id);
  assert.ok(
    one.positions.length >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(String(one.positions[0].from)),
    JSON.stringify(one.positions)
  );
  assert.ok(one.education.length >= 1 && one.skills.length >= 1 && one.languages.length >= 1);
  assert.ok(!/picture|\.jpg/i.test(JSON.stringify(one)), "no picture leaves the connector");
  const sim = await c.similar({ id: s.people[0].id });
  assert.ok(sim.people.length >= 1 && sim.people.every(p => p.id !== s.people[0].id));
  assert.deepEqual(await c.cost({ action: "similar" }), { amount: 1, unit: "credits" });
  await assert.rejects(c.getProfile({ id: "no-such-profile" }), { code: "not-found" });
  await assert.rejects(c.similar({ id: "no-such-profile" }), { code: "not-found" });
});

test("connect.test with no tool ids: failed, with a reason that names the settings and no value", async () => {
  const r = await create({ env: {} }).connect.test({});
  assert.equal(r.state, "failed");
  assert.ok(r.reason.includes(TOOL_VAR) && r.reason.includes(CREDENTIAL_VAR), r.reason);
  const half = create({ env: { [TOOL_VAR]: "tool-invented-1" } });
  const h = await half.connect.test({});
  assert.equal(h.state, "failed");
  assert.ok(h.reason.includes(CREDENTIAL_VAR) && !h.reason.includes("tool-invented-1"), h.reason);
  await assert.rejects(half.search({ sections: {}, keywords: "planner" }), { code: "not-connected" });
});

test("connect.needsKey: it waits until the tool, its sign-in, the key and the address are all set, and asks nobody", async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("no call leaves this machine");
  };
  try {
    const waits = async (given: Parameters<typeof create>[0]) => {
      const { connect } = create(given);
      assert.ok("needsKey" in connect, "the connector says whether it waits");
      return connect.needsKey();
    };
    const ids = { [TOOL_VAR]: "tool-invented-1", [CREDENTIAL_VAR]: "cred-invented-1" };
    const base = { CRM_RELAY_BASE_URL: "http://127.0.0.1:9" };
    const key = { CRM_RELAY_API_KEY: KEY };
    assert.equal(await waits({ env: {} }), true, "nothing is set");
    assert.equal(await waits({ env: { [TOOL_VAR]: "tool-invented-1", ...base, ...key } }), true, "one id of two");
    assert.equal(await waits({ env: { ...ids, ...base } }), true, "both ids and no key");
    assert.equal(await waits({ env: { ...ids, ...key } }), true, "no address");
    assert.equal(await waits({ env: { ...ids, ...base, ...key } }), false, "everything is set");
    let typed = "";
    const c = create({ env: { ...ids, ...base }, typedKey: () => typed });
    assert.ok("needsKey" in c.connect);
    assert.equal(await c.connect.needsKey(), true, "no key typed yet");
    typed = "invented-typed-key-7777";
    assert.equal(await c.connect.needsKey(), false, "a key typed after the start is seen at the next question");
    assert.equal(calls, 0, "no call was made");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("search input: the seven sections, the keywords and the page become the tool's input; an unknown section is invalid", async () => {
  assert.deepEqual(
    inputOfSearch({
      sections: {
        ind: ["Construction"],
        func: ["Engineering"],
        level: ["Senior"],
        csize: ["11-50 employees"],
        ctype: ["Privately held"],
        loc: ["Belgium"],
        lang: ["Dutch"]
      },
      keywords: "planner",
      page: 3
    }),
    {
      keyword: "planner",
      industries: ["Construction"],
      functions: ["Engineering"],
      seniorities: ["Senior"],
      companySizes: ["11-50 employees"],
      companyTypes: ["Privately held"],
      locations: ["Belgium"],
      languages: ["Dutch"],
      start: 50
    }
  );
  assert.deepEqual(inputOfSearch({ sections: {} }), { start: 0 });
  await assert.rejects(create({ env: {} }).search({ sections: { age: ["30"] } }), { code: "invalid" });
});

test("replay: an action and input with no recorded reply answers the tool's own not-found refusal", () => {
  assert.ok(REPLIES.length >= 4);
  const r = replay({ action: "Get_Full_Profile", input: { urn: "nobody" } });
  assert.equal(r.success, false);
  assert.equal(r.statusCode, 404);
});

/* The stand-in of the Nexus tool route on 127.0.0.1: answers from the recorded replies, or the status `fail` asks for. */
async function standIn(fail: number | string | null = null) {
  const seen: { url: string | undefined; key: string | string[] | undefined; body: unknown }[] = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", d => {
      body += d;
    });
    req.on("end", () => {
      const b = JSON.parse(body || "{}");
      seen.push({ url: req.url, key: req.headers["api-key"], body: b });
      const send = (status, obj) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (fail === "nexus-401")
        return send(401, { success: false, error: { code: "UNAUTHORIZED", message: "invalid api key" } });
      if (fail)
        return send(502, {
          success: false,
          error: { code: "EXTERNAL_TOOL_EXECUTION_FAILED", message: `Tool endpoint responded with HTTP ${fail}` }
        });
      send(200, {
        success: true,
        data: { success: true, toolId: "tool-invented-1", action: b.action, result: replay(b) }
      });
    });
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  const env = {
    [TOOL_VAR]: "tool-invented-1",
    [CREDENTIAL_VAR]: "cred-invented-1",
    CRM_RELAY_BASE_URL: `http://127.0.0.1:${portOf(server)}`,
    CRM_RELAY_API_KEY: KEY
  };
  return { seen, env, close: () => new Promise(ok => server.close(ok)) };
}

test("live path, against a stand-in on 127.0.0.1: the tool route, the ids and the key of the environment; the same answers", async () => {
  const s = await standIn();
  try {
    const c = create({ env: s.env });
    const found = await c.search({ sections: {}, keywords: "planner" });
    assert.ok(found.people.length >= 2);
    assert.equal(s.seen[0].url, "/api/public/v1/tools/tool-invented-1/execute");
    assert.equal(s.seen[0].key, KEY);
    assert.deepEqual(s.seen[0].body, {
      action: "Search_People",
      input: { keyword: "planner", start: 0 },
      credentialId: "cred-invented-1"
    });
    const p = await c.getProfile({ id: found.people[0].id });
    assert.equal(p.name, found.people[0].name);
    assert.deepEqual(await c.connect.test({}), { state: "connected" });
    await assert.rejects(c.getProfile({ id: "no-such-profile" }), { code: "not-found" });
  } finally {
    await s.close();
  }
});

test("live path: a key typed in the Connect window wins over the environment's", async () => {
  const s = await standIn();
  try {
    assert.deepEqual(await create({ env: s.env }).connect.test({ key: "invented-typed-key-7777" }), {
      state: "connected"
    });
    /* the server makes the connector again with the key that passed */
    await create({ env: s.env, key: "invented-typed-key-7777" }).search({ sections: {}, keywords: "planner" });
    assert.equal(s.seen[s.seen.length - 1].key, "invented-typed-key-7777");
  } finally {
    await s.close();
  }
});

test("live path: the tool's 402, 429, 503 and Nexus's 401 become refused, rate-limited, unavailable, refused; connect.test says why", async () => {
  const failures: [number | string, string][] = [
    [402, "refused"],
    [429, "rate-limited"],
    [503, "unavailable"],
    ["nexus-401", "refused"]
  ];
  for (const [fail, code] of failures) {
    const s = await standIn(fail);
    try {
      const c = create({ env: s.env });
      await quiet(() =>
        assert.rejects(
          c.search({ sections: {}, keywords: "planner" }),
          e => e instanceof Error && "code" in e && e.code === code,
          String(fail)
        )
      );
      const t = await quiet(() => c.connect.test({}));
      assert.equal(t.state, "failed", String(fail));
      assert.ok(t.reason && !t.reason.includes(KEY), t.reason);
    } finally {
      await s.close();
    }
  }
});

/* The Connect window, in a jsdom page with the kit; the server's answer to "test" is stubbed. */
async function openWindow(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", url: "http://127.0.0.1/" });
  dom.window.eval(readFileSync(new URL("../../../public/app/_kit/connect-kit.js", import.meta.url), "utf8"));
  const calls: { url: RequestInfo | URL; body: unknown }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(answer);
  };
  const prev = globalThis.document;
  globalThis.document = dom.window.document;
  const mod = await import("./connect-window.js");
  const answers: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "people-search",
    name: "nexus-similar",
    state: { state: "not-connected", last4: null },
    brand: {},
    done: a => answers.push(a)
  });
  globalThis.document = prev;
  return { dom, calls, answers };
}
const tick = () => new Promise(ok => setTimeout(ok, 0));

test("connect window: Test with a key answers connected", async () => {
  const w = await openWindow({ state: "connected" });
  const d = w.dom.window.document;
  assert.ok(d.querySelector("[data-ck-veil]"), "the pop-up darkens the page behind it");
  input(d, ".ck-key").value = "invented-typed-key-7777";
  el(d, ".ck-test").click();
  await tick();
  await tick();
  assert.deepEqual(w.calls, [
    { url: "/api/v3/connections/people-search/nexus-similar/test", body: { key: "invented-typed-key-7777" } }
  ]);
  assert.deepEqual(w.answers, [{ result: "connected" }]);
});

test("connect window: a failed test answers failed with the reason; the close button answers closed", async () => {
  const w = await openWindow({ state: "failed", reason: "the key was refused" });
  const d = w.dom.window.document;
  el(d, ".ck-test").click();
  await tick();
  await tick();
  assert.deepEqual(w.answers, [{ result: "failed", reason: "the key was refused" }]);
  assert.match(el(d, ".ck-state").textContent, /the key was refused/);
  const v = await openWindow({ state: "connected" });
  el(v.dom.window.document, ".ck-close").click();
  assert.deepEqual(v.answers, [{ result: "closed" }]);
});
