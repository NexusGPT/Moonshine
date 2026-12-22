/* J34: Close a need, and it is closed everywhere. Real mode, invented needs and people.
   The close popup asks for an outcome before it can close and cancelling changes nothing; a close stores outcome and note and
   survives a reload; two needs close at once; Undo and Reopen give the earlier state back (a paused need returns paused);
   an older tab that saves later cannot reopen a closed need; a closed need is not offered where a need is picked; an edited
   line of a need's card is kept and sends nothing to the CRM. */
import { test, expect, step } from "../lib/journey.mjs";
import { partsOf } from "../lib/typed.mjs";

const CLIENT = "Brivane Group"; // sample/invented-names.json
const NEEDS = [
  "Pipeline engineer",
  "Services developer",
  "Platform engineer",
  "Support engineer",
  "Site reliability lead",
  "Signalling lead"
];
const [ALPHA, BETA, GAMMA, DELTA, EPSILON, ZETA] = NEEDS;
const REQUEST = 3490;
const NOTE = "The client hired through another firm (invented note)";

/** @typedef {import("@playwright/test").Page} Page */
/** @typedef {{ page: Page, app?: unknown }} Fixtures */
/** @typedef {{ need: string, state: string, closed?: { outcome: string, note: string, was: string } }} StoredNeed */

