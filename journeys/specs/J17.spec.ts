/* J17: Connect my accounts and repair one that stopped (docs/JOURNEYS.md J17; rows: docs/test-plan/tests-outreach-team.md).
   The Connections screen draws one row per connector of the settings file (GET /api/v3/connections, connector-row.ts); its one
   button opens the connector's own window (connector-window.ts, connect-kit.js), where a key is typed and tested.
   Every locator carries its source line; a part not built yet says so in its src. */
import { test, expect, step } from "../lib/journey.ts";

// LOC-BEGIN
const LOC = {
  menuConnections: {
    sel: '.side .nav [data-go="o01-connections"]',
    src: "public/app/ui/shell.ts:14",
    screen: "o01-home",
    pre: []
  },
  tiles: {
    sel: "[data-cx-tile]",
    src: "public/app/ui/connector-row.ts (one row per connector of the settings file)",
    screen: "o01-connections",
    pre: []
  },
  tileOf: {
    sel: kind => `[data-cx-tile^="${kind}/"]`,
    src: 'public/app/ui/connector-row.ts (aria-label "<name>: <state>")',
    screen: "o01-connections",
    pre: []
  },
  open: {
    sel: kind => `[data-cx-open^="${kind}/"]`,
    src: "public/app/ui/connector-row.ts (the one button of a row: Connect, Change, Try again or Reconnect)",
    screen: "o01-connections",
    pre: []
  },
  windowFrame: {
    sel: "[data-ck-veil]",
    src: "public/app/_kit/connect-kit.js (the kit's pop-up frame)",
    screen: "o01-connections",
    pre: []
  },
  windowTest: {
    sel: "[data-ck-veil] .ck-test",
    src: "public/app/_kit/connect-kit.js testButton",
    screen: "o01-connections",
    pre: []
  },
  sheet: { sel: "[data-ck-veil]", src: "public/app/_kit/connect-kit.js", screen: "o01-connections", pre: [] },
  testBanner: {
    sel: "[data-cx-all][disabled]",
    src: 'public/app/ui/screen-connections.ts:211 ("Testing N of M" while Test all runs)',
    screen: "o01-connections",
    pre: ["key:t"]
  },
  testLines: {
    sel: "[data-cx-open][disabled], [data-cx-all][disabled]",
    src: "public/app/ui/connector-row.ts (the row under test: its button waits), screen-connections.ts (Test all)",
    screen: "o01-connections",
    pre: ["key:t"]
  },
  toast: { sel: "#toast", src: "public/app/_kit/app.ts:374", screen: "o01-connections", pre: [] },
  todayEvent: {
    sel: "[data-cx-ev]",
    src: "public/app/ui/screen-connections.ts:315",
    screen: "o01-connections",
    pre: []
  },
  rowDown: {
    sel: '[data-cx-tile^="messaging/"][aria-label$=": Stopped"]',
    src: "public/app/ui/connector-row.ts (a stopped account: why, and what is on hold)",
    screen: "o01-connections",
    pre: []
  },
  cardFixed: {
    sel: '[data-cx-tile^="messaging/"][aria-label$=": Connected"]',
    src: "public/app/ui/screen-connections.ts:273 (the repaired account says connected)",
    screen: "o01-connections",
    pre: []
  },
  heatRows: {
    sel: "[data-cx-heat]",
    src: "public/app/ui/screen-connections.ts:306 (the hourly checks of 7 days of one account)",
    screen: "o01-connections",
    pre: []
  },
  events: { sel: "[data-cx-ev]", src: "public/app/ui/screen-connections.ts:315", screen: "o01-connections", pre: [] },
  eventStopped: {
    sel: '[data-cx-ev]:has-text("Stopped")',
    src: "public/app/ui/screen-connections.ts:315",
    screen: "o01-connections",
    pre: []
  },
  eventPanel: {
    sel: "[data-cx-ev-open]",
    src: "public/app/ui/screen-connections.ts:316",
    screen: "o01-connections",
    pre: []
  }
};
// LOC-END
const at = (page, k, arg?) => page.locator(typeof LOC[k].sel === "function" ? LOC[k].sel(arg) : LOC[k].sel);
let MSG = "";
// every wait for a screen element is inside an expect() with the row's message (rule T14), also the one before a click or a fill
const go = async loc => {
  await expect(loc, MSG).toBeVisible();
  await loc.click();
};
const put = async (loc, text) => {
  await expect(loc, MSG).toBeVisible();
  await loc.fill(text);
};
const SAYS_CONNECTED = "J17: expected: the cards say connected";

