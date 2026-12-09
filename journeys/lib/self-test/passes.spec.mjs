/* Self-test of the runner: this spec must PASS. It reads the running app's health answer (the runner
   started the app on a scratch database) and takes two record numbers of its own range. */

import { test, expect, step } from "../journey.mjs";

test("self-test: a journey that passes", async ({ app, ids }) => {
  await step("SELF#1", "asks the running app if it is ready", async () => {
    const res = await fetch(`${app.url}/api/healthz`);
    expect(res.status, "self-test: the app answers healthz").toBe(200);
    const body = await res.json();
    expect(body.database, "self-test: the app is on a database").toBe("configured");
  });
  await step("SELF#2", "takes two record numbers of its own range", async () => {
    const [a, b] = ids.take(2);
    expect(b, "self-test: the numbers go up by one").toBe(a + 1);
    expect(a, "self-test: the first number is inside the range").toBeGreaterThanOrEqual(ids.from);
  });
});
