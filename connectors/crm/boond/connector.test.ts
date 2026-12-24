/* The example CRM connector (index.mjs) on its hand-written recorded replies (lib/connector/recorded/, invented data
   in the CRM tool's shape) and on a stand-in of the Nexus tool route on 127.0.0.1 (port 0). No call leaves this
   machine: fetch is stubbed to refuse anything but 127.0.0.1. Every id, key, name and address here is invented.
   Run: node --test connectors/crm/boond/connector.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import create from "./index.ts";
import contract from "../../../server/connectors/contracts/crm.ts";
import { guardExecute } from "./lib/connector/guard.ts";
import { recordedExecute } from "./lib/connector/recorded.ts";
import { LIST_CALLS, DETAIL_CALLS } from "./lib/connector/copy-calls.ts";
import { LISTS } from "../../../server/app/crm-copy/lists.ts";
import { portOf } from "../../../server/port-of.ts";

const FOLDER_WORD = path.basename(path.dirname(fileURLToPath(import.meta.url)));
const F = contract.functions;
const realFetch = globalThis.fetch;
const outside: string[] = [];

before(() => {
  globalThis.fetch = (url, init) => {
    if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(String(url))) {
      outside.push(String(url));
      throw new Error("no call leaves this machine");
    }
    return realFetch(url, init);
  };
});
after(() => {
  globalThis.fetch = realFetch;
  assert.deepEqual(outside, [], "no outside call was made");
});

const codeOf = async p => {
  try {
    await p;
    return "answered";
  } catch (e) {
    return e?.code ?? String(e);
  }
};

test("recorded mode (no tool ids in the environment): the five functions answer the contract's shapes", async () => {
  const c = await create({ env: {} });
  const open = await c.listNeeds({ state: "open" });
  assert.ok(F.listNeeds.output.safeParse(open).success, JSON.stringify(open));
  assert.ok(open.items.length >= 2 && open.items.every(n => n.state === "open"), "open needs only");
  const all = await c.listNeeds({ state: "all" });
  assert.ok(all.items.length > open.items.length, "state all adds the won and lost needs");
  assert.ok(all.items.some(n => n.state === "won") && all.items.some(n => n.state === "lost"));
  assert.equal(all.next, null);
  const need = await c.getNeed({ id: open.items[0].id });
  assert.ok(F.getNeed.output.safeParse(need).success, JSON.stringify(need));
  assert.ok(need.description, "the detail read carries the description");
  assert.ok(need.client && need.client.name, "a need names its client");

  const people = await c.listPeople({});
  assert.ok(F.listPeople.output.safeParse(people).success, JSON.stringify(people));
  assert.ok(people.items.length >= 3);
  assert.ok(
    people.items.every(p => p.email === null),
    "a list line never holds an e-mail"
  );
  const person = await c.getPerson({ id: people.items[0].id });
  assert.ok(F.getPerson.output.safeParse(person).success, JSON.stringify(person));
  assert.ok(person.email != null);
  assert.match(person.email, /@example\.test$/);
  assert.ok(person.positions.length >= 1 && person.history.length >= 1, "detail: positions and history");

  const clients = await c.listClients({});
  assert.ok(F.listClients.output.safeParse(clients).success, JSON.stringify(clients));
  assert.ok(clients.items.some(x => x.own) && clients.items.some(x => !x.own), "own: a client, not a prospect");
});

test("listPeople's query filters by name; an unknown id throws not-found; a bad cursor throws invalid", async () => {
  const c = await create({ env: {} });
  const all = (await c.listPeople({})).items;
  assert.ok(all[1].name);
  const last = all[1].name.split(" ").slice(1).join(" ");
  const hit = await c.listPeople({ query: last });
  assert.deepEqual(
    hit.items.map(p => p.name),
    [all[1].name]
  );
  assert.equal(await codeOf(c.getNeed({ id: "no-such-need" })), "not-found");
  assert.equal(await codeOf(c.getPerson({ id: "no-such-person" })), "not-found");
  assert.equal(await codeOf(c.getPerson({ id: "candidate:999999" })), "not-found");
  assert.equal(await codeOf(c.listNeeds({ state: "all", after: "not-a-page" })), "invalid");
});

test("no answer carries a gender, a birth date or an age, though the recorded replies hold a civility", async () => {
  const c = await create({ env: {} });
  const p = await c.getPerson({ id: (await c.listPeople({})).items[0].id });
  assert.doesNotMatch(JSON.stringify(p), /civility|birth|gender|"age"/i);
});

test("connect.test without the tool ids: failed, with a reason naming the variables (never a value)", async () => {
  const c = await create({ env: {} });
  const r = await c.connect.test({});
  assert.equal(r.state, "failed");
  assert.ok(r.reason != null);
  assert.match(r.reason, /CRM_TOOL_ID/);
  assert.match(r.reason, /CRM_CREDENTIAL_ID/);
});

const TOOL_SET = { CRM_TOOL_ID: "tool-invented-7", CRM_CREDENTIAL_ID: "cred-invented-9" };

test("connect.needsKey: it waits while a setting of the tool or the Nexus key is missing, and asks nobody", async () => {
  const waits = async (given: Parameters<typeof create>[0]) => {
    const { connect } = create(given);
    assert.ok("needsKey" in connect, "the connector says whether it waits");
    return connect.needsKey();
  };
  const key = "invented-key-0000";
  assert.equal(await waits({ env: {} }), true, "nothing is set");
  assert.equal(await waits({ env: { CRM_TOOL_ID: "tool-invented-7", CRM_RELAY_API_KEY: key } }), true, "one id of two");
  assert.equal(await waits({ env: {}, key }), true, "a typed key does not replace the ids");
  assert.equal(await waits({ env: TOOL_SET }), true, "the ids and no key");
  assert.equal(await waits({ env: { ...TOOL_SET, CRM_RELAY_API_KEY: key } }), false, "the key of the environment");
  assert.equal(await waits({ env: TOOL_SET, key }), false, "the key typed on Connections");
  const dir = mkdtempSync(path.join(tmpdir(), "crm-key-"));
  try {
    const file = path.join(dir, "key");
    const env = { ...TOOL_SET, CRM_RELAY_KEY_FILE: file };
    assert.equal(await waits({ env }), true, "the file of the key is not there");
    writeFileSync(file, `${key}\n`);
    assert.equal(await waits({ env }), false, "the key in its file");
  } finally {
    rmSync(dir, { recursive: true });
  }
  assert.deepEqual(outside, [], "no call was made");
});

test("the label says CRM and never the product's name", async () => {
  const c = await create({ env: {} });
  assert.match(c.label, /CRM/);
  assert.ok(!c.label.toLowerCase().includes(FOLDER_WORD.toLowerCase()));
});

test("the writes switch: off by default, a write action is refused before any call; on, it passes; a send is always refused", async () => {
  const calls: string[] = [];
  const inner = async (action, input) => {
    calls.push(action);
    return { data: { id: "1" } };
  };
  const off = guardExecute(inner, { writes: false });
  assert.equal(await codeOf(off("createAction", {})), "refused");
  assert.equal(await codeOf(off("deleteAction", { id: "1" })), "refused");
  assert.equal(await codeOf(off("updateCandidate", { id: "1" })), "refused");
  assert.deepEqual(calls, [], "no call while writes are off");
  await off("searchCandidates", {});
  assert.deepEqual(calls, ["searchCandidates"], "reads pass");
  const on = guardExecute(inner, { writes: true });
  await on("createAction", {});
  assert.deepEqual(calls, ["searchCandidates", "createAction"]);
  assert.equal(await codeOf(on("sendEmail", {})), "refused");
  assert.deepEqual(calls, ["searchCandidates", "createAction"], "a send never reaches the tool");
  const c = await create({ env: {} });
  assert.equal(c.writes, false, "the connector's switch is off by default");
  assert.equal((await create({ env: { CRM_WRITES: "1" } })).writes, true);
});

test("the recorded replies answer like the tool: an unknown id throws not-found, a write is never recorded", async () => {
  assert.equal(await codeOf(recordedExecute("getCandidateInformation", { id: "999999" })), "not-found");
  assert.equal(await codeOf(recordedExecute("createAction", {})), "refused");
  assert.equal(await codeOf(recordedExecute("searchUnknownThings", {})), "refused");
});

/* A stand-in of the Nexus tool route (POST /api/public/v1/tools/<tool id>/execute) on 127.0.0.1, port 0. It answers
   the recorded replies in the Nexus envelope, or `status` with an error body when set. */