test("J17: Connect my accounts and repair one that stopped", async ({ page, app, ids, plant }) => {
  const n = ids.next();
  // plant after the sign-in: first use for R1 (no account connected), the CRM set for the installation (screen-connections.ts:52).
  // x.connections is the person's own document: one row per person, "own/<user id>/x.connections" (server/app/routes/v3/state.ts PERSONAL)
  const acc = (kind, state) => ({
    kind,
    state,
    real: false,
    paused: false,
    lim: [80, 150, 150],
    rules: { spread: true, wait: true }
  });
  let KEY: string | null = null;
  const plantOwn = async email => {
    const u = (await plant.sql('select id from "user" where lower(email) = $1', [email]))[0];
    expect(u, `J17: expected: the cards say connected (the account of ${email} exists after the sign-in)`).toBeTruthy();
    KEY = `own/${encodeURIComponent(u.id)}/x.connections`;
    await plant.doc(KEY, {
      accounts: {
        li: acc("linkedin", "off"),
        ol: acc("outlook", "off"),
        bd: acc("crm", "ok"),
        pd: acc("people", "off")
      },
      log: [],
      range: "7 days",
      team: `invented-${n}`
    });
  };
  const stored = async () => (await plant.sql("select value from app_state where key = $1", [KEY]))[0].value.d;

  await step("J17#1", async () => {
    MSG = "J17: expected: the cards say connected";
    // entry: side menu Setup > Connections (shell.ts:14), first use of ilse@example.com
    if (typeof app.signIn === "function") {
      const who = await app.signIn(page, "R1", { stay: true });
      await plantOwn(who.email);
    }
    await page.goto("/app/ui/index.html");
    await go(at(page, "menuConnections"));
    // the account a recruiter connects: messaging (the fixture connector). The sample people search reaches no outside
    // account (noAccount): it says "Sample data" from the start, though the planted own account pd is "off" (issue 1.4)
    const ACCOUNTS = ["messaging"];
    const says = (kind, state) => at(page, "tileOf", kind).and(page.locator(`[aria-label$=": ${state}"]`));
    const saysConnected = kind => says(kind, "Connected");
    await expect(at(page, "tiles"), MSG).not.toHaveCount(0);
    // the page counts its groups, and draws each connector once
    const counts = await page.locator("section:has([data-cx-tile]) [data-cx-n]").allTextContents();
    await expect(at(page, "tiles"), `${MSG} (each connector once)`).toHaveCount(
      counts.reduce((a, n) => a + Number(n), 0)
    );
    await expect(
      saysConnected("messaging"),
      "J17: expected: the cards say connected (before: messaging not connected)"
    ).toHaveCount(0);
    await expect(
      says("people-search", "Sample data"),
      "J17: expected: the cards say connected (the sample people search: invented data, no account to connect)"
    ).toHaveCount(1);
    await expect(
      says("crm", "Sample data"),
      "J17: expected: the cards say connected (the installation's CRM is the sample one)"
    ).toHaveCount(1);
    await expect(at(page, "sheet"), "J17: expected: the cards say connected (absent before Connect)").toHaveCount(0);
    for (const [i, kind] of ACCOUNTS.entries()) {
      // the row's button opens the connector's own window, on the spot (its boxes, Connect, a state line)
      await expect(at(page, "open", kind), SAYS_CONNECTED).toHaveText("Connect");
      await go(at(page, "open", kind));
      await expect(at(page, "windowFrame"), SAYS_CONNECTED).toBeVisible();
      if (i === 0) {
        // Escape closes the connector's own window; Connect opens it again
        await page.keyboard.press("Escape");
        await expect(at(page, "windowFrame"), `${SAYS_CONNECTED} (Escape closes the window)`).toHaveCount(0);
        await go(at(page, "open", kind));
        await expect(at(page, "windowFrame"), SAYS_CONNECTED).toBeVisible();
      }
      const windowKey = at(page, "windowFrame").locator("input[type=password]");
      if (await windowKey.count()) await put(windowKey, `invented-key-000${i}`);
      await go(at(page, "windowTest"));
      await expect(at(page, "windowFrame"), SAYS_CONNECTED).toHaveCount(0);
      await expect(saysConnected(kind), SAYS_CONNECTED).toHaveCount(1);
    }
    await page.reload();
    for (const kind of ACCOUNTS) await expect(saysConnected(kind), SAYS_CONNECTED).toHaveCount(1);
    await expect(says("people-search", "Sample data"), SAYS_CONNECTED).toHaveCount(1);
    // read until the page's write has landed (the store writes a moment after the change)
    await expect
      .poll(async () => ["ok", "fresh", "fixed"].includes((await stored()).accounts.li.state), {
        message: "J17: expected: the cards say connected (data home x.connections: messaging connected)"
      })
      .toBe(true);
  });

  await step("J17#2", async () => {
    MSG = "J17: expected: the test starts";
    for (const kind of ["messaging", "people-search", "crm"])
      await expect(at(page, "tileOf", kind), "J17: expected: the test starts (one card per account)").toHaveCount(1);
    await expect(at(page, "testBanner"), "J17: expected: the test starts (absent before T)").toHaveCount(0);
    await page.keyboard.press("t");
    await expect(at(page, "testBanner"), "J17: expected: the test starts").toHaveCount(1);
  });

  await step("J17#3", async () => {
    MSG = "J17: expected: a toast at the end";
    expect(
      typeof app.journal?.calls,
      "J17#3: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    await expect(
      at(page, "testLines"),
      "J17: expected: a toast at the end (the checks running per card)"
    ).not.toHaveCount(0);
    await expect(at(page, "testBanner"), "J17: expected: a toast at the end (the test ends by itself)").toHaveCount(0, {
      timeout: 15000
    });
    await expect(at(page, "toast").first(), "J17: expected: a toast at the end").toContainText("tested: all connected");
    // the line of the message check (the tests of Test all end in any order, so it is not always the newest line)
    await expect(
      at(page, "todayEvent").filter({ hasText: "Nothing was sent" }).first(),
      "J17: expected: a toast at the end (the message check sent nothing, and says so)"
    ).toBeVisible();
    expect(
      (await app.journal?.calls("messaging"))?.length,
      "J17: expected: a toast at the end (no send in the journal)"
    ).toBe(0);
    await expect
      .poll(async () => (await stored()).log.length, {
        message: "J17: expected: a toast at the end (data home x.connections: a check per card)"
      })
      .toBeGreaterThan(0); // read until the page's write has landed
  });

  await step("J17#4", async () => {
    MSG = "J17: expected: the repair steps";
    expect(
      typeof app.standIn?.service,
      "J17#4: needs the runner part L5: a stand-in outside service on 127.0.0.1 for a connector (messaging account that can be told to stop and start)"
    ).toBe("function");
    expect(
      typeof app.clock?.runJob,
      "J17#4: needs the runner part L7: the app's clock and timer (run the hourly connection check now)"
    ).toBe("function");
    const messaging = await app.standIn.service("messaging", {});
    await messaging.stop();
    await app.clock?.runJob?.("connections-hourly-check");
    await page.reload();
    await expect(at(page, "rowDown"), "J17: expected: the repair steps (the row says it stopped)").toHaveCount(1);
    await expect(at(page, "rowDown"), "J17: expected: the repair steps (what is on hold)").toContainText(
      "On hold: messages, replies"
    );
    await expect(at(page, "open", "messaging"), MSG).toHaveText("Reconnect");
    await expect(at(page, "sheet"), "J17: expected: the repair steps (absent before Reconnect)").toHaveCount(0);
    await go(at(page, "open", "messaging"));
    await expect(at(page, "windowFrame"), "J17: expected: the repair steps (its window opens)").toBeVisible();
  });

  await step("J17#5", async () => {
    MSG = "J17: expected: the card says connected";
    expect(
      typeof app.standIn?.service,
      "J17#5: needs the runner part L5: a stand-in outside service on 127.0.0.1 for a connector (messaging account that can be told to stop and start)"
    ).toBe("function");
    const messaging = await app.standIn.service("messaging", {});
    await messaging.start();
    await go(at(page, "windowTest"));
    await expect(at(page, "windowFrame"), MSG).toHaveCount(0);
    await expect(at(page, "cardFixed"), "J17: expected: the card says connected").not.toHaveCount(0);
    await page.reload();
    await expect(at(page, "cardFixed"), "J17: expected: the card says connected (after a reload)").not.toHaveCount(0);
    // read until the page's write has landed (the store writes a moment after the change)
    await expect
      .poll(async () => ["ok", "fresh", "fixed"].includes((await stored()).accounts.li.state), {
        message: "J17: expected: the card says connected (data home x.connections: connected again)"
      })
      .toBe(true);
    await expect
      .poll(async () => JSON.stringify((await stored()).log), {
        message: "J17: expected: the card says connected (data home x.connections: the stop and the repair as events)"
      })
      .toMatch(/stop/i);
  });

  await step("J17#6", async () => {
    MSG = "J17: expected: the stop and its repair in the history";
    await expect(
      at(page, "heatRows"),
      "J17: expected: the stop and its repair in the history (the hourly checks of one account)"
    ).toHaveCount(1);
    await expect(
      at(page, "events").filter({ hasText: "Stopped" }),
      "J17: expected: the stop and its repair in the history"
    ).not.toHaveCount(0);
    await expect(
      at(page, "eventPanel"),
      "J17: expected: the stop and its repair in the history (absent before the click)"
    ).toHaveCount(0);
    await go(at(page, "eventStopped"));
    await expect(
      at(page, "eventPanel"),
      "J17: expected: the stop and its repair in the history (the stop beside the list)"
    ).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(
      at(page, "eventPanel"),
      "J17: expected: the stop and its repair in the history (Escape closes it)"
    ).toHaveCount(0);
  });
});
