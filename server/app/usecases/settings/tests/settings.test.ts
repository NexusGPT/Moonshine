/* Contract tests of the settings part, against the real router over real HTTP on a scratch database.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/settings/tests/*.test.ts'
   States: J25 (preferences and alerts), then J17 (first sign-in). Every value is invented (seed). */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  settingsReadSchema,
  settingsAlertsReadSchema,
  onboardingReadSchema,
  signinReadSchema
} from "../../../../../src/contracts/screens/api-settings.ts";
import { actionResultSchema, ALERT_KINDS } from "../../../../../src/contracts/index.ts";
import { raiseAlert } from "../index.ts";
import { scratch, serve, read, act, leftovers } from "./_harness.ts";

const LENA = "member-lena";
const RUBEN = "member-ruben";
const SASKIA = "member-saskia";
const OUTSIDER = "outsider-kasper";
const NOBODY = "zz-nexus-person-without-row";
const SIGNATURE = "Lena Marivaux, Business Developer";

let s;
let srv;
let dropped = false;

/** A read answers 200 in ONE statement and parses with its contract schema. */
async function readOk(screen, as, schema) {
  const r = await read(srv.base, screen, as);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.sql, "1", `${screen}: statements run`);
  return schema.parse(r.body).data;
}

describe("api-settings", () => {
  before(async () => {
    s = await scratch();
    await s.load("J25");
    srv = await serve(s.db);
    assert.deepEqual(srv.report().failed, [], "every settings route file loads");
  });
  after(async () => {
    if (srv) await srv.close();
    if (s && !dropped) await s.drop();
  });

  it("settings: one statement, ScreenRead<settings>, the values the drawing shows", async () => {
    const d = await readOk("settings", LENA, settingsReadSchema);
    assert.equal(d.person.name, "Lena Marivaux");
    assert.equal(d.person.role, "member");
    assert.equal(d.person.team?.name, "Team Harbour");
    assert.equal(d.person.partner?.name, "Hélène Ter Borcht");
    assert.equal(d.preference.saved, true);
    assert.equal(d.preference.signature, "Lena Marivaux, Business Manager");
    assert.equal(d.preference.weeklyTargets.interviews, 5);
    assert.deepEqual(d.preference.sendingHours, { from: "09:00", to: "18:00" });
    assert.equal(d.outlook, "connected");
    assert.equal(d.signatureMax, 150);
    assert.deepEqual(d.defaultSequence, { delayDays: 7, minDays: 3, maxDays: 28 });
    assert.equal(d.timeZone, "Europe/Brussels");
  });

  it("preferences round-trip: save the signature and the target, read them back, other fields untouched", async () => {
    const r = await act(srv.base, "save-preference", LENA, { signature: SIGNATURE, weeklyTargets: { interviews: 6 } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const res = actionResultSchema.parse(r.body);
    assert.equal(res.ok, true);
    assert.deepEqual(res.screens, ["settings", "settings-alerts"]);
    assert.deepEqual(
      res.changes.map(c => [c.field, c.before, c.after]),
      [
        ["signature", "Lena Marivaux, Business Manager", SIGNATURE],
        ["weeklyTargets", { interviews: 5 }, { interviews: 6 }]
      ]
    );
    const d = await readOk("settings", LENA, settingsReadSchema);
    assert.equal(d.preference.signature, SIGNATURE);
    assert.equal(d.preference.weeklyTargets.interviews, 6);
    assert.equal(d.preference.language, "en");
    assert.deepEqual(d.preference.sendingHours, { from: "09:00", to: "18:00" });
    const again = await act(srv.base, "save-preference", LENA, { signature: SIGNATURE });
    assert.deepEqual(again.body.changes, [], "saving the same value changes nothing");
  });

  it("a person reads only their own preference", async () => {
    const d = await readOk("settings", RUBEN, settingsReadSchema);
    assert.equal(d.person.name, "Ruben Oostkamp");
    assert.equal(d.preference.signature, "Ruben Oostkamp, Business Manager");
    assert.equal(d.preference.weeklyTargets.interviews, 5);
  });

  it("no preference row yet: the defaults show, and the first save creates the row", async () => {
    await s.db.query("delete from preference where member_id = $1", [RUBEN]);
    const d = await readOk("settings", RUBEN, settingsReadSchema);
    assert.equal(d.preference.saved, false);
    assert.equal(d.preference.weeklyTargets.interviews, 5);
    assert.equal(d.preference.quietHours, null);
    const r = await act(srv.base, "save-preference", RUBEN, { language: "fr" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(
      r.body.changes.map(c => [c.field, c.before, c.after]),
      [["language", "en", "fr"]]
    );
    const back = await readOk("settings", RUBEN, settingsReadSchema);
    assert.equal(back.preference.saved, true);
    assert.equal(back.preference.language, "fr");
    const { rows } = await s.db.query("select count(*)::int as n from preference where member_id = $1", [RUBEN]);
    assert.equal(rows[0].n, 1);
  });

  it("settings-alerts: one statement; alerts at night on by default; switch off and read back", async () => {
    const d = await readOk("settings-alerts", LENA, settingsAlertsReadSchema);
    assert.equal(d.alertsAtNight, true);
    assert.equal(d.quietHours, null);
    assert.equal(d.quietNow, false);
    assert.deepEqual(Object.keys(d.alerts).sort(), [...ALERT_KINDS].sort());
    assert.ok(Object.values(d.alerts).every(Boolean));
    assert.deepEqual(d.defaultQuietHours, { from: "19:00", to: "08:00" });
    assert.equal(d.outlookConnected, true);
    assert.equal(d.week.length, 7);
    const r = await act(srv.base, "save-preference", LENA, {
      quietHours: { from: "19:00", to: "08:00" },
      alerts: { mention: false }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const back = await readOk("settings-alerts", LENA, settingsAlertsReadSchema);
    assert.equal(back.alertsAtNight, false);
    assert.deepEqual(back.quietHours, { from: "19:00", to: "08:00" });
    assert.equal(back.alerts.mention, false);
    assert.equal(back.alerts.reply, true, "a save of one kind keeps the others");
  });

  it("an alert raised in the quiet hours is written and held until the morning hour; in the day it goes at once", async () => {
    const sent: string[][] = [];
    const publish = (to, ev) => sent.push([to, ev.event, ev.payload.kind]);
    const target = { record: "thread", id: "thread-zz-1" };
    const night = await raiseAlert(
      s.db,
      { id: "alert-zz-night", memberId: LENA, kind: "reply", target, at: "2026-12-03T21:30:00Z" },
      { publish }
    );
    assert.equal(night.heldUntil, "2026-12-04T07:00:00Z");
    assert.deepEqual(sent, [], "a held alert is not pushed at night");
    const stopped = await raiseAlert(
      s.db,
      { id: "alert-zz-stop", memberId: LENA, kind: "account stopped", target, at: "2026-12-03T22:00:00Z" },
      { publish }
    );
    assert.equal(stopped.heldUntil, null);
    const day = await raiseAlert(
      s.db,
      { id: "alert-zz-day", memberId: LENA, kind: "reply", target, at: "2026-12-03T12:00:00Z" },
      { publish }
    );
    assert.equal(day.heldUntil, null);
    const off = await raiseAlert(
      s.db,
      { id: "alert-zz-off", memberId: LENA, kind: "mention", target, at: "2026-12-03T12:00:00Z" },
      { publish }
    );
    assert.equal(off.told, false);
    assert.deepEqual(sent, [
      [LENA, "alert.raised", "account stopped"],
      [LENA, "alert.raised", "reply"]
    ]);
    const { rows } = await s.db.query("select id from alert where id like 'alert-zz-%' order by id");
    assert.deepEqual(
      rows.map(x => x.id),
      ["alert-zz-day", "alert-zz-night", "alert-zz-off", "alert-zz-stop"]
    );
    const d = await readOk("settings-alerts", LENA, settingsAlertsReadSchema);
    assert.equal(d.latest.find(a => a.kind === "reply")?.id, "alert-zz-night");
    assert.equal(d.unread, 4);
  });

  it("refusals: a bad input names its field; no identity 401; outside the group 403; no Moonshine row 403/422", async () => {
    const unknown = await act(srv.base, "save-preference", LENA, { colour: "blue" });
    assert.equal(unknown.status, 400);
    assert.equal(unknown.body.ok, false);
    assert.equal(unknown.body.error.code, "invalid");
    assert.equal(unknown.body.error.field, "colour");
    const long = await act(srv.base, "save-preference", LENA, { signature: "x".repeat(151) });
    assert.equal(long.status, 400);
    assert.equal(long.body.error.field, "signature");
    const hours = await act(srv.base, "save-preference", LENA, { sendingHours: { from: "18:00", to: "09:00" } });
    assert.equal(hours.status, 400);
    assert.equal(hours.body.error.field, "sendingHours");
    const kept = await readOk("settings", LENA, settingsReadSchema);
    assert.equal(kept.preference.signature, SIGNATURE, "a refused save writes nothing");
    for (const screen of ["settings", "settings-alerts", "onboarding"]) {
      assert.equal((await read(srv.base, screen)).status, 401, `${screen} with no identity`);
      const out = await read(srv.base, screen, OUTSIDER);
      assert.equal(out.status, 403, `${screen} outside the group`);
      assert.equal(out.body.error.code, "forbidden");
    }
    assert.equal((await act(srv.base, "save-preference", undefined, { language: "fr" })).status, 401);
    assert.equal((await act(srv.base, "save-preference", OUTSIDER, { language: "fr" })).status, 403);
    assert.equal((await read(srv.base, "settings", NOBODY)).status, 403);
    const noRow = await act(srv.base, "set-onboarding-step", NOBODY, { step: 1, status: "done" });
    assert.equal(noRow.status, 422);
    assert.equal(noRow.body.error.code, "refused");
  });

  describe("first sign-in (state J17)", () => {
    before(async () => {
      await s.load("J17");
    });

    it("signin answers every caller without a 500: signed out, no access, first sign-in, member", async () => {
      const out = await read(srv.base, "signin");
      assert.equal(out.status, 200);
      assert.equal(signinReadSchema.parse(out.body).data.access, "signed out");
      const no = await read(srv.base, "signin", OUTSIDER);
      assert.equal(no.status, 200);
      assert.deepEqual(signinReadSchema.parse(no.body).data, {
        access: "no access",
        name: null,
        email: "kasper.nimmo@app-test.invalid",
        next: null,
        openSteps: 3
      });
      const first = await readOk("signin", NOBODY, signinReadSchema);
      assert.equal(first.access, "first sign-in");
      assert.equal(first.next, "onboarding");
      await s.db.query(
        "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-zz-nomember', 'zz-nomember', 'nexus', 'Zeno Nomember', null, true)"
      );
      const noTeam = await readOk("signin", "zz-nomember", signinReadSchema);
      assert.equal(noTeam.access, "first sign-in");
      assert.equal(noTeam.name, "Zeno Nomember");
      const saskia = await readOk("signin", SASKIA, signinReadSchema);
      assert.equal(saskia.access, "member");
      assert.equal(saskia.next, "onboarding");
      assert.equal(saskia.openSteps, 3);
      const lena = await readOk("signin", LENA, signinReadSchema);
      assert.equal(lena.next, "home");
    });

    it("onboarding: one statement; the welcome, team, steps and accounts of the drawing", async () => {
      const d = await readOk("onboarding", SASKIA, onboardingReadSchema);
      assert.equal(d.access, "member");
      assert.equal(d.person?.name, "Saskia Delmotte");
      assert.equal(d.person?.team?.name, "Team Harbour");
      assert.equal(d.person?.partner?.name, "Hélène Ter Borcht");
      assert.deepEqual(d.steps, [
        { step: 1, status: "open" },
        { step: 2, status: "open" },
        { step: 3, status: "open" }
      ]);
      assert.equal(d.stepsFinished, 0);
      assert.equal(d.ready, false);
      assert.deepEqual(
        d.accounts.map(a => [a.product, a.state]),
        [
          ["LinkedIn", "not connected"],
          ["LinkedIn Recruiter", "not connected"],
          ["Outlook", "not connected"]
        ]
      );
      assert.equal(d.accountsConnected, 0);
      assert.equal(d.team[0].role, "partner", "the partner leads the team list");
      assert.equal(d.team.find(m => m.memberId === SASKIA)?.signedIn, false);
      assert.equal(d.team.find(m => m.memberId === LENA)?.signedIn, true);
      assert.ok(
        d.team.every(m => ["member-lena", "member-ruben", "member-saskia", "partner-helene"].includes(m.memberId)),
        "only the caller's team"
      );
      assert.ok(d.units.length > 0 && d.units.every(u => u.clients.length > 0));
      assert.equal(d.needCount, 0);
      assert.equal(d.weeklyTargets.interviews, 5);
      const nobody = await readOk("onboarding", NOBODY, onboardingReadSchema);
      assert.equal(nobody.access, "first sign-in");
      assert.equal(nobody.person, null);
      assert.ok(nobody.units.length > 0);
    });

    it("onboarding steps are done, skipped or open, and read back", async () => {
      const one = await act(srv.base, "set-onboarding-step", SASKIA, { step: 1, status: "done" });
      assert.equal(one.status, 200, JSON.stringify(one.body));
      const parsed = actionResultSchema.parse(one.body);
      assert.ok(parsed.ok);
      assert.deepEqual(parsed.changes, [
        { record: "onboarding-step", id: "onb-member-saskia-1", field: "status", before: "open", after: "done" }
      ]);
      assert.deepEqual(one.body.screens, ["onboarding", "home"]);
      assert.equal((await act(srv.base, "set-onboarding-step", SASKIA, { step: 2, status: "skipped" })).status, 200);
      let d = await readOk("onboarding", SASKIA, onboardingReadSchema);
      assert.deepEqual(
        d.steps.map(x => x.status),
        ["done", "skipped", "open"]
      );
      assert.equal(d.stepsFinished, 2);
      assert.equal(d.ready, false);
      assert.equal(d.team.find(m => m.memberId === SASKIA)?.signedIn, true);
      assert.equal((await readOk("signin", SASKIA, signinReadSchema)).next, "onboarding");
      assert.equal((await act(srv.base, "set-onboarding-step", SASKIA, { step: 3, status: "done" })).status, 200);
      d = await readOk("onboarding", SASKIA, onboardingReadSchema);
      assert.deepEqual(
        d.steps.map(x => x.status),
        ["done", "skipped", "done"]
      );
      assert.equal(d.ready, true);
      assert.equal((await readOk("signin", SASKIA, signinReadSchema)).next, "home");
      const reopen = await act(srv.base, "set-onboarding-step", SASKIA, { step: 2, status: "open" });
      assert.equal(reopen.body.changes[0].before, "skipped");
      const bad = await act(srv.base, "set-onboarding-step", SASKIA, { step: 4, status: "done" });
      assert.equal(bad.status, 400);
      assert.equal(bad.body.error.field, "step");
      const { rows } = await s.db.query("select status from onboarding_step where member_id = $1 order by step", [
        LENA
      ]);
      assert.deepEqual(
        rows.map(x => x.status),
        ["done", "done", "done"],
        "another person's steps are untouched"
      );
    });

    it("speed: each read in 0.8 s the first time and 0.3 s after", async () => {
      for (const screen of ["settings", "settings-alerts", "onboarding", "signin"]) {
        const first = await read(srv.base, screen, LENA);
        const second = await read(srv.base, screen, LENA);
        assert.equal(first.status, 200);
        assert.ok(first.ms < 800, `${screen} first read ${first.ms.toFixed(0)} ms`);
        assert.ok(second.ms < 300, `${screen} second read ${second.ms.toFixed(0)} ms`);
        console.log(`[speed] ${screen}: first ${first.ms.toFixed(1)} ms, second ${second.ms.toFixed(1)} ms`);
      }
    });
  });

  it("leaves no scratch database of its own", async () => {
    await srv.close();
    srv = null;
    await s.drop();
    dropped = true;
    assert.deepEqual(
      (await leftovers()).filter(n => n === s.name),
      []
    );
  });
});
