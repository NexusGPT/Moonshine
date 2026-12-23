/* Tests of the dry-run messaging connector (connectors/messaging/dry-run/): the kind's contract tests under a network
   guard that counts every socket opened (any host, 127.0.0.1 included: a dry run opens none), the four channels, the
   dry-run records, and its Connect window rendered in jsdom with the kit. Every address and text is invented test data.
   Run: node --test connectors/messaging/dry-run/dry-run.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { DRY_RUN_TEXT } from "../../../server/connectors/contracts/messaging.ts";
import { el } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
test("connectedWith: no dry-run invitation is ever accepted", async () => {
  assert.deepEqual(await (await create()).connectedWith({ to: "https://www.linkedin.com/in/inv-ines-vandaal" }), {
    connected: false
  });
});

test("repliedSince: nobody ever wrote back to a dry run", async () => {
  assert.deepEqual(
    await (await create()).repliedSince({
      channel: "email",
      to: "ines.vandaal@example.test",
      since: "2026-12-01T09:00:00.000Z"
    }),
    { replied: false }
  );
});

const create = async (deps = {}) =>
  (await import(pathToFileURL(path.join(HERE, "index.ts")).href)).default({
    settings: null,
    env: {},
    db: null,
    ...deps
  });

/** Counts every socket a test opens and every fetch it asks for, on any host; refuses them before any packet. */
function networkGuard() {
  const opened: string[] = [];
  const realConnect = net.Socket.prototype.connect,
    realFetch = globalThis.fetch;
  net.Socket.prototype.connect = function guarded(...args) {
    opened.push(`socket ${JSON.stringify(args[0])}`);
    process.nextTick(() =>
      this.destroy(Object.assign(new Error("the network guard refused a socket"), { code: "ECONNREFUSED" }))
    );
    return this;
  };
  globalThis.fetch = async url => {
    opened.push(`fetch ${String(url)}`);
    throw new Error("the network guard refused a fetch");
  };
  return {
    opened,
    restore: () => {
      net.Socket.prototype.connect = realConnect;
      globalThis.fetch = realFetch;
    }
  };
}

const CHANNELS = [
  { id: "network", label: "a network message" },
  { id: "invitation", label: "an invitation" },
  { id: "paid", label: "a paid message" },
  { id: "email", label: "an e-mail" }
];

test("the kind's contract tests all pass, connect-window included, and the network guard counts 0 sockets", async () => {
  const guard = networkGuard();
  let results;
  try {
    results = await runContract("messaging", "dry-run");
  } finally {
    guard.restore();
  }
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of ["loads", "send", "listThreads", "channels", "connect-test", "connect-window", "window-calls"]) {
    assert.ok(
      results.some(r => r.test === t && r.ok),
      `${t} ran and passed`
    );
  }
  assert.deepEqual(guard.opened, [], "sockets opened during the contract tests");
});

test("channels() answers the four channels with the page's ids and plain labels: a network message, an invitation, a paid message, an e-mail", async () => {
  const c = await create();
  assert.deepEqual(await c.channels({}), CHANNELS);
});

test("a send on each of the four channels answers dry-run, writes one dry-run record and opens no socket", async () => {
  const c = await create();
  const guard = networkGuard();
  const answers: { state: string; id: string }[] = [];
  try {
    for (const { id } of CHANNELS) {
      answers.push(
        await c.send({ channel: id, to: "ines.vandaal@example.test", text: `Invented ${id} for a dry-run test.` })
      );
    }
  } finally {
    guard.restore();
  }
  assert.deepEqual(guard.opened, []);
  assert.deepEqual(
    answers.map(a => a.state),
    ["dry-run", "dry-run", "dry-run", "dry-run"]
  );
  assert.equal(new Set(answers.map(a => a.id)).size, 4, "each send has its own id");
  const recs = c.records();
  assert.equal(recs.length, 4);
  assert.deepEqual(
    recs.map(r => r.channel),
    CHANNELS.map(x => x.id)
  );
  for (const [i, r] of recs.entries()) {
    assert.equal(r.id, answers[i].id);
    assert.equal(r.state, "dry-run");
    assert.equal(r.sent, false);
    assert.equal(r.to, "ines.vandaal@example.test");
    assert.equal(r.words, DRY_RUN_TEXT);
    assert.ok(!Number.isNaN(Date.parse(r.at)), `at: ${r.at}`);
  }
});