async function standIn() {
  const seen: {
    method: string | undefined;
    url: string | undefined;
    key: string | string[] | undefined;
    body: { credentialId?: string };
  }[] = [];
  let status = 200;
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const parsed = JSON.parse(body || "{}");
    seen.push({ method: req.method, url: req.url, key: req.headers["api-key"], body: parsed });
    res.setHeader("content-type", "application/json");
    if (status !== 200) {
      res.statusCode = status;
      res.end(JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "invented refusal" } }));
      return;
    }
    try {
      const result = await recordedExecute(parsed.action, parsed.input);
      res.end(JSON.stringify({ success: true, data: { success: true, result } }));
    } catch (e) {
      res.statusCode = 502;
      res.end(
        JSON.stringify({
          success: false,
          error: {
            code: "EXTERNAL_TOOL_EXECUTION_FAILED",
            message:
              e.code === "not-found" ? "Tool endpoint responded with HTTP 404" : "Tool endpoint responded with HTTP 500"
          }
        })
      );
    }
  });
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  return {
    seen,
    server,
    base: `http://127.0.0.1:${portOf(server)}`,
    setStatus: s => {
      status = s;
    }
  };
}

test("live mode: the tool id and the credential id come from the environment, the key goes in the header, reads answer the contract", async () => {
  const s = await standIn();
  try {
    const env = {
      CRM_TOOL_ID: "tool-invented-7",
      CRM_CREDENTIAL_ID: "cred-invented-9",
      CRM_RELAY_BASE_URL: s.base,
      CRM_RELAY_API_KEY: "invented-key-0000"
    };
    const c = await create({ env });
    const needs = await c.listNeeds({ state: "all" });
    assert.ok(F.listNeeds.output.safeParse(needs).success);
    assert.ok(needs.items.length >= 3);
    assert.ok(s.seen.length >= 1);
    for (const r of s.seen) {
      assert.equal(r.method, "POST");
      assert.equal(r.url, "/api/public/v1/tools/tool-invented-7/execute");
      assert.equal(r.key, "invented-key-0000");
      assert.equal(r.body.credentialId, "cred-invented-9");
    }
    assert.equal(await codeOf(c.getPerson({ id: "candidate:999999" })), "not-found");
    assert.deepEqual(await c.connect.test({}), { state: "connected" });
    /* the server makes the connector with the key typed on Connections: its reads go with that key */
    await create({ env, key: "invented-kept-key-2222" }).listClients({});
    assert.equal(s.seen[s.seen.length - 1].key, "invented-kept-key-2222");
    s.setStatus(401);
    const failed = await c.connect.test({ key: "invented-typed-key-1111" });
    assert.equal(failed.state, "failed");
    assert.ok(failed.reason && !failed.reason.includes("invented-typed-key-1111"), "the reason never holds the key");
    assert.equal(
      s.seen[s.seen.length - 1].key,
      "invented-typed-key-1111",
      "a typed key wins over the environment's copy"
    );
    assert.equal(await codeOf(c.listClients({})), "unavailable");
  } finally {
    s.server.close();
  }
});

