/* Tests of the Nexus sign-in (connectors/sign-in/nexus/): the kind's contract tests, the recorded edge headers
   (recorded/edge-headers.json, invented), the switch that says the copy runs behind the Nexus edge, start(), signIn(),
   personOf() and the Connect window rendered in jsdom with the kit. No server, no database, no outside call.
   Run: node --test connectors/sign-in/nexus/nexus.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.mjs";
import create, { BEHIND_EDGE_VAR, PASSWORD_REASON } from "./index.mjs";
import { el, fetchInto } from "../../../server/page-of.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const RECORDED = JSON.parse(readFileSync(path.join(HERE, "recorded/edge-headers.json"), "utf8")).cases;
const ON = { [BEHIND_EDGE_VAR]: "1" };

test("the kind's contract tests all pass on sign-in/nexus", async () => {
  const results = await runContract("sign-in", "nexus");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  assert.ok(
    results.some(r => r.test === "connect-window" && r.ok),
    "connect-window ran"
  );
});

for (const c of RECORDED) {
  test(`recorded edge headers, ${c.case}: ${c.person ? "the person" : "no person"}`, async () => {
    assert.deepEqual(await create({ env: ON }).sessionOf(c.headers), c.person);
  });
}

test("off the edge (the switch unset or not 1) the edge headers give nobody, and connect.test says why", async () => {
  const signedIn = RECORDED.find(c => c.person).headers;
  for (const env of [{}, { [BEHIND_EDGE_VAR]: "" }, { [BEHIND_EDGE_VAR]: "yes" }, { [BEHIND_EDGE_VAR]: "0" }]) {
    const c = create({ env });
    assert.equal(await c.sessionOf(signedIn), null, JSON.stringify(env));
    const t = await c.connect.test();
    assert.equal(t.state, "failed");
    assert.ok(t.reason != null);
    assert.ok(t.reason.includes(BEHIND_EDGE_VAR), t.reason);
  }
});

test("behind the edge connect.test answers connected; a key given is not needed and not kept", async () => {
  /** @type {{ test: (input?: import("../../../server/connectors/contracts/_shapes.mjs").ConnectTestInput) => Promise<import("../../../server/connectors/contracts/_shapes.mjs").ConnectTestOutput> }} */
  const connect = create({ env: ON }).connect;
  assert.deepEqual(await connect.test(), { state: "connected" });
  assert.deepEqual(await connect.test({ key: "invented-key-0000" }), { state: "connected" });
});

test("sessionOf without headers answers null", async () => {
  assert.equal(await create({ env: ON }).sessionOf(undefined), null);
  assert.equal(
    await create({ env: ON }).sessionOf({
      "x-vibe-auth-via": ["session"],
      "x-vibe-user-id": ["u"],
      "x-vibe-user-email": ["a@example.test"]
    }),
    null
  );
});

test("start: with the app's public address, a redirect to it and the page asked; else the form (which says where to sign in)", async () => {
  const env = { ...ON, APP_PUBLIC_URL: "https://moonshine.example.test/" };
  assert.deepEqual(await create({ env }).start({ returnTo: "/app/ui/index.html?x=1" }), {
    kind: "redirect",
    url: "https://moonshine.example.test/app/ui/index.html?x=1"
  });
  assert.deepEqual(
    await create({ env }).start({ returnTo: "//elsewhere.example.test/x" }),
    { kind: "redirect", url: "https://moonshine.example.test/" },
    "never another site"
  );
  assert.deepEqual(await create({ env: ON }).start({ returnTo: "/app/ui/index.html" }), { kind: "form" });
  assert.deepEqual(await create({ env: { ...ON, APP_PUBLIC_URL: "not an address" } }).start({ returnTo: "/" }), {
    kind: "form"
  });
});

test("signIn never checks a password here: ok false with the reason in words", async () => {
  /** @type {{ signIn: (input: { email: string, password: string }) => Promise<unknown> }} */
  const c = create({ env: ON });
  const r = await c.signIn({ email: "ines.vandaal@example.test", password: "invented-password" });
  assert.deepEqual(r, { ok: false, reason: PASSWORD_REASON });
});

test("personOf answers null: the session is the edge's, the app keeps none", async () => {
  /** @type {{ personOf: (input: { session: string }) => Promise<unknown> }} */
  const c = create({ env: ON });
  assert.equal(await c.personOf({ session: "user_invented_ysolde" }), null);
});

test("the label names the way in", () => {
  assert.match(create({ env: ON }).label, /Nexus/);
});

/* The Connect window, mounted by the kit in jsdom. */
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");

async function render(answer, state = { state: "not-connected" }) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls = [];
  dom.window.fetch = fetchInto(calls, () => answer);
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = await import(pathToFileURL(WIN).href);
  const done = [];
  dom.window.ConnectKit.open(mod, {
    kind: "sign-in",
    name: "nexus",
    state,
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const tick = () => new Promise(r => setTimeout(r, 20));

test("connect-window: the window draws through the kit, names no route, and asks for no key", async () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /innerHTML|fetch\(|keyBox/, "kit only, no key box");
  const { doc } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key"), null, "no key box");
  assert.equal(doc.querySelectorAll("button.ck-test").length, 1, "one main button");
  assert.match(el(doc, "[data-ck-veil]").getAttribute("style") ?? "", /backdrop-filter:blur\(6px\)/);
  assert.match(el(doc, ".ck-body").textContent, /Nexus/);
});

test("connect-window: Test calls the connector's own route and answers connected", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  el(doc, ".ck-test").click();
  await tick();
  assert.deepEqual(calls, [{ url: "/api/v3/connections/sign-in/nexus/test", method: "POST", body: {} }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("connect-window: a failed test shows the reason and answers failed with it", async () => {
  const reason = `the copy is not marked as behind the Nexus edge: set ${BEHIND_EDGE_VAR}=1`;
  const { doc, done } = await render({ state: "failed", reason });
  el(doc, ".ck-test").click();
  await tick();
  assert.equal(el(doc, ".ck-state").textContent, `Not connected: the test failed: ${reason}`);
  assert.deepEqual(done, [{ result: "failed", reason }]);
});

test("connect-window: the close button answers closed", async () => {
  const { doc, done } = await render({ state: "connected" }, { state: "connected" });
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
  assert.equal(doc.querySelector("[data-ck-veil]"), null, "the pop-up is gone");
});
