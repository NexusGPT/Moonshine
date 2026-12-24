/* The "off" e-mail connector: the kind's contract tests (send() answers not-connected), no connection, and its Connect window.
   Run: node --test connectors/email/off/off.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import off from "./index.ts";
import { mountWindow } from "../../typing-suggestions/window-harness.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

test("off: every contract test passes but send(), which answers not-connected as the contract says of off", async () => {
  const results = await runContract("email", "off");
  assert.deepEqual(
    results.filter(r => !r.ok && r.test !== "send").map(r => `${r.test}: ${r.detail}`),
    []
  );
  const send = results.find(r => r.test === "send");
  assert.ok(send);
  assert.match(send.detail, /^send\(\) answered not-connected:/);
  for (const t of ["loads", "connect-test", "connect-window", "window-calls"])
    assert.ok(
      results.some(r => r.test === t && r.ok),
      `${t} ran and passed`
    );
});

test("off: send() opens no connection and throws not-connected", async () => {
  const real = net.connect;
  let calls = 0;
  net.connect = () => {
    calls++;
    throw new Error("no connection");
  };
  try {
    await assert.rejects(off.send({ to: "ines.vandaal@example.test", subject: "S", text: "T" }), {
      code: "not-connected"
    });
    assert.deepEqual(await off.connect.test({}), { state: "connected" });
  } finally {
    net.connect = real;
  }
  assert.equal(calls, 0);
});

test("off: the Connect window asks for no key and answers connected after its test", async () => {
  const w = await mountWindow(path.join(here, "connect-window.js"), {
    kind: "email",
    name: "off",
    state: { state: "connected" },
    answers: { test: { state: "connected" } }
  });
  assert.match(w.text(), /sends no email/);
  assert.equal(w.keyBoxes, 0);
  await w.pressTest();
  assert.deepEqual(w.done, [{ result: "connected" }]);
});