test("while it waits for its key only, the window's test still tries the typed key on the tool", async () => {
  const s = await standIn();
  try {
    const c = create({ env: { ...TOOL_SET, CRM_RELAY_BASE_URL: s.base } });
    assert.deepEqual(await c.connect.test({ key: "invented-typed-key-1111" }), { state: "connected" });
    assert.deepEqual(
      s.seen.map(r => r.key),
      ["invented-typed-key-1111"]
    );
  } finally {
    s.server.close();
  }
});

test("live mode with writes off: no write action reaches the stand-in", async () => {
  const s = await standIn();
  try {
    const env = {
      CRM_TOOL_ID: "tool-invented-7",
      CRM_CREDENTIAL_ID: "cred-invented-9",
      CRM_RELAY_BASE_URL: s.base,
      CRM_RELAY_API_KEY: "invented-key-0000"
    };
    const c = await create({ env });
    assert.equal(await codeOf(c.execute("createAction", { data: {} })), "refused");
    assert.deepEqual(s.seen, []);
  } finally {
    s.server.close();
  }
});

test("the copy's calls live in the connector and match the core's copy lists", () => {
  assert.deepEqual(
    LIST_CALLS.map(l => [l.object, l.action, l.size]),
    LISTS.map(l => [l.object, l.action, l.size])
  );
  assert.deepEqual(Object.keys(DETAIL_CALLS).sort(), ["company", "opportunity", "person"]);
  assert.deepEqual(DETAIL_CALLS.person("resource"), ["getResourceInformation", "getResourceTechnicalData"]);
  assert.deepEqual(DETAIL_CALLS.person("candidate"), ["getCandidateInformation", "getCandidateTechnicalData"]);
});