test("a paid message and an e-mail keep their subject in the record; a network message and an invitation have none", async () => {
  const c = await create();
  await c.send({
    channel: "paid",
    to: "lotte.brandsma@example.test",
    text: "Invented paid message.",
    subject: "An invented subject"
  });
  await c.send({
    channel: "network",
    to: "lotte.brandsma@example.test",
    text: "Invented message.",
    subject: "dropped"
  });
  assert.deepEqual(
    c.records().map(r => r.subject),
    ["An invented subject", null]
  );
});

test("real sending turned on in the environment still sends nothing: the answer is dry-run", async () => {
  const c = await create({ env: { APP_LIVE_SENDS: "on", MESSAGING_REAL_SENDING: "on" } });
  const a = await c.send({ channel: "email", to: "ines.vandaal@example.test", text: "Invented mail." });
  assert.equal(a.state, "dry-run");
});

test("a channel outside the four, an empty address or an empty text is refused with ConnectorError invalid and writes no record", async () => {
  const c = await create();
  for (const bad of [
    { channel: "fax", to: "ines.vandaal@example.test", text: "Invented." },
    { channel: "email", to: "  ", text: "Invented." },
    { channel: "email", to: "ines.vandaal@example.test", text: "" },
    null
  ]) {
    await assert.rejects(
      () => c.send(bad),
      e => e instanceof Error && "code" in e && e.name === "ConnectorError" && e.code === "invalid",
      JSON.stringify(bad)
    );
  }
  assert.deepEqual(c.records(), []);
});

test("listThreads() answers no conversation: a dry run sends nothing, so nothing comes back", async () => {
  const c = await create();
  await c.send({ channel: "network", to: "ines.vandaal@example.test", text: "Invented." });
  assert.deepEqual(await c.listThreads({}), { threads: [] });
});

test("connect.test() needs no key: connected, with a key typed or not", async () => {
  const c = await create();
  assert.deepEqual(await c.connect.test({}), { state: "connected" });
  assert.deepEqual(await c.connect.test({ key: "invented-not-a-key" }), { state: "connected" });
  assert.match(c.label, /dry run/i);
});

test("two connectors keep their own records; the records are copies", async () => {
  const a = await create(),
    b = await create();
  await a.send({ channel: "network", to: "ines.vandaal@example.test", text: "Invented." });
  assert.equal(b.records().length, 0);
  a.records()[0].text = "changed";
  assert.equal(a.records()[0].text, "Invented.");
});

/* ---- the Connect window ---- */

async function render(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: RequestInfo | URL; body: unknown }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(answer);
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "messaging",
    name: "dry-run",
    state: { state: "not-connected" },
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const tick = () => new Promise(r => setTimeout(r, 20));

test("the window is under 30 lines, names no route and draws through the kit (no global document, no HTML)", () => {
  const src = readFileSync(WIN, "utf8");
  assert.ok(src.trimEnd().split("\n").length < 30, `${src.trimEnd().split("\n").length} lines`);
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /(^|[^.\w])document\.|innerHTML|fetch\(/);
});

test("the window says no key is needed and nothing leaves; it shows no key box; the page behind is darkened and blurred", async () => {
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key"), null, "a dry run needs no key");
  assert.match(el(doc, ".ck-body").textContent, /No key is needed/);
  assert.match(el(doc, ".ck-body").textContent, /nothing leaves/);
  assert.equal(doc.querySelectorAll(".ck-test").length, 1, "one main button");
  assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur\(6px\)/);
});

test("Test calls the connector's own route and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  el(doc, ".ck-test").click();
  await tick();
  assert.deepEqual(calls, [{ url: "/api/v3/connections/messaging/dry-run/test", body: {} }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("a failed test answers failed with the reason, shown in words", async () => {
  const { doc, done } = await render({ state: "failed", reason: "an invented reason" });
  el(doc, ".ck-test").click();
  await tick();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the test failed: an invented reason");
  assert.deepEqual(done, [{ result: "failed", reason: "an invented reason" }]);
});

test("closing the window answers closed", async () => {
  const { doc, done } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
});
