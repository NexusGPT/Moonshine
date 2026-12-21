/* The ONE test on the real 15 s heartbeat: the real route file and the process's hub, built
   with HEARTBEAT_MS from constants.mjs. Waits for two heartbeats (about 30 s). */

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { streamEventSchema } from "../../../../src/contracts/index.mjs";
import { HEARTBEAT_MS } from "../constants.mjs";
import { serve, openStream } from "./_client.mjs";

const ROUTES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "routes", "stream");

test("the real stream sends a heartbeat every 15 s", { timeout: 45_000 }, async () => {
  assert.equal(HEARTBEAT_MS, 15_000);
  const srv = await serve({ roots: [ROUTES], twin: true });
  const t0 = performance.now();
  const s = await openStream(srv.base, { person: "person-hana", sid: "sid-heartbeat-real" });
  try {
    const first = await s.next(f => f.data?.event === "heartbeat", 17_000);
    const second = await s.next(f => f.data?.event === "heartbeat" && f !== first, 17_000, s.frames.indexOf(first) + 1);
    const g1 = first.atMs - t0;
    const g2 = second.atMs - first.atMs;
    console.log(
      `[measure] real heartbeat: first ${g1.toFixed(0)} ms after connect, second ${g2.toFixed(0)} ms after the first`
    );
    for (const g of [g1, g2]) assert.ok(g >= 14_500 && g <= 15_500, `gap ${g} ms`);
    for (const b of [first, second]) {
      assert.ok(streamEventSchema.safeParse(b.data).success);
      assert.equal(b.data.to, "person-hana");
    }
    assert.equal(s.events().length, 0, "nothing but heartbeats on an idle stream");
  } finally {
    s.close();
    await srv.close();
  }
});
