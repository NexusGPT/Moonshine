/* The copy of the CRM as a page follows it (public/app/ui/crm-copy-state.ts), on a fake server and a fake clock. Invented figures.
   Run: node --test public/app/ui/crm-copy-state.test.ts */
import assert from "node:assert/strict";
import { mock, test, type TestContext } from "node:test";
import { copyFollower } from "./crm-copy-state.ts";

const tick = () => new Promise(r => setImmediate(r));
function followed(t: TestContext, { started = { started: true } }: { started?: object } = {}) {
  mock.timers.enable({ apis: ["setTimeout"] });
  const asked: string[] = [];
  const at = { here: true, answer: { run: { state: "running", progress: { people: { read: 3 } } } } as object };
  const fetchMock = mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    asked.push(`${init?.method ?? "GET"} ${url}`);
    return Response.json(init?.method ? started : at.answer);
  });
  t.after(() => {
    mock.timers.reset();
    fetchMock.mock.restore();
  });
  const copy = copyFollower({ redraw() {}, say: (m, f) => String(m || f), when: () => "10:00", here: () => at.here });
  const pass = async (ms: number) => {
    mock.timers.tick(ms);
    for (let i = 0; i < 4; i++) await tick();
  };
  return { copy, asked, at, pass };
}

test("a page that is drawn again and again follows a copy once, each second, until it ends", async t => {
  const f = followed(t);
  f.copy.follow();
  f.copy.follow();
  await f.pass(0);
  assert.equal(f.asked.length, 1);
  assert.equal(f.copy.now()?.busy, true);
  await f.pass(1000);
  f.at.answer = { last: { state: "done", endedAt: "2026-12-24T10:00:00Z" } };
  await f.pass(1000);
  assert.equal(f.asked.length, 3);
  assert.equal(f.copy.now()?.busy, false);
  f.copy.follow();
  await f.pass(60_000);
  assert.equal(f.asked.length, 3, "an ended copy is not asked about again");
});

test("nothing is asked once the screen was left, and the copy is followed again when it is opened", async t => {
  const f = followed(t);
  f.copy.follow();
  await f.pass(0);
  f.copy.leave();
  await f.pass(60_000);
  assert.equal(f.asked.length, 1);
  f.copy.follow();
  await f.pass(0);
  assert.equal(f.asked.length, 2);
  f.at.here = false;
  await f.pass(60_000);
  assert.equal(f.asked.length, 2, "a page that is gone stops by itself");
});
