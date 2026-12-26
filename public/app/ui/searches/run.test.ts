/* A run of the people search whose server goes away between two pages: the screen reads what the server kept, then asks it to go on.
   Run: node --test public/app/ui/searches/run.test.ts */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { shared } from "../shared.ts";
import { HELD, HERE, R, data } from "./base.ts";
import { model } from "./model.ts";
import { runToNeed } from "./need-add.ts";
import { askPDL } from "./run.ts";
import { loadRun } from "./run-more.ts";

/* the few parts of a page's object that a test needs */
const part = v => v;
const person = (n: number) => ({ id: `p${n}`, name: `Person ${n}`, positions: [], education: [] });

test("a connection lost between two pages: the run is asked to go on, and nobody is listed twice or missed", async () => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  /* the server: three pages of two people; the second ask is refused, the third finds the run held by another request, which then reads
     a page this screen never got */
  const kept = { at: "t1", taken: 2 };
  let posts = 0;
  const run = (from: number, to: number) => ({
    runId: "run-1",
    status: kept.taken < 6 ? "running" : "done",
    at: kept.at,
    from,
    progress: { taken: kept.taken, total: 6, done: kept.taken >= 6, pages: 1 },
    people: Array.from({ length: to - from }, (_, i) => person(from + i))
  });
  mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    const ok = (body: object) => ({ ok: true, status: 200, json: async () => body });
    if (init?.method !== "POST") return ok(run(Number(new URL(url, "http://x").searchParams.get("from")), kept.taken));
    posts++;
    if (posts === 1) return ok(run(0, 2));
    if (posts === 2) throw new TypeError("fetch failed");
    if (posts === 3) return ok(run(2, 2));
    if (posts === 4) Object.assign(kept, { at: "t2", taken: 4 });
    const from = kept.taken;
    Object.assign(kept, { at: `t${posts}`, taken: 6 });
    return ok(run(from, 6));
  });
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runKey: "" }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} }),
    X = part({ searches: [{}], real: true, groups: [], count: () => 1, save() {}, critOK: () => false, open: null });
  shared.O01 = part(() => X);
  HELD.m = part({ n: 1, L: [S] });
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 30; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  S.o01skCancel?.(); /* a run that never ends asks nothing more once the test is over */
  assert.deepEqual(
    S.people.map(p => p.id.replace(/^pdl-/, "")),
    ["p0", "p1", "p2", "p3", "p4", "p5"]
  );
  assert.equal(S.state, "Done");
});

test("the list of searches is made again while a run is asked: the run goes on in its own search", async t => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  let answer = (_: object) => {};
  mock.method(globalThis, "fetch", () => new Promise(ok => (answer = ok)));
  const at = "2026-12-01T09:00:00.000Z",
    searches = [{ name: "Planners", src: "LinkedIn", at, f: { rep: "once" } }],
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), { searches, count: (l: unknown[]) => l.length }); /* the page reads its document once */
  HELD.m = undefined;
  const S = model(K).L[0];
  t.after(() => S.o01skCancel?.());
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0);
  searches.push({ name: "A colleague's", src: "LinkedIn", at, f: { rep: "once" } });
  assert.equal(model(K).L.length, 2);
  const body = {
    runId: "run-2",
    status: "done",
    at: "t1",
    progress: { taken: 1, total: 1, done: true },
    people: [person(1)]
  };
  answer({ ok: true, status: 200, json: async () => body });
  for (let j = 0; j < 30; j++) await Promise.resolve();
  assert.equal(model(K).L[0].people.length, 1);
  assert.equal(model(K).L[0].state, "Done");
});

test("a page opened again on a run that goes on: an answer lost, or a run another request holds, is read again until it ends", async () => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const kept = { at: "t1", taken: 1 };
  let asks = 0;
  const run = (from: number) => ({
    runId: "run-3",
    status: kept.taken < 4 ? "running" : "done",
    at: kept.at,
    from,
    progress: { taken: kept.taken, total: 4, done: kept.taken >= 4, pages: 1 },
    people: Array.from({ length: kept.taken - from }, (_, i) => person(from + i))
  });
  mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    const ok = (body: object) => ({ ok: true, status: 200, json: async () => body });
    asks++;
    if (asks === 1) return { ok: false, status: 502, json: async () => ({}) };
    if (asks === 3) throw new TypeError("fetch failed");
    if (init?.method !== "POST") return ok(run(Number(new URL(url, "http://x").searchParams.get("from"))));
    if (asks === 5)
      return ok({ ...run(kept.taken), people: [] }); /* held by another request, which reads one more person */
    const from = asks === 7 ? kept.taken + 1 : kept.taken;
    Object.assign(kept, { at: `t${asks}`, taken: from + 1 });
    return ok(run(from));
  });
  const S = part({ k: "x0", at: 0, people: [], crit: [], state: "Running", run: { id: "run-3", status: "running" } }),
    /* the draw that follows the first people starts the read-out of the rows, as visit.ts does */
    K = part({
      P: [],
      redraw: () => (R.run = part({ s: 0, read: 0, tot: 9 })),
      state: () => "one",
      view: "o01-searches",
      toast() {}
    });
  const stored = part({});
  Object.assign(data(K), { searches: [stored], count: () => 1 });
  HELD.m = part({ n: 1, L: [S] });
  R.run = null;
  R.runGo = undefined;
  HERE.on = true;
  loadRun(K, 0);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 40; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  assert.deepEqual(
    S.people.map(p => p.id.replace(/^pdl-/, "")),
    ["p0", "p1", "p2", "p3"]
  );
  assert.deepEqual([S.state, stored.state, stored.found], ["Done", "Done", 4]);
  assert.ok(asks < 14, `it waits between two asks: ${asks}`);
});

test("a found person whose record could not be saved is tried again until it is, and no longer", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const K = part({ P: [], redraw() {} }),
    S = part({ k: "x0", at: 0, name: "Planners", people: [1, 2].map(n => ({ ...person(n), pdl: true })) }),
    tried: string[] = [];
  HELD.m = part({ n: 1, L: [S], real: true });
  Object.assign(data(K), {
    searches: [{ need: 0 }],
    needs: [{ id: "n1", added: [] }],
    count: () => 1,
    keepFound: async (p: { id: string }) => {
      tried.push(p.id);
      return p.id === "p2" && tried.length < 4 ? null : { ...p, xf: true };
    }
  });
  runToNeed(K, 0, part([{ id: "p1" }, { id: "p2" }]));
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 10; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  assert.deepEqual(tried, ["p1", "p2", "p2", "p2"]);
});