test("J34: Close a need, and it is closed everywhere", /** @param {Fixtures} f */ async ({ page, app }) => {
  const { signIn, plant } = partsOf(app);
  const roster = plant.roster().people.slice(0, 2);

  await plant.resetPageDocs();
  await plant.data({
    people: roster.map(p => ({ id: p.id, name: p.name, headline: p.headline, stage: "Sourced", kept: true }))
  });
  /** The stored needs, each running unless `states` says otherwise; a closed one carries its close record. @param {Record<string, string>} states */
  const plantNeeds = states =>
    plant.doc(
      "x.needs",
      NEEDS.map((need, i) => {
        const state = states[need] ?? (need === GAMMA ? "paused" : "running");
        return {
          id: 3400 + i,
          need,
          client: CLIENT,
          clientTeam: "Data platform",
          invented: true,
          state,
          ...(state === "closed"
            ? {
                closed: {
                  outcome: "us",
                  label: "Filled by us",
                  note: "",
                  day: "2026-12-20",
                  at: "2026-12-20T10:00:00.000Z",
                  by: "Invented recruiter",
                  was: "running"
                }
              }
            : {}),
          mine: true,
          i,
          ...(need === ZETA ? { boId: `opportunity:${REQUEST}` } : {})
        };
      })
    );
  await plantNeeds({});
  await plant.clearClients([CLIENT]);
  await plant.rows("crm_company", [{ crm_id: "3480", name: CLIENT, name_search: CLIENT.toLowerCase(), state: 1 }]);
  await plant.rows("crm_opportunity", [
    {
      crm_id: String(REQUEST),
      title: ZETA,
      state: 5,
      company_id: "3480",
      reference: "REQ-3490",
      place: "Invented Town",
      expertise_area: "Rail signalling",
      description: "Invented request text."
    }
  ]);

  page.setDefaultTimeout(15_000);
  /** @type {() => Promise<StoredNeed[]>} */
  const stored = async () => (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value?.d ?? [];
  /** @type {(name: string) => Promise<StoredNeed | undefined>} */
  const storedNeed = async name => (await stored()).find(n => n.need === name);
  /** @type {(p: Page, name: string) => import("@playwright/test").Locator} */
  const line = (p, name) => p.locator("#view a.o01tr[data-s-need]").filter({ hasText: name });
  /** @type {(p: Page, tab: "open" | "closed") => Promise<void>} */
  const openNeeds = async (p, tab) => {
    await p.goto("/app/ui/index.html?view=o01-needs");
    await p.locator("#view .o01tl [data-s-tab]").first().waitFor();
    await p.locator('#view [data-s-view="table"]').click();
    await p.locator(`#view .o01tl [data-s-tab="${tab}"]`).click();
  };
  /** @type {(p: Page, name: string, what: string) => Promise<void>} */
  const menuDo = async (p, name, what) => {
    await line(p, name).hover();
    await line(p, name).locator("[data-nx-dots]").click();
    await p.locator("[data-nx-menu] button").filter({ hasText: what }).click();
  };
  /** @type {(p: Page) => import("@playwright/test").Locator} */
  const view = p => p.locator("#view");
  const popup = page.locator(".o01nx-ov[data-nx-pop]");
  const closeButton = popup.locator("[data-nx-ok]");

  await signIn(page, "R1");

  await step("J34#1", async () => {
    const msg = "J34: expected: the popup cannot close before an outcome, and cancelling changes nothing";
    await openNeeds(page, "open");
    await menuDo(page, ALPHA, "Close the need");
    await expect(popup, msg).toBeVisible();
    await expect(closeButton, msg).toBeDisabled();
    await popup.locator("[data-nx-note]").fill(NOTE);
    await page.keyboard.press("Enter");
    await expect(popup, msg).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup, msg).toHaveCount(0);
    await menuDo(page, ALPHA, "Close the need");
    await popup.locator("[data-nx-x]").last().click();
    await expect(popup, msg).toHaveCount(0);
    await openNeeds(page, "open");
    await expect(line(page, ALPHA), msg).toBeVisible();
    expect(await storedNeed(ALPHA), msg).toMatchObject({ state: "running" });
    expect((await storedNeed(ALPHA))?.closed, msg).toBeUndefined();
  });

  await step("J34#2", async () => {
    const msg =
      "J34: expected: the need is stored closed with its outcome and note, and is still closed after a reload";
    await menuDo(page, ALPHA, "Close the need");
    await popup.locator("label").filter({ hasText: "Filled by us" }).click();
    await expect(closeButton, msg).toBeEnabled();
    await popup.locator("[data-nx-note]").fill(NOTE);
    await closeButton.click();
    await expect
      .poll(async () => (await storedNeed(ALPHA))?.closed, { message: msg })
      .toMatchObject({ outcome: "us", note: NOTE, was: "running" });
    expect((await storedNeed(ALPHA))?.state, msg).toBe("closed");
    await openNeeds(page, "open");
    await expect(line(page, ALPHA), msg).toHaveCount(0);
    await page.locator('#view .o01tl [data-s-tab="closed"]').click();
    await expect(line(page, ALPHA), msg).toBeVisible();
  });

  await step("J34#3", async () => {
    const msg = "J34: expected: both ticked needs are closed together";
    await openNeeds(page, "open");
    for (const name of [BETA, DELTA]) await line(page, name).locator("[data-nx-tick]").check();
    await page.locator("[data-nx-bclose]").click();
    await popup.locator("label").filter({ hasText: "Cancelled by the client" }).click();
    await closeButton.click();
    await expect
      .poll(
        async () =>
          (await stored())
            .filter(n => n.state === "closed")
            .map(n => n.need)
            .sort(),
        { message: msg }
      )
      .toEqual([ALPHA, BETA, DELTA].sort());
    for (const name of [BETA, DELTA]) expect((await storedNeed(name))?.closed?.outcome, msg).toBe("cancelled");
  });

  await step("J34#4", async () => {
    const msg = "J34: expected: Undo and Reopen give the earlier state back, a paused need paused";
    await openNeeds(page, "open");
    await menuDo(page, GAMMA, "Close the need");
    await popup.locator("label").filter({ hasText: "No longer a priority" }).click();
    await closeButton.click();
    await expect.poll(async () => (await storedNeed(GAMMA))?.state, { message: msg }).toBe("closed");
    await page.locator("[data-nx-undo]").click();
    await expect.poll(async () => (await storedNeed(GAMMA))?.state, { message: msg + " (Undo)" }).toBe("paused");
    expect((await storedNeed(GAMMA))?.closed, msg).toBeUndefined();
    await menuDo(page, GAMMA, "Close the need");
    await popup.locator("label").filter({ hasText: "Filled by someone else" }).click();
    await closeButton.click();
    await expect.poll(async () => (await storedNeed(GAMMA))?.state, { message: msg }).toBe("closed");
    await openNeeds(page, "closed");
    await menuDo(page, GAMMA, "Reopen");
    await expect.poll(async () => (await storedNeed(GAMMA))?.state, { message: msg + " (Reopen)" }).toBe("paused");
    await menuDo(page, BETA, "Reopen");
    await expect.poll(async () => (await storedNeed(BETA))?.state, { message: msg + " (Reopen)" }).toBe("running");
  });

  await step("J34#5", async () => {
    const msg =
      "J34: expected: the older tab's change is not kept, and the closed need is not closed again after a reopen";
    const other = await page.context().newPage();
    other.setDefaultTimeout(15_000);
    await openNeeds(other, "open");
    await openNeeds(page, "open");
    await menuDo(page, EPSILON, "Close the need");
    await popup.locator("label").filter({ hasText: "Filled by us" }).click();
    await closeButton.click();
    await expect.poll(async () => (await storedNeed(EPSILON))?.state, { message: msg }).toBe("closed");
    await menuDo(other, EPSILON, "Pause the searches");
    await expect(other.locator("#toast"), msg).toContainText(`${EPSILON} was closed by`);
    await expect(other.locator("#toast"), msg).toContainText("Your change was not kept.");
    await expect(line(other, EPSILON), msg).toHaveCount(0);
    await other.evaluate(() => window.moonshine.AppStore.flush());
    expect(await storedNeed(EPSILON), msg).toMatchObject({ state: "closed", closed: { outcome: "us" } });
    await page.locator('#view .o01tl [data-s-tab="closed"]').click();
    await menuDo(page, EPSILON, "Reopen");
    await expect.poll(async () => (await storedNeed(EPSILON))?.state, { message: msg }).toBe("running");
    await menuDo(other, BETA, "Pause the searches");
    await expect.poll(async () => (await storedNeed(BETA))?.state, { message: msg }).toBe("paused");
    expect(await storedNeed(EPSILON), msg).toMatchObject({ state: "running" });
    expect((await storedNeed(EPSILON))?.closed, msg).toBeUndefined();
    await other.close();
  });

  await step("J34#6", async () => {
    const msg = "J34: expected: only the open needs are offered, and the closed ones are not";
    await page.goto("/app/ui/index.html?view=o01-people");
    await page.locator("[data-t-tick]").first().check();
    await page.locator('[data-pp-bulk="need"]').click();
    const offered = page.locator("[data-pp-to]");
    await expect(offered, msg).toHaveCount(4);
    for (const name of [BETA, GAMMA, EPSILON, ZETA])
      await expect(offered.filter({ hasText: name }), msg).toHaveCount(1);
    for (const name of [ALPHA, DELTA]) await expect(offered.filter({ hasText: name }), msg).toHaveCount(0);
  });

  await step("J34#7", async () => {
    const msg = "J34: expected: the edited line is kept after a reload and nothing goes to the CRM";
    /** @type {string[]} */
    const sent = [];
    page.on("request", r => {
      if (r.method() !== "GET" && /crm/i.test(r.url())) sent.push(`${r.method()} ${r.url()}`);
    });
    const place = page.locator('[data-tp="brief"] [data-s-client] .o01nt-pr:has(> .k:text-is("Place"))');
    const openCard = async () => {
      await openNeeds(page, "open");
      await menuDo(page, ZETA, "Open the need");
      await page.locator('#view [role="tab"][data-s-tab="brief"]').click();
    };
    await openCard();
    await expect(place.locator(".v"), msg).toContainText("Invented Town");
    await place.locator(".v").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Invented Harbour");
    await page.keyboard.press("Enter");
    await expect(place.locator(".v"), msg).toContainText("Invented Harbour");
    await expect(place.locator(".o01nc-edm"), msg).toHaveText("edited");
    await page.evaluate(() => window.moonshine.AppStore.flush());
    await openCard();
    await expect(place.locator(".v"), msg).toContainText("Invented Harbour");
    await expect(place.locator(".o01nc-edm"), msg).toHaveText("edited");
    expect(sent, msg).toEqual([]);
    const [row] = await plant.sql("select place from crm_opportunity where crm_id = $1", [String(REQUEST)]);
    expect(row.place, msg).toBe("Invented Town");
  });

  await step("J34#8", async () => {
    const msg = "J34: expected: closing a need stops that need's search only, and reopening starts none";
    const search = (/** @type {string} */ name, /** @type {number} */ need, /** @type {string} */ run) => ({
      id: `s-${run}`,
      name,
      src: "people search",
      need,
      state: "Running",
      run: { id: run, status: "running", running: true, taken: 3, total: 10 },
      found: 3,
      invented: true
    });
    await page.goto("about:blank");
    await plantNeeds({});
    await plant.doc("x.searches", [
      search("Pipeline engineers in Ghent (invented)", 0, "run-3400"),
      search("Services developers in Ghent (invented)", 1, "run-3401")
    ]);
    /** @type {string[]} */
    const stops = [];
    /** @type {string[]} */
    const starts = [];
    page.on("request", r => {
      if (r.method() !== "POST") return;
      if (r.url().endsWith("/api/v3/people-search/run/stop")) stops.push(r.postDataJSON()?.runId);
      else if (r.url().includes("/api/v3/people-search/run")) starts.push(r.url());
    });
    /** @type {() => Promise<{ name: string, running: boolean }[]>} */
    const searches = async () =>
      ((await plant.sql("select value from app_state where key = 'x.searches'"))[0]?.value?.d ?? []).map(
        (/** @type {{ name: string, run: { running: boolean } }} */ s) => ({ name: s.name, running: s.run.running })
      );
    await openNeeds(page, "open");
    await menuDo(page, ALPHA, "Close the need");
    await popup.locator("label").filter({ hasText: "Filled by us" }).click();
    await closeButton.click();
    await expect.poll(async () => (await storedNeed(ALPHA))?.state, { message: msg }).toBe("closed");
    await expect.poll(() => stops, { message: msg }).toEqual(["run-3400"]);
    await expect.poll(searches, { message: msg }).toEqual([
      { name: "Pipeline engineers in Ghent (invented)", running: false },
      { name: "Services developers in Ghent (invented)", running: true }
    ]);
    await page.locator('#view .o01tl [data-s-tab="closed"]').click();
    await menuDo(page, ALPHA, "Reopen");
    await expect.poll(async () => (await storedNeed(ALPHA))?.state, { message: msg }).toBe("running");
    await page.evaluate(() => window.moonshine.AppStore.flush());
    expect(stops, msg).toEqual(["run-3400"]);
    expect(starts, msg).toEqual([]);
    expect((await searches())[0]?.running, msg).toBe(false);
  });

  await step("J34#9", async () => {
    const msg = "J34: expected: every screen counts and names the closed needs the way the Needs page does";
    await page.goto("about:blank");
    await plantNeeds({ [ALPHA]: "closed", [BETA]: "closed" });
    const closedNames = [ALPHA, BETA];
    const figure = (/** @type {string | null | undefined} */ text) => Number(/-?\d+/.exec(text ?? "")?.[0]);
    await openNeeds(page, "open");
    const open = figure(await page.locator('#view .o01tl [data-s-tab="open"] .cnt').textContent());
    const closed = figure(await page.locator('#view .o01tl [data-s-tab="closed"] .cnt').textContent());
    expect([open, closed], msg).toEqual([4, 2]);
    await page.goto("/app/ui/index.html?view=o01-dash");
    const states = page.locator("#view .t-states");
    await expect(states.locator(".o01ds-bg"), msg).toBeVisible();
    await expect.poll(async () => figure(await states.locator(".o01ds-bg").innerText()), { message: msg }).toBe(open);
    await expect.poll(async () => figure(await states.locator(".o01ds-cl").innerText()), { message: msg }).toBe(closed);
    for (const name of closedNames) await expect(view(page), msg).not.toContainText(name);
    await page.goto("/app/ui/index.html?view=o01-home");
    const kpi = page.locator("#view .o01kp").filter({ hasText: "Open needs" });
    await expect(kpi, msg).toBeVisible();
    await expect.poll(async () => figure(await kpi.locator(".tx b").innerText()), { message: msg }).toBe(open);
    const recent = page.locator("#view .o01card").filter({ has: page.locator("h3", { hasText: "Recent needs" }) });
    await expect
      .poll(async () => figure((await recent.locator(".cntb").innerText()).split(" of ").pop()), { message: msg })
      .toBe(open);
    for (const name of closedNames) await expect(view(page), msg).not.toContainText(name);
    await page.goto(`/app/ui/index.html?view=o01-client&client=${encodeURIComponent(CLIENT)}&tab=needs`);
    const past = page.locator('#view [data-o01cl2t-card="past"]');
    for (const name of closedNames) {
      await expect(past.locator(`.o01cl2t-need[data-o01cl2t-need="${name}"]`), msg).toHaveCount(1);
      await expect(page.locator(`#view [data-o01cl2t-card="open"] [data-o01cl2t-need="${name}"]`), msg).toHaveCount(0);
    }
    await expect(past.locator(".o01cl2t-need").first().locator(".pill"), msg).toContainText("Filled by us");
  });
  await plant.close();
});
