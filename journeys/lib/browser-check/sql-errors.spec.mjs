/* Check of the runner: a statement of the app that fails must show up in the runner's list of SQL errors
   by table. This spec breaks the run's own scratch database on purpose (drops the table "member"), then
   asks the app for a screen as a caller the edge would name (the two edge headers: the app reads the
   caller's row in "member"). It passes when the app answers; the proof is in the runner's lines
   "journeys: sql: ... errors, by table:" with the table "member", printed after the run. */

import { test, expect, step } from "../journey.mjs";

test("browser check: a failing statement is counted by its table", async ({ app, plant }) => {
  await step("SELF#1", "drops the table member of the scratch database", async () => {
    await plant.sql("drop table member cascade");
    const rows = await plant.sql("select to_regclass('member') as t");
    expect(rows[0].t, "browser check: the table is gone").toBeNull();
  });
  await step("SELF#2", "asks the app for a screen that reads the table", async () => {
    const headers = {
      "x-vibe-auth-via": "session",
      "x-vibe-user-id": "user_invented_1",
      "x-vibe-user-email": "invented@example.com"
    };
    const res = await fetch(`${app.url}/api/screens/needs`, { headers });
    console.log(`screen needs: HTTP ${res.status}`);
    expect(res.status, "browser check: the app answers with an error, not 200").not.toBe(200);
  });
});
