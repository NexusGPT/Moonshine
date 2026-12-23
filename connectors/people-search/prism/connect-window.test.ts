/* The Connect window of the prism people search, drawn with the real kit in jsdom: the cost is said before the button, and a key
   that works is all it takes. Nothing leaves the process; every key is invented.
   Run: node --test connectors/people-search/prism/connect-window.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mountWindow } from "../../typing-suggestions/window-harness.ts";

const open = (test: { state: string; reason?: string }) =>
  mountWindow(fileURLToPath(new URL("./connect-window.js", import.meta.url)), {
    kind: "people-search",
    name: "prism",
    state: { state: "not-connected" },
    answers: { test }
  });

test("what a search costs is said before the button, and a key that works ends it", async () => {
  const w = await open({ state: "connected" });
  const say = w.text() ?? "";
  const cost = say.indexOf("Each person a search finds costs 1 credit.");
  assert.ok(cost > -1 && cost < say.lastIndexOf("Connect"), say);
  w.typeKey("invented-prism-key-5512");
  await w.pressTest();
  assert.deepEqual(w.calls, [["test", { key: "invented-prism-key-5512" }]], "nothing else is asked");
  assert.deepEqual(w.done, [{ result: "connected" }]);
});

test("a key that is refused keeps the window open and says why", async () => {
  const w = await open({ state: "failed", reason: "the people search refused the key" });
  w.typeKey("invented-prism-key-0000");
  await w.pressTest();
  assert.deepEqual(w.done, []);
  assert.match(w.text() ?? "", /the people search refused the key/);
});

test("closed during its test, a key that works still says the service is connected", async () => {
  const w = await open({ state: "connected" });
  w.typeKey("invented-prism-key-5512");
  const pressed = w.pressTest();
  w.close();
  await pressed;
  assert.deepEqual(w.done, [{ result: "closed" }, { result: "connected" }]);
});
