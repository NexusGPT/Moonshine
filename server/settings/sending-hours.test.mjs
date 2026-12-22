/* The settings' sending_hours: when sequences send, and in which time zone (server/settings/schema.mjs).
   Run: node --test server/settings/sending-hours.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readSettings } from "./load.mjs";
import { settingsSchema } from "./schema.mjs";

test("sending_hours: optional, each part with its value of before; a zone that is none and a start not before the end are refused in words", () => {
  /** @param {object} [sending_hours] */
  const read = sending_hours =>
    settingsSchema.safeParse({ ...readSettings("moonshine.settings.yaml").settings, sending_hours });
  const BEFORE = { start: "09:00", end: "17:00", time_zone: "Europe/Brussels" };
  assert.deepEqual(read().data?.sending_hours, BEFORE, "a settings file of before, with no such part");
  for (const time_zone of ["America/New_York", "Asia/Kolkata", "UTC"])
    assert.deepEqual(read({ time_zone }).data?.sending_hours, { ...BEFORE, time_zone });
  /** @param {object} o */
  const why = o =>
    read(o)
      .error?.issues.map(i => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
  const ZONE =
    'sending_hours.time_zone: not a time zone: use a name of the IANA list, for example "Europe/Brussels" or "America/New_York"';
  for (const time_zone of ["Europe/Bruxelles", "+02:00", "europe/brussels", ""]) assert.equal(why({ time_zone }), ZONE);
  assert.equal(why({ start: "18:00", end: "08:00" }), "sending_hours.start: 18:00 is not before the end, 08:00");
  assert.equal(why({ start: "17:00" }), "sending_hours.start: 17:00 is not before the end, 17:00");
  assert.match(why({ start: "9:00" }) ?? "", /^sending_hours\.start: a time is "HH:MM" on 24 hours/);
  assert.equal(read({ days: 5 }).success, false, "no other setting under sending_hours");
});
