/* Self-test of the runner part L7, app.clock.set(isoTime) and app.clock.runJob(name). The part appears only
   when the running server offers the test opening (MOONSHINE_TEST_HOOKS=1, set by the runner only; see the
   head of journeys/lib/parts.ts). Without that opening in the server this spec is RED at SELF#1. */

import { test, expect, step } from "../journey.ts";

test("self-test L7: the app's clock and its scheduled jobs", async ({ app }) => {
  await step("SELF#1", "the runner offers app.clock.set and app.clock.runJob", async () => {
    expect(typeof app.clock?.set, "self-test L7: app.clock.set is a function (needs the server's test opening)").toBe(
      "function"
    );
    expect(
      typeof app.clock?.runJob,
      "self-test L7: app.clock.runJob is a function (needs the server's test opening)"
    ).toBe("function");
  });
  await step("SELF#2", "sets the now the server computes next-run times from, and reads it back", async () => {
    const set = await app.clock?.set("2027-01-04T09:00:00.000Z");
    expect(set?.now, "self-test L7: the server took the time given").toBe("2027-01-04T09:00:00.000Z");
    const read = await (await fetch(`${app.url}/api/test-hooks`)).json();
    expect(
      Date.parse(read.now) - Date.parse("2027-01-04T09:00:00.000Z"),
      "self-test L7: the server's now moves on from the time given"
    ).toBeGreaterThanOrEqual(0);
    expect(
      Date.parse(read.now) - Date.parse("2027-01-04T09:00:00.000Z"),
      "self-test L7: the server's now moves on from the time given"
    ).toBeLessThan(60_000);
  });
  await step("SELF#3", "runs a job the server does not have: refused with its name and the jobs it has", async () => {
    let said = "";
    try {
      await app.clock?.runJob?.("invented-no-such-job");
    } catch (e) {
      said = String(e.message);
    }
    expect(said, "self-test L7: the refusal names the job").toMatch(/invented-no-such-job/);
    expect(said, "self-test L7: the refusal lists the server's jobs").toMatch(/jobs the server has:/);
  });
  await step("SELF#4", "the clock is put back at the end of the test", async () => {
    await app.clock?.set(null);
    const read = await (await fetch(`${app.url}/api/test-hooks`)).json();
    expect(
      Math.abs(Date.parse(read.now) - Date.now()),
      "self-test L7: the server's now is the real time again"
    ).toBeLessThan(60_000);
  });
});
