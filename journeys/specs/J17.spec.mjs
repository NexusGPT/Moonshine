/* J17: Connect my accounts and repair one that stopped (docs/JOURNEYS.md J17; rows: docs/test-plan/tests-outreach-team.md).
   Written before the connectors and their Connect windows exist: today the Connections screen draws its own sample accounts
   (LinkedIn, Outlook, CRM, people search) and no window holds a key box, so J17#1 is red at "the cards say connected".
   Every locator carries its source line; a part not built yet says so in its src. */
import { test, expect, step } from "../lib/journey.mjs";

// LOC-BEGIN
const SHEET_LI = ['[data-cn-connect="li"]'];
const LOC = {
  menuConnections: { sel: '.side .nav a.ni[data-go="o01-connections"]', src: "public/app/ui/shell.js:16", screen: "o01-home", pre: [] },
  cards: { sel: ".o01cn-card", src: "public/app/ui/screen-connections.js:474", screen: "o01-connections", pre: [] },
  cardsOff: { sel: ".o01cn-card.off", src: "journeys/seed-drives/drive-connections.mjs:29", screen: "o01-connections&state=connect", pre: [] },
  crmCardOk: { sel: '.o01cn-card[data-cn-acc="bd"].ok', src: "journeys/seed-drives/drive-connections.mjs:29", screen: "o01-connections", pre: [] },
  connectLi: { sel: '[data-cn-connect="li"]', src: "journeys/seed-drives/drive-connections.mjs:31", screen: "o01-connections&state=connect", pre: ["key:Escape"] },
  connectOl: { sel: '[data-cn-connect="ol"]', src: "journeys/seed-drives/drive-connections.mjs:31", screen: "o01-connections&state=connect", pre: ["key:Escape"] },
  connectPd: { sel: '[data-cn-connect="pd"]', src: "public/app/ui/screen-connections.js:405 (the sample draws no People search card with a Connect button: four cards LinkedIn, LinkedIn, Outlook, CRM; listed)", screen: "o01-connections&state=connect", pre: ["key:Escape"] },
  sheet: { sel: ".o01cn-sheet", src: "journeys/seed-drives/drive-connections.mjs:29", screen: "o01-connections&state=connect", pre: [] },
  keyBox: { sel: "[data-cn-key]", src: "not built: the Connect window each connector draws with a key box (public/app/_kit/connect-kit.js, docs/connectors/connect-window.md)", screen: "o01-connections", pre: ['[data-cn-connect="li"]'] },
  windowTest: { sel: "[data-cn-wtest]", src: "not built: the Test button of a connector's own window", screen: "o01-connections", pre: ['[data-cn-connect="li"]'] },
  windowState: { sel: "[data-cn-wstate]", src: "not built: the state line of a connector's own window", screen: "o01-connections", pre: ['[data-cn-connect="li"]'] },
  done: { sel: "[data-cn-done]", src: "journeys/seed-drives/drive-connections.mjs:35", screen: "o01-connections&state=connect", pre: ["key:Escape","[data-cn-connect=\"ol\"]",".o01cn-sheet footer [data-cn-next]",".o01cn-sheet footer [data-cn-next]"] },
  cardFresh: { sel: ".o01cn-card.fresh", src: "journeys/seed-drives/drive-connections.mjs:35", screen: "o01-connections&state=connect", pre: ["key:Escape","[data-cn-connect=\"ol\"]",".o01cn-sheet footer [data-cn-next]",".o01cn-sheet footer [data-cn-next]","[data-cn-done]"] },
  workNow: { sel: "[data-cc-count]", src: "journeys/seed-drives/drive-connections.mjs:39", screen: "o01-connections", pre: [] },
  today: { sel: ".o01cn-today", src: "journeys/seed-drives/drive-connections.mjs:41", screen: "o01-connections", pre: [] },
  testBanner: { sel: ".o01cn-ban.run", src: "journeys/seed-drives/drive-connections.mjs:38", screen: "o01-connections", pre: ["key:t"] },
  testLines: { sel: ".o01cn-tl", src: "journeys/seed-drives/drive-connections.mjs:40", screen: "o01-connections", pre: ["key:t"] },
  toast: { sel: ".toast, #toast", src: "journeys/seed-drives/drive-connections.mjs:39", screen: "o01-connections", pre: [] },
  todayEvent: { sel: ".o01cn-today .o01cn-evr b", src: "journeys/seed-drives/drive-connections.mjs:41", screen: "o01-connections", pre: [] },
  banBad: { sel: ".o01cn-ban.bad", src: "journeys/seed-drives/drive-connections.mjs:40 (shown by the sample's own state \"down\", not by a stopped account)", screen: "o01-connections&state=failing", pre: [] },
  cardDown: { sel: ".o01cn-card.down", src: "journeys/seed-drives/drive-connections.mjs:38", screen: "o01-connections&state=failing", pre: [] },
  waits: { sel: ".o01cn-w.dn", src: "journeys/seed-drives/drive-connections.mjs:45", screen: "o01-connections&state=failing", pre: [] },
  repair: { sel: ".o01cn-ban [data-cn-repair]", src: "journeys/seed-drives/drive-connections.mjs:41", screen: "o01-connections&state=failing", pre: [] },
  repairNext: { sel: ".o01cn-sheet footer [data-cn-next]", src: "journeys/seed-drives/drive-connections.mjs:47", screen: "o01-connections&state=failing", pre: [".o01cn-ban [data-cn-repair]"] },
  repairWhy: { sel: ".o01cn-why b", src: "journeys/seed-drives/drive-connections.mjs:47", screen: "o01-connections&state=failing", pre: [".o01cn-ban [data-cn-repair]"] },
  repairResults: { sel: ".o01cn-pane .o01cn-res > div", src: "journeys/seed-drives/drive-connections.mjs:38", screen: "o01-connections&state=failing", pre: [".o01cn-ban [data-cn-repair]",".o01cn-sheet footer [data-cn-next]"] },
  cardFixed: { sel: ".o01cn-card.fixed", src: "journeys/seed-drives/drive-connections.mjs:45", screen: "o01-connections&state=failing", pre: [".o01cn-ban [data-cn-repair]",".o01cn-sheet footer [data-cn-next]",".o01cn-sheet footer [data-cn-next]","[data-cn-done]"] },
  histLi: { sel: '[data-cn-hist="li"]', src: "journeys/seed-drives/drive-connections.mjs:51", screen: "o01-connections", pre: [] },
  heatRows: { sel: ".o01cn-heat .o01cn-hr:not(.ax)", src: "journeys/seed-drives/drive-connections.mjs:51", screen: "o01-connections", pre: ["[data-cn-hist=\"li\"]"] },
  events: { sel: "[data-cn-ev]", src: "journeys/seed-drives/drive-connections.mjs:51", screen: "o01-connections", pre: ["[data-cn-hist=\"li\"]"] },
  eventStopped: { sel: '[data-cn-ev]:has-text("Stopped")', src: "journeys/seed-drives/drive-connections.mjs:51", screen: "o01-connections", pre: ["[data-cn-hist=\"li\"]"] },
  eventPanel: { sel: "aside.o01cn-pn", src: "journeys/seed-drives/drive-connections.mjs:54", screen: "o01-connections", pre: ["[data-cn-hist=\"li\"]","[data-cn-ev]:has-text(\"Stopped\")"] },
  tabTeam: { sel: '[data-cn-tab="team"]', src: "journeys/seed-drives/drive-connections.mjs:56", screen: "o01-connections", pre: [] },
  signInNotBuilt: { sel: "app.signIn", src: "not built: sign-in (runner part L3, docs/TEST-PLAN.md)", screen: "none", pre: [] },
};
// LOC-END
const at = (page, k) => page.locator(LOC[k].sel);
let MSG = "";
// every wait for a screen element is inside an expect() with the row's message (rule T14), also the one before a click or a fill
const go = async (loc) => { await expect(loc, MSG).toBeVisible(); await loc.click(); };
const put = async (loc, text) => { await expect(loc, MSG).toBeVisible(); await loc.fill(text); };
const SAYS_CONNECTED = "J17: expected: the cards say connected";

