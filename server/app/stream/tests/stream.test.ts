/* GET /api/stream and publish(), through the REAL route file
   (server/app/routes/stream/stream.ts), the real router and the process's one hub,
   over real HTTP. Invented people only. Each server listens on a free port chosen by the
   system (port 8815 of the brief was held by another program when this was written). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { streamEventSchema } from "../../../../src/contracts/index.ts";
import { publish, streamStats, StreamEventError } from "../index.ts";
import { KEEP_EVENTS, RETRY_MS } from "../constants.ts";
import { serve, openStream, sleep, until } from "./_client.ts";

const ROUTES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "routes", "stream");
const SAMPLE = n => ({ event: "record.changed", payload: { record: "need", id: `need-${n}`, screens: ["inbox"] } });

let twin, plain;
const open: Awaited<ReturnType<typeof openStream>>[] = [];
const stream = async opts => {
  const s = await openStream(twin.base, opts);
  open.push(s);
  return s;
};

before(async () => {
  twin = await serve({ roots: [ROUTES], twin: true });
  plain = await serve({ roots: [ROUTES], twin: false });
  assert.deepEqual(twin.router.report().failed, []);
  assert.equal(twin.router.report().registered, 1);
});
after(async () => {
  for (const s of open) s.close();
  await twin.close();
  await plain.close();
});

test("no identity: 401 unauthenticated (no header on the twin; header ignored off the twin)", async () => {
  for (const [srv, headers] of [
    [twin, {}],
    [plain, { "x-app-test-person": "person-ana" }]
  ]) {
    const r = await srv.call("/api/stream?sid=sid-noauth-1", { headers });
    assert.equal(r.status, 401);
    assert.deepEqual(await r.json(), {
      error: { code: "unauthenticated", message: "sign in to open the live stream", field: null }
    });
  }
});

test("a missing or malformed sid, or a non-number Last-Event-ID, is 400 invalid with its field", async () => {
  const h = { "x-app-test-person": "person-ana" };
  const cases: [string, { [name: string]: string }, string][] = [
    ["/api/stream", h, "sid"],
    ["/api/stream?sid=short", h, "sid"],
    ["/api/stream?sid=sid-ok-123", { ...h, "last-event-id": "12abc" }, "lastEventId"]
  ];
  for (const [p, headers, field] of cases) {
    const r = await twin.call(p, { headers });
    assert.equal(r.status, 400, p);
    const body = await r.json();
    assert.equal(body.error.code, "invalid");
    assert.equal(body.error.field, field);
  }
});

test("headers stop buffering and the first bytes arrive at once", async () => {
  const t0 = performance.now();
  const s = await stream({ person: "person-ana", sid: "sid-headers-1" });
  assert.equal(s.res.status, 200);
  assert.equal(s.res.headers.get("content-type"), "text/event-stream; charset=utf-8");
  assert.equal(s.res.headers.get("cache-control"), "no-store");
  assert.equal(s.res.headers.get("x-accel-buffering"), "no");
  const first = await s.next(f => f.retry !== null, 1000);
  assert.equal(first.retry, RETRY_MS);
  assert.equal(s.chunks[0].text, `retry: ${RETRY_MS}\n\n`);
  const ms = first.atMs - t0;
  console.log(`[measure] first flush ${ms.toFixed(1)} ms after the request`);
  assert.ok(ms < 500, `first flush after ${ms} ms`);
  s.close();
});

test("an event for person A reaches A in under 1 s and never B", async () => {
  const a = await stream({ person: "person-ana", sid: "sid-iso-a" });
  const b = await stream({ person: "person-ben", sid: "sid-iso-b" });
  await a.next(f => f.retry !== null);
  await b.next(f => f.retry !== null);

  const t0 = performance.now();
  const sent = publish("person-ana", SAMPLE(1));
  const got = await a.next(f => f.data?.event === "record.changed", 1000);
  const ms = got.atMs - t0;
  console.log(`[measure] publish -> A received in ${ms.toFixed(1)} ms`);
  assert.ok(ms < 1000, `took ${ms} ms`);
  assert.deepEqual(got.data, sent);
  assert.equal(got.id, String(sent.seq));
  assert.equal(got.data.to, "person-ana");
  assert.ok(streamEventSchema.safeParse(got.data).success);

  // B is alive (it receives its own event) and never received A's.
  const forB = publish("person-ben", SAMPLE(2));
  await b.next(f => f.data?.seq === forB.seq, 1000);
  await sleep(300);
  assert.deepEqual(
    b.events().map(e => e.to),
    ["person-ben"]
  );
  assert.deepEqual(
    a.events().map(e => e.to),
    ["person-ana"]
  );
  a.close();
  b.close();
});

test("two connections with the same browser session id count as 1; the first is ended", async () => {
  await until(() => streamStats().connections === 0, 2000, "no live connection left from earlier tests");
  const first = await stream({ person: "person-ana", sid: "sid-same-browser" });
  await first.next(f => f.retry !== null);
  assert.equal(streamStats().connections, 1);
  const second = await stream({ person: "person-ana", sid: "sid-same-browser" });
  await second.next(f => f.retry !== null);
  await Promise.race([first.endedP, sleep(1000)]);
  assert.equal(first.ended(), true, "the first connection is closed by the server within 1 s");
  assert.deepEqual(streamStats(), { connections: 1, people: 1 });

  const ev = publish("person-ana", SAMPLE(3));
  await second.next(f => f.data?.seq === ev.seq, 1000);
  assert.equal(first.events().length, 0);

  const other = await stream({ person: "person-ana", sid: "sid-other-browser" });
  await other.next(f => f.retry !== null);
  assert.deepEqual(streamStats(), { connections: 2, people: 1 }, "another browser session is another connection");
  second.close();
  other.close();
  await until(() => streamStats().connections === 0, 2000, "connections closed");
});

test("after a dropped connection the client gets the events it missed, in order, then live ones", async () => {
  const s1 = await stream({ person: "person-cleo", sid: "sid-resume-1" });
  await s1.next(f => f.retry !== null);
  const e1 = publish("person-cleo", SAMPLE(10));
  const seen = await s1.next(f => f.data?.seq === e1.seq, 1000);
  s1.close();
  await until(() => streamStats().connections === 0, 2000, "the server saw the drop");

  const missed = [11, 12, 13].map(n => publish("person-cleo", SAMPLE(n)));
  const s2 = await stream({ person: "person-cleo", sid: "sid-resume-1", lastEventId: seen.id });
  for (const m of missed) await s2.next(f => f.data?.seq === m.seq, 1000);
  const live = publish("person-cleo", SAMPLE(14));
  await s2.next(f => f.data?.seq === live.seq, 1000);
  assert.deepEqual(s2.events(), [...missed, live], "missed events in order, then the live one, nothing twice");
  assert.deepEqual(
    s2.frames.filter(f => f.data).map(f => f.id),
    [...missed, live].map(e => String(e.seq))
  );
  s2.close();
});

test("a fresh page can resume with ?lastEventId= when it cannot send the header", async () => {
  const a = publish("person-dan", SAMPLE(20));
  const b = publish("person-dan", SAMPLE(21));
  const s = await stream({ person: "person-dan", sid: "sid-query-resume", query: `&lastEventId=${a.seq}` });
  await s.next(f => f.data?.seq === b.seq, 1000);
  assert.deepEqual(s.events(), [b]);
  s.close();
});

test(`at most ${KEEP_EVENTS} events are kept per person: a reconnect gets the newest ${KEEP_EVENTS}, in order`, async () => {
  const sent = Array.from({ length: KEEP_EVENTS + 5 }, (_, i) => publish("person-eve", SAMPLE(100 + i)));
  const s = await stream({ person: "person-eve", sid: "sid-keep-cap", lastEventId: sent[0].seq - 1 });
  await s.next(f => f.data?.seq === sent[sent.length - 1].seq, 2000);
  assert.deepEqual(s.events(), sent.slice(5));
  s.close();
});

test("publish refuses an event outside the contract and a heartbeat", () => {
  assert.throws(() => publish("person-ana", { event: "no.such.event", payload: {} }), StreamEventError);
  assert.throws(
    () => publish("person-ana", { event: "decision.saved", payload: { needId: "n", personId: "p", kind: "maybe" } }),
    StreamEventError
  );
  assert.throws(() => publish("person-ana", { event: "heartbeat", payload: {} }), StreamEventError);
  assert.throws(() => publish("", SAMPLE(1)), StreamEventError);
});
