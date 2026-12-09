/* J23: Reach any need from the side bar, by client (docs/JOURNEYS.md; rows in docs/test-plan/tests-needs.md).
   Written before the parts it needs exist: today it is red at J23#1 ("J23: expected: the client unfolds").
   Invented data only: people from sample/roster.json (P01 to P10 in its order), clients from sample/invented-names.json.
   Sign-in (runner part L3) does not exist yet: as rule T4 says, the test opens the app as it is today.
   Locators come from the real side bar (public/app/ui/shell.js) and journeys/seed-drives/drive-sidebar.mjs. */

import { test, expect, step } from "../lib/journey.mjs";

/* L:start  locator table: name: [selector, view, source, flag, act]  (the probe reads it) */
const V = "o01-home";
const L = {
  bar:          [".side", V, "drive-sidebar.mjs:47"],
  groupHead:    [".o01cl-h b", V, "drive-sidebar.mjs:125"],
  outreach:     [".side .nav .glabel", V, "drive-sidebar.mjs:49"],
  clientLine:   [".o01cl-c", V, "drive-sidebar.mjs:52"],
  clientName:   [".o01cl-c .nm", V, "drive-sidebar.mjs:123"],
  clientChev:   [".o01cl-c .chv", V, "drive-sidebar.mjs:77"],
  needLine:     [".o01cl-n", V, "drive-sidebar.mjs:80"],
  infoLine:     [".o01cl-k", V, "drive-sidebar.mjs:56"],
  infoReplies:  ['.o01cl-k[data-sb-k="replies"]', V, "drive-sidebar.mjs:101"],
  infoPeople:   ['.o01cl-k[data-sb-k="people"]', V, "drive-sidebar.mjs:86"],
  infoReview:   ['.o01cl-k[data-sb-k="review"]', V, "drive-sidebar.mjs:104"],
  infoRun:      ['.o01cl-k[data-sb-k="run"]', V, "drive-sidebar.mjs:86"],
  newForClient: [".o01cl-c .add", V, "drive-sidebar.mjs:97"],
  collapse:     ['.side [data-act="collapse"]', V, "drive-sidebar.mjs:154"],
  collapsedClients: [".o01clm", V, "drive-sidebar.mjs:158", "after: the bar is collapsed", '.side [data-act="collapse"]'],
  topSearch:    [".side .sfield", V, "drive-sidebar.mjs:114"],
  results:      ["#cl .o01sx-r", V, "drive-sidebar.mjs:115", "after: a word is typed in the top search (the probe types nothing)"],
  newNeedFlow:  [".o01nn-cl", "o01-newneed", "drive-newneed.mjs"],
  newNeedPicked:[".o01nn-cl.on", "o01-newneed", "drive-sidebar.mjs:97", "after: the flow is opened by the plus of a client line"],
  needTitle:    [".o01nh h1", "o01-need&tab=people", "drive-need.mjs:79"],
  row:          [".o01tb.ppl [data-t-row]", "o01-need&tab=people", "drive-need.mjs:20"],
};
/* L:end */
const sel = (k) => L[k][0];

// T14: an action waits inside an expect with the step's message, so a missing part shows that message, never a bare time-out.
const hit = async (loc, m, method, ...args) => { await (method === "setInputFiles" ? expect(loc, m).toBeAttached() : expect(loc, m).toBeVisible()); await loc[method](...args); };

