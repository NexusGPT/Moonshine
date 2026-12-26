/* "Weekdays only" and the firm's sending hours reach a campaign that started already, once each time they change.
   In memory, a stand-in service, invented data. Run: node --test server/app/schedule/tests/campaign-hours.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runCampaigns } from "../sequence-campaigns.ts";
import { service } from "./_campaign-service.ts";
import { campaignWorld, NOW } from "./_campaign-world.ts";

const HOURS = { time_zone: "Europe/Amsterdam", start: "09:00", end: "17:00" };

test("weekdays only and the sending hours changed after the start reach the campaign, once", async () => {
  const db = campaignWorld({ rules: [true, false, true, false] }),
    S = service(),
    sent: { days: number; end: string }[] = [];
  const messaging = {
    ...S,
    setCampaignSchedule: async (x: { campaignId: string; schedule: { days: string[]; end: string } }) => {
      sent.push({ days: x.schedule.days.length, end: x.schedule.end });
      return { id: x.campaignId, status: "active" };
    }
  };
  const run = (end = "17:00") => runCampaigns({ db, messaging, now: NOW, hours: { ...HOURS, end } });
  await run();
  await run();
  assert.deepEqual(sent, [], "it started with them");
  db.doc("x.sequences").d.list[0].rules = [true, true, true, false];
  await run();
  await run();
  assert.deepEqual(sent, [{ days: 5, end: "17:00" }]);
  await run("15:00");
  assert.deepEqual(sent.slice(1), [{ days: 5, end: "15:00" }]);
});