test("J17: Connect my accounts and repair one that stopped", async ({ page, app, ids, plant }) => {
  const n = ids.next();
  // plant at the head: first use for R1 (no account connected), the CRM set for the installation (screen-connections.js:52)
  const acc = (kind, state) => ({ kind, state, real: false, paused: false, lim: [80, 150, 150], rules: { spread: true, wait: true } });
  await plant.state("x.connections", { v: 1, d: { accounts: { li: acc("linkedin", "off"), ol: acc("outlook", "off"), bd: acc("crm", "ok"), pd: acc("people", "off") }, log: [], range: "7 days", team: `invented-${n}` } });
  const stored = async () => (await plant.sql("select value from app_state where key = 'x.connections'"))[0].value.d;

  await step("J17#1", async () => {
    MSG = "J17: expected: the cards say connected";
    // entry: side menu Setup > Connections (shell.js:14), first use of ilse@example.com
    if (typeof app.signIn === "function") await app.signIn(page, "R1");
    else await page.goto("/app/ui/index.html");
    await go(at(page, "menuConnections"));
    await expect(at(page, "cardsOff"), "J17: expected: the cards say connected (before: messaging and people search not connected)").not.toHaveCount(0);
    await expect(at(page, "crmCardOk"), "J17: expected: the cards say connected (the CRM set for the installation)").toHaveCount(1);
    await expect(at(page, "sheet"), "J17: expected: the cards say connected (absent before Connect)").toHaveCount(0);
    await go(at(page, "connectLi"));
    // the window the connector draws: a key box, Test and a state line (a part not built yet: red today)
    await expect(at(page, "keyBox"), SAYS_CONNECTED).toHaveCount(1);
    await expect(at(page, "windowTest"), SAYS_CONNECTED).toBeVisible();
    await expect(at(page, "windowState"), SAYS_CONNECTED).toBeVisible();
    await put(page.locator("[data-cn-key]"), "invented-key-0000");
    await go(at(page, "windowTest"));
    await go(at(page, "done"));
    await go(at(page, "connectPd"));
    await put(page.locator("[data-cn-key]"), "invented-key-0001");
    await go(at(page, "windowTest"));
    await go(at(page, "done"));
    await expect(page.locator(".o01cn-card.ok"), SAYS_CONNECTED).toHaveCount(3);
    await page.reload();
    await expect(page.locator(".o01cn-card.ok"), SAYS_CONNECTED).toHaveCount(3);
    const d = await stored();
    expect(["ok", "fresh", "fixed"], "J17: expected: the cards say connected (data home x.connections: messaging connected)").toContain(d.accounts.li.state);
    expect(["ok", "fresh", "fixed"], "J17: expected: the cards say connected (data home x.connections: people search connected)").toContain(d.accounts.pd.state);
  });

  await step("J17#2", async () => {
    MSG = "J17: expected: the test starts";
    await expect(at(page, "cards"), "J17: expected: the test starts (one card per account)").toHaveCount(4);
    await expect(at(page, "workNow").first(), "J17: expected: the test starts (What works now)").toBeVisible();
    await expect(at(page, "today"), "J17: expected: the test starts (Today)").toBeVisible();
    await expect(at(page, "testBanner"), "J17: expected: the test starts (absent before T)").toHaveCount(0);
    await page.keyboard.press("t");
    await expect(at(page, "testBanner"), "J17: expected: the test starts").toHaveCount(1);
  });

  await step("J17#3", async () => {
    MSG = "J17: expected: a toast at the end";
    expect(typeof app.journal?.calls, "J17#3: needs the runner part L9: the journal of the outside calls the server made, per connector").toBe("function");
    await expect(at(page, "testLines"), "J17: expected: a toast at the end (the checks running per card)").not.toHaveCount(0);
    await expect(at(page, "testBanner"), "J17: expected: a toast at the end (the test ends by itself)").toHaveCount(0, { timeout: 15000 });
    await expect(at(page, "toast").first(), "J17: expected: a toast at the end").toContainText("checks passed");
    await expect(at(page, "todayEvent").first(), "J17: expected: a toast at the end (the message check is a dry run: nothing was sent)").toContainText("Nothing was sent");
    expect((await app.journal.calls("messaging")).length, "J17: expected: a toast at the end (no send in the journal)").toBe(0);
    const d = await stored();
    expect(d.log.length, "J17: expected: a toast at the end (data home x.connections: a check per card)").toBeGreaterThan(0);
  });

  await step("J17#4", async () => {
    MSG = "J17: expected: the repair steps";
    expect(typeof app.standIn?.service, "J17#4: needs the runner part L5: a stand-in outside service on 127.0.0.1 for a connector (messaging account that can be told to stop and start)").toBe("function");
    expect(typeof app.clock?.runJob, "J17#4: needs the runner part L7: the app's clock and timer (run the hourly connection check now)").toBe("function");
    const messaging = await app.standIn.service("messaging", {});
    await messaging.stop();
    await app.clock.runJob("connections-hourly-check");
    await page.reload();
    await expect(at(page, "banBad"), "J17: expected: the repair steps (a banner with what waits)").toHaveCount(1);
    await expect(at(page, "cardDown"), "J17: expected: the repair steps (a red card)").not.toHaveCount(0);
    await expect(at(page, "waits").first(), "J17: expected: the repair steps (abilities marked Waits)").toBeVisible();
    await expect(page.locator(".o01cn-card.down.ok"), "J17: expected: the repair steps (the card does not say connected)").toHaveCount(0);
    await expect(at(page, "sheet"), "J17: expected: the repair steps (absent before Repair)").toHaveCount(0);
    await go(at(page, "repair"));
    await expect(at(page, "repairWhy"), "J17: expected: the repair steps").toBeVisible();
  });

  await step("J17#5", async () => {
    MSG = "J17: expected: the card says connected";
    expect(typeof app.standIn?.service, "J17#5: needs the runner part L5: a stand-in outside service on 127.0.0.1 for a connector (messaging account that can be told to stop and start)").toBe("function");
    const messaging = await app.standIn.service("messaging", {});
    await messaging.start();
    await go(at(page, "repairNext"));
    await expect(at(page, "repairResults"), "J17: expected: the card says connected (the test runs by itself)").not.toHaveCount(0);
    await go(at(page, "repairNext"));
    await go(at(page, "done"));
    await expect(at(page, "cardFixed"), "J17: expected: the card says connected").not.toHaveCount(0);
    await expect(at(page, "banBad"), "J17: expected: the card says connected (the banner is gone)").toHaveCount(0);
    await page.reload();
    await expect(at(page, "banBad"), "J17: expected: the card says connected (after a reload)").toHaveCount(0);
    const d = await stored();
    expect(["ok", "fresh", "fixed"], "J17: expected: the card says connected (data home x.connections: connected again)").toContain(d.accounts.li.state);
    expect(JSON.stringify(d.log), "J17: expected: the card says connected (data home x.connections: the stop and the repair as events)").toMatch(/stop/i);
  });

  await step("J17#6", async () => {
    MSG = "J17: expected: the stop and its repair in the history";
    await go(at(page, "histLi"));
    await expect(at(page, "heatRows"), "J17: expected: the stop and its repair in the history (the hourly checks of one account)").toHaveCount(1);
    await expect(at(page, "events").filter({ hasText: "Stopped" }), "J17: expected: the stop and its repair in the history").not.toHaveCount(0);
    await expect(at(page, "eventPanel"), "J17: expected: the stop and its repair in the history (absent before the click)").toHaveCount(0);
    await go(at(page, "eventStopped"));
    await expect(at(page, "eventPanel"), "J17: expected: the stop and its repair in the history (the stop beside the list)").toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(at(page, "eventPanel"), "J17: expected: the stop and its repair in the history (Escape closes it)").toHaveCount(0);
  });
});