test("J23: Reach any need from the side bar, by client", async ({ page, app, ids, plant }) => {
  const people = plant.roster().people;
  const [n1, n2, n3] = ids.take(3);
  const mk = (id, title, client, team, found) => ({ uid: `need-${id}`, need: title, client, clientTeam: team, own: ["Ilse Marvent"], closes: "2027-03-31", state: "searching", mine: true, found, note: "invented record for journey J23" });
  await plant.doc("x.needs", [mk(n1, "Data engineer", "Brivane Group", "Data platform", 10), mk(n2, "Backend developer", "Brivane Group", "Platform", 3), mk(n3, "Product analyst", "Ibervane NV", "Analytics", 4)]);
  // two replies wait on N1: P04 and P06
  await plant.doc("x.inbox", [{ need: `need-${n1}`, person: people[3].name, text: "invented reply" }, { need: `need-${n1}`, person: people[5].name, text: "invented reply" }]);
  await plant.doc("x.ui", {});
  const client = (name) => page.locator(sel("clientLine")).filter({ hasText: name }).first();
  const needLine = (title) => page.locator(sel("needLine")).filter({ hasText: title });
  const uiDoc = async () => JSON.stringify((await plant.sql("select value from app_state where key = 'x.ui'"))[0]?.value ?? null);
  let waitsTotal = 0;

  // runner part L3: signed in as the cast account R1. Not called before the part exists, so the journey's planned red-first step stays the first failure today;
  // the assertion that asks for the part is the first line of step 2.
  if (typeof app.signIn === "function") await app.signIn(page, "R1");

  await step("J23#1", async () => {
    const m = "J23: expected: the client unfolds";
    await page.goto("/app/ui/index.html");
    await expect(page.locator(sel("outreach")).filter({ hasText: "Outreach" }).first(), m).toBeVisible();
    await expect(page.locator(sel("groupHead")), m).toHaveText("Clients");
    await expect(client("Brivane Group"), m).toBeVisible();
    await expect(client("Ibervane NV"), m).toBeVisible();
    await expect(page.locator(sel("bar")), m + " (no entry of the removed chat assistant)").not.toContainText(/assistant|chat/i);
    await expect(needLine("Data engineer"), m + " (N1 absent before the click)").toHaveCount(0);
    await hit(client("Brivane Group").locator(".chv"), m, "click");
    await expect(needLine("Data engineer"), m).toBeVisible();
    await expect(needLine("Backend developer"), m).toBeVisible();
  });

  await step("J23#2", async () => {
    expect(typeof app.signIn, "J23#2: needs the runner part L3: a page signed in as a cast account (app.signIn(page, account))").toBe("function");
    const m = "J23: expected: the open clients are kept";
    await expect(needLine("Data engineer").locator("i, .dot").first(), m + " (a dot per need)").toBeVisible();
    expect(await uiDoc(), m + " (x.ui holds no open client yet)").not.toContain("Brivane Group");
    await hit(needLine("Data engineer").first(), m, "click");
    await page.reload();
    await expect(needLine("Data engineer"), m + " (Brivane Group still unfolded after a reload)").toBeVisible();
    expect(await uiDoc(), m).toContain("Brivane Group");
  });

  await step("J23#3", async () => {
    const m = "J23: expected: the need on that view";
    await expect(page.locator(sel("needTitle")), m).toContainText("Data engineer");
    for (const k of ["infoReview", "infoReplies", "infoPeople", "infoRun"]) await expect(page.locator(sel(k)), m).toBeVisible(); // To review, Replies waiting, People, Next run
    await expect(page.locator(sel("infoReplies")), m + " (Replies waiting 2)").toContainText("2");
    await hit(page.locator(sel("infoReplies")), m, "click");
    await expect(page.getByText(people[3].name).first(), m).toBeVisible();
    await expect(page.getByText(people[5].name).first(), m).toBeVisible();
    await expect(page.locator(".o01flt, [data-s-filter], .chip").filter({ hasText: /Data engineer/ }).first(), m + " (the Inbox is filtered on N1)").toBeVisible();
    await expect(page.getByText(people[0].name), m + " (only the two waiting)").toHaveCount(0);
  });

  await step("J23#4", async () => {
    const m = "J23: expected: the \"+\" on the client line shows, its tip \"New need for this client\"";
    await hit(page.locator(sel("infoPeople")), m, "click");
    await expect(page.locator(sel("row")).first(), m).toBeVisible();
    await expect(client("Ibervane NV").locator(".add"), m + " (absent without the pointer)").toBeHidden();
    await client("Ibervane NV").hover();
    await expect(client("Ibervane NV").locator(".add"), m).toBeVisible();
    await expect(client("Ibervane NV").locator(".add"), m).toHaveAttribute("data-tip", "New need for this client"); // signed J23.4: the words are the tip of the "+" (shell.js:106-121)
  });

  await step("J23#5", async () => {
    const m = "J23: expected: the client filled";
    await client("Ibervane NV").hover();
    await hit(client("Ibervane NV").locator(".add"), m, "click");
    await expect(page.locator(sel("newNeedFlow")).first(), m).toBeVisible();
    await expect(page.locator(sel("newNeedPicked")), m).toContainText("Ibervane NV");
  });

  await step("J23#6", async () => {
    const m = "J23: expected: the first result opens";
    await hit(page.locator(sel("topSearch")), m, "click"); // signed J23.6: a click on the search field of the side bar
    await page.keyboard.type("Data engineer");
    await expect(page.locator(sel("results")).first(), m).toContainText("Data engineer"); // needs come first
    await expect(page.locator("#cl .o01sx-g").first(), m).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator(sel("needTitle")), m).toContainText("Data engineer");
    await expect(page.locator(sel("row")).first(), m).toBeVisible();
  });

  await step("J23#7", async () => {
    const m = "J23: expected: the collapsed choice is kept";
    await expect(client("Brivane Group"), m + " (the lines read in words before the collapse)").toBeVisible();
    // what waits, read on each client line (the digits at the end of the line), summed
    const lineWaits = async (name) => { const line = client(name); await expect(line, m).toBeVisible(); return Number((await line.innerText()).match(/(\d+)\s*$/)?.[1] ?? "0"); };
    waitsTotal = (await lineWaits("Brivane Group")) + (await lineWaits("Ibervane NV"));
    expect(waitsTotal, m + " (the two planted replies wait on the client lines)").toBe(2);
    await hit(page.locator(sel("collapse")), m, "click");
    await expect(page.locator(sel("clientLine")), m + " (the lines are icons now)").toHaveCount(0);
    await expect(page.locator(sel("collapsedClients")), m).toBeVisible();
    await expect(page.locator(sel("collapsedClients")), m + " (compare: the total equals the sum of the client lines)").toContainText(String(waitsTotal));
    await page.reload();
    await expect(page.locator(sel("clientLine")), m + " (still collapsed after a reload)").toHaveCount(0);
    await expect(page.locator(sel("collapsedClients")), m).toBeVisible();
    expect(await uiDoc(), m + " (x.ui holds the collapsed choice)").toMatch(/collaps/i);
  });
});
