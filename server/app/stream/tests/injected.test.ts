/* The stream route over an injected hub (tests/fixtures/short): a 200 ms heartbeat, and a
   clock the test moves to prove the 5-minute keep window. Real router, real HTTP. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { streamEventSchema } from "../../../../src/contracts/index.ts";
import { KEEP_MS } from "../constants.ts";
import { serve, openStream, sleep } from "./_client.ts";
import type { Frame } from "./_client.ts";
import { hub, clock, SHORT_HEARTBEAT_MS } from "./fixtures/short/stream.mjs";

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "short");
let srv;
before(async () => {
  srv = await serve({ roots: [FIXTURE], twin: true });
});
after(async () => {
  hub.close();
  await srv.close();
});

test("heartbeats come every interval, each a contract heartbeat for that person with a rising seq", async () => {
  const s = await openStream(srv.base, { person: "person-finn", sid: "sid-heartbeat-short" });
  const beats: Frame[] = [];
  for (let i = 0; i < 5; i++)
    beats.push(
      await s.next(
        f => f.data?.event === "heartbeat",
        SHORT_HEARTBEAT_MS * 3,
        beats.length ? s.frames.findIndex(f => f === beats.at(-1)) + 1 : 0
      )
    );
  s.close();
  const gaps = beats.slice(1).map((b, i) => b.atMs - beats[i].atMs);
  console.log(`[measure] injected heartbeat gaps (ms): ${gaps.map(g => g.toFixed(0)).join(", ")}`);
  for (const g of gaps) assert.ok(g > SHORT_HEARTBEAT_MS * 0.5 && g < SHORT_HEARTBEAT_MS * 2, `gap ${g} ms`);
  for (const b of beats) {
    assert.ok(streamEventSchema.safeParse(b.data).success, JSON.stringify(b.data));
    assert.equal(b.data?.to, "person-finn");
    assert.deepEqual(b.data?.payload, {});
    assert.equal(b.id, String(b.data?.seq));
  }
  const seqs = beats.flatMap(b => (b.data ? [b.data.seq] : []));
  assert.deepEqual(
    seqs,
    [...seqs].sort((x, y) => x - y)
  );
  assert.equal(new Set(seqs).size, seqs.length);
});

test("kept events older than 5 minutes are not replayed; younger ones are", async () => {
  const old = hub.publish("person-gus", {
    event: "alert.raised",
    payload: { alertId: "alert-1", kind: "account stopped" }
  });
  clock.t += 60_000;
  const young = hub.publish("person-gus", {
    event: "alert.raised",
    payload: { alertId: "alert-2", kind: "account stopped" }
  });
  clock.t += KEEP_MS - 60_000 + 1; // `old` is now 5 min + 1 ms old, `young` 4 min + 1 ms
  const s = await openStream(srv.base, { person: "person-gus", sid: "sid-keep-window", lastEventId: old.seq - 1 });
  await s.next(f => f.data?.seq === young.seq, 1000);
  await sleep(100);
  s.close();
  assert.deepEqual(s.events(), [young]);
});
