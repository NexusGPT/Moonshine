/* Self-test of the runner part L3, app.signIn(page, account) and app.secondPerson(account). The tests of this file
   run in order on the run's one app and scratch database: the first makes the run's first account.
   Expected: every test passes EXCEPT "an invited second person through the real sign-in", which stays red until an
   invitation exists (no part of the app holds an invited e-mail yet: core-identity HANDOFF, bar d). */

import assert from "node:assert/strict";
import { test, expect, step } from "../journey.ts";

const settingsStatus = async (page, base) => (await page.request.get(`${base}/api/screens/settings`)).status();

test("self-test L3: signed in as the first account, administrator and team lead, through the real sign-in", async ({
  app,
  page,
  plant
}) => {
  await step("SELF#1", "the runner offers app.signIn", async () => {
    expect(typeof app.signIn, "self-test L3: app.signIn is a function").toBe("function");
  });
  await step(
    "SELF#2",
    "signs in A0 through the library's sign-up, the Welcome team and the browser's cookie",
    async () => {
      expect(await settingsStatus(page, app.url), "self-test L3: signed out before").toBe(401);
      const who = await app.signIn(page, "A0");
      expect(who.way, "self-test L3: the real sign-in").toBe("real");
      expect(await settingsStatus(page, app.url), "self-test L3: the page's context is signed in").toBe(200);
      const s = await (await page.request.get(`${app.url}/api/auth/get-session`)).json();
      expect(
        [s?.user?.email, s?.user?.role, s?.user?.administrator],
        "self-test L3: the session is A0's, team lead and administrator"
      ).toEqual(["noor@example.com", "lead", true]);
      const rows = await plant.sql(
        "select ms.role from member m join membership ms on ms.member_id = m.id where m.name = $1",
        ["Noor Example"]
      );
      expect(
        rows.map(r => r.role),
        "self-test L3: the Welcome address made A0 the team lead of the first team"
      ).toEqual(["partner"]);
    }
  );
  await step("SELF#3", "signs A0 in again on a fresh context: the account is kept, no second team", async () => {
    await page.context().clearCookies();
    expect(await settingsStatus(page, app.url), "self-test L3: no cookie, signed out").toBe(401);
    const again = await app.signIn(page, "A0");
    expect(again.way, "self-test L3: the real sign-in again").toBe("real");
    expect(await settingsStatus(page, app.url), "self-test L3: signed in again").toBe(200);
    const teams = await plant.sql("select count(*)::int as n from team where not sample");
    expect(teams[0].n, "self-test L3: one team").toBe(1);
  });
});

test("self-test L3: signed out", async ({ app, page }) => {
  await step("SELF#4", "signs A0 in, then out: the app answers 401 again", async () => {
    expect(typeof app.signOut, "self-test L3: app.signOut is a function").toBe("function");
    await app.signIn(page, "A0");
    expect(await settingsStatus(page, app.url), "self-test L3: signed in").toBe(200);
    await app.signOut(page);
    expect(await settingsStatus(page, app.url), "self-test L3: signed out after app.signOut").toBe(401);
  });
});

test("self-test L3: a wrong password is refused", async ({ app, page }) => {
  await step("SELF#5", "signs A0 in with a wrong password: refused, still signed out", async () => {
    let said = "";
    try {
      await app.signIn(page, "A0", { password: "invented-wrong-password" });
    } catch (e) {
      said = String(e.message);
    }
    expect(said, "self-test L3: the refusal says the sign-in was refused").toMatch(/refused/);
    expect(await settingsStatus(page, app.url), "self-test L3: still signed out").toBe(401);
  });
});

test("self-test L3: the fixture way for a cast person the real sign-in cannot make", async ({ app, page, plant }) => {
  await step(
    "SELF#6",
    "signs L1 in through the test identity: a second team lead of A0's team, named as the cast says",
    async () => {
      expect(typeof app.signIn, "self-test L3: app.signIn is a function").toBe("function");
      const who = await app.signIn(page, "L1");
      expect(
        who.way,
        "self-test L3: L1 needs the fixture way (an invitation makes a member, never a second team lead)"
      ).toBe("fixture");
      expect(await settingsStatus(page, app.url), "self-test L3: L1 signed in").toBe(200);
      const rows = await plant.sql(
        "select m.name, ms.role from member m join membership ms on ms.member_id = m.id where m.name = $1",
        ["Bram Tollen"]
      );
      expect(rows, "self-test L3: L1 is a team lead (partner) of the first team").toEqual([
        { name: "Bram Tollen", role: "partner" }
      ]);
    }
  );
  await step("SELF#7", "a second signed-in person in a context of its own", async () => {
    expect(typeof app.secondPerson, "self-test L3: app.secondPerson is a function").toBe("function");
    assert.ok(app.secondPerson);
    const other = await app.secondPerson("R2");
    expect(other.page.context() === page.context(), "self-test L3: another browser context").toBe(false);
    expect(await settingsStatus(other.page, app.url), "self-test L3: R2 signed in in its own context").toBe(200);
    expect(await settingsStatus(page, app.url), "self-test L3: L1 still signed in in the first context").toBe(200);
  });
});

test("self-test L3: an invited person on an empty installation never becomes its administrator", async ({
  app,
  page,
  repoCopy
}) => {
  await step("SELF#9", "on a fresh copy, R1 signs in first: A0 is made first, R1 is a recruiter", async () => {
    const copy = repoCopy();
    const fs = await import("node:fs");
    const file = `${copy}/moonshine.settings.yaml`;
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^(\s*sign-in:\s*)fixture\b/m, "$1local")); // as the runner's own app: the local sign-in
    const started = await app.startCopy(copy, { settings: file });
    const who = await app.signIn(page, "R1", { url: started.url });
    expect(who.way, "self-test L3: the real way").toBe("real");
    const s = await (await page.request.get(`${started.url}/api/auth/get-session`)).json();
    expect(
      [s?.user?.email, s?.user?.role, s?.user?.administrator],
      "self-test L3: R1 is a recruiter, not the administrator"
    ).toEqual(["ilse@example.com", "recruiter", false]);
  });
});

test("self-test L3: an invited second person through the real sign-in", async ({ app, page, plant }) => {
  await step(
    "SELF#8",
    "A0 invites R1's e-mail on the Team side; R1 signs up through the real sign-in and is a recruiter of A0's team",
    async () => {
      let said = "";
      let who: Awaited<ReturnType<typeof app.signIn>> | null = null;
      try {
        who = await app.signIn(page, "R1", { way: "real" });
      } catch (e) {
        said = String(e.message);
      }
      expect(who?.way ?? said, "self-test L3: an invited person signs up through the real sign-in").toBe("real");
      const s = await (await page.request.get(`${app.url}/api/auth/get-session`)).json();
      expect(
        [s?.user?.email, s?.user?.role, s?.user?.administrator],
        "self-test L3: the session is R1's, a recruiter, not administrator"
      ).toEqual(["ilse@example.com", "recruiter", false]);
      const rows = await plant.sql(
        "select m.name, ms.role, t.partner_id = a0.id as in_a0_team from member m join membership ms on ms.member_id = m.id join team t on t.id = ms.team_id join member a0 on a0.name = 'Noor Example' where m.name = $1",
        ["Ilse Marvent"]
      );
      expect(rows, "self-test L3: R1 is a member (recruiter) of A0's team").toEqual([
        { name: "Ilse Marvent", role: "member", in_a0_team: true }
      ]);
    }
  );
});
