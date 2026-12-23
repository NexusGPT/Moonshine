/* Self-test of the runner part L1, app.restart(): the running app is stopped and started again on the
   same scratch database, and the call returns when it answers again. Must PASS. */

import { test, expect, step } from "../journey.ts";

test("self-test L1: the app restarts on the same scratch database", async ({ app, plant }) => {
  await step("SELF#1", "the runner offers app.restart", async () => {
    expect(typeof app.restart, "self-test L1: app.restart is a function").toBe("function");
  });
  const key = `self-test.restart.${Date.now()}`;
  await step("SELF#2", "plants a document before the restart", async () => {
    await plant.state(key, { note: "invented record of the runner's self-test" });
    const rows = await plant.sql("select value from app_state where key = $1", [key]);
    expect(rows.length, "self-test L1: the planted document is stored").toBe(1);
  });
  await step(
    "SELF#3",
    "restarts the app and finds it answering, with another process, on the same address",
    async () => {
      const before = await app.restart?.();
      expect(typeof before?.pid, "self-test L1: restart answers the new process number").toBe("number");
      const again = await app.restart?.();
      expect(again?.pid, "self-test L1: a second restart starts a new process").not.toBe(before?.pid);
      expect(again?.url, "self-test L1: the app keeps its address").toBe(app.url);
      let gone = false;
      try {
        process.kill(before.pid, 0);
      } catch {
        gone = true;
      }
      expect(gone, "self-test L1: the process before the restart has ended").toBe(true);
      const res = await fetch(`${app.url}/api/healthz`);
      expect(res.status, "self-test L1: the app answers healthz after the restart").toBe(200);
      expect((await res.json()).database, "self-test L1: the app is on a database after the restart").toBe(
        "configured"
      );
    }
  );
  await step("SELF#4", "reads the planted document after the restart: same scratch database", async () => {
    const res = await fetch(`${app.url}/api/health`);
    expect(res.status, "self-test L1: the app reaches its database after the restart").toBe(200);
    const rows = await plant.sql("select value from app_state where key = $1", [key]);
    expect(rows[0]?.value?.note, "self-test L1: the same scratch database after the restart").toBe(
      "invented record of the runner's self-test"
    );
  });
});
