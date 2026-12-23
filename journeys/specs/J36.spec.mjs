/* J36: What a person saves on a client stays, the CRM is written only on their confirmation, and real mode shows no sample.
   Real mode, invented people and clients; the answers of the CRM write route are the test's own (no CRM is written). The rules without
   a browser are in server/app/routes/v3/crm-write.test.mjs. */
import { readFileSync } from "node:fs";
import { test, expect, step } from "../lib/journey.mjs";
import { partsOf } from "../lib/typed.mjs";

const HOME = "/app/ui/index.html";
const CLIENT = "Brivane Group"; // sample/invented-names.json
const OTHER = "Ibervane NV";
const NOTE = "The frame agreement renews in January (invented note)";
const VIEWS = [
  "home",
  "dash",
  "needs",
  "newneed",
  "need",
  "search",
  "searches",
  "people",
  "criteria",
  "sequences",
  "inbox",
  "connections",
  "team",
  "person",
  "profile",
  "clients"
];
const WRITE = "**/api/v3/crm/write";
const SIZE = 1_400_000; // more than one piece of the store's cut
const BYTES = Buffer.from(Array.from({ length: SIZE }, (_, i) => (i * 7) % 251));

/** @typedef {import("@playwright/test").Page} Page */
/** @typedef {{ page: Page, app?: unknown }} Fixtures */

test("J36: What I save on a client stays", /** @param {Fixtures} f */ async ({ page, app }) => {
  const { signIn, plant } = partsOf(app);
  page.setDefaultTimeout(15_000);
  /** @type {string[]} */
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await plant.resetPageDocs();
  await plant.clearClients([CLIENT, OTHER]);
  await plant.rows(
    "crm_company",
    [CLIENT, OTHER].map((name, i) => ({ crm_id: `136000${i + 1}`, name, state: 1, name_search: name.toLowerCase() }))
  );
  await plant.rows(
    "crm_contact",
    plant
      .roster()
      .people.slice(0, 2)
      .map((p, i) => ({
        crm_id: `136010${i}`,
        company_id: "1360001",
        first_name: p.firstName,
        last_name: p.lastName,
        role: "Invented contact",
        state: 1
      }))
  );
  await signIn(page, "R1");

  const open = async (/** @type {string} */ query) => {
    await page.goto(`${HOME}?${query}`);
    await expect(page.locator("#view .scr"), `J36: expected: the page of ${query} draws`).toBeVisible();
    await page.waitForLoadState("networkidle");
  };
  const openTab = async (/** @type {string} */ client, /** @type {string} */ tab) => {
    await open(`view=o01-client&client=${encodeURIComponent(client)}`);
    await page.locator(`.o01cl2-menu [data-cl2-tab="${tab}"]`).click();
    await expect(page.locator(".o01cl2-panel.on"), `J36: expected: the tab ${tab} opens`).toBeVisible();
  };
  const notes = page.locator('[data-cl2r-note="app"]');
  const files = page.locator("[data-cl2r-file]");

  await step("J36#1", async () => {
    const msg = "J36: expected: no invented person, client or need of the page's own sample on the screen";
    await page.goto(`${HOME}?view=o01-home&nostore=1`);
    await page.waitForFunction("window.moonshine?.APP?.NEEDS");
    // the page's own sample, read from the page that shows it (its types name none of these parts)
    /** @type {string[]} */
    const names = await page.evaluate(`(() => {
      const m = window.moonshine;
      const found = new Set(m.DATA.people.map(p => p.name));
      for (const n of m.APP.NEEDS()) found.add(n.need).add(n.client);
      return [...found].filter(n => typeof n === "string" && n.length >= 4);
    })()`);
    expect(names.length, "J36: expected: the sample's names are read").toBeGreaterThan(10);
    for (const view of VIEWS) {
      await open(`view=o01-${view}`);
      const text = await page.locator("body").innerText();
      expect(
        names.filter(n => text.includes(n)),
        `${msg} (${view})`
      ).toEqual([]);
    }
    expect(errs, "J36: expected: no page error on the way").toEqual([]);
  });

  await step("J36#2", async () => {
    await openTab(CLIENT, "notes");
    await page.locator("[data-cl2r-newnote]").first().click();
    await page.locator("[data-cl2r-ntitle]").fill("Call about the rate card");
    await page.locator("[data-cl2r-ntext]").fill(NOTE);
    await page.locator("[data-cl2r-nsave]").click();
    await expect(notes, "J36: expected: the note shows at once").toContainText(NOTE);
    await page.evaluate(() => window.moonshine.AppStore.flush());
    await expect
      .poll(async () => JSON.stringify(await plant.sql("select value from app_state where key like 'clientdoc.%'")), {
        message: "J36: expected: the note is stored before anything else is done"
      })
      .toContain(NOTE);
    await page.locator('.o01cl2-menu [data-cl2-tab="files"]').click();
    await page
      .locator("[data-cl2r-input]")
      .setInputFiles({ name: "rate-card.bin", mimeType: "application/octet-stream", buffer: BYTES });
    await expect(files, "J36: expected: the file shows at once").toHaveCount(1);
    await page.evaluate(() => window.moonshine.AppStore.flush());
  });

  await step("J36#3", async () => {
    const msg = "J36: expected: the note and the file are still on the client after a reload";
    await page.reload();
    await expect(page.locator("#view .scr"), msg).toBeVisible();
    await page.locator('.o01cl2-menu [data-cl2-tab="notes"]').click();
    await expect(notes, msg).toContainText(NOTE);
    await page.locator('.o01cl2-menu [data-cl2-tab="files"]').click();
    await expect(files, msg).toHaveCount(1);
    await expect(files, msg).toContainText("rate-card.bin");
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("[data-cl2r-dl]").click()]);
    const back = readFileSync(await download.path());
    expect(back.equals(BYTES), "J36: expected: the file comes back with the bytes that went in").toBe(true);
  });

  await step("J36#4", async () => {
    const msg = "J36: expected: nothing saved on one client shows on another";
    await openTab(OTHER, "notes");
    await expect(notes, msg).toHaveCount(0);
    await page.locator('.o01cl2-menu [data-cl2-tab="files"]').click();
    await expect(files, msg).toHaveCount(0);
  });

  await step("J36#5", async () => {
    const msg =
      "J36: expected: a file over 5 MB is refused in plain words and nothing is stored; a removed file stays away";
    const kept = async () =>
      (
        await plant.sql("select value from app_state where key like 'clientdoc.%' and value::text like $1", [
          `%${NOTE}%`
        ])
      )[0]?.value?.d?.files?.length;
    await openTab(CLIENT, "files");
    await page.locator("[data-cl2r-input]").setInputFiles({
      name: "six-megabytes.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(6 * 1024 * 1024)
    });
    await expect(page.locator("[data-cl2r-fnotice]"), msg).toContainText("six-megabytes.bin");
    await expect(page.locator("[data-cl2r-fnotice]"), msg).toContainText("5 MB at most");
    await expect(files, msg).toHaveCount(1);
    await page.evaluate(() => window.moonshine.AppStore.flush());
    expect(await kept(), msg).toBe(1);
    await page.locator("[data-cl2r-rm]").click();
    await expect(files, msg).toHaveCount(0);
    await page.evaluate(() => window.moonshine.AppStore.flush());
    await expect.poll(kept, { message: msg }).toBe(0);
    await page.reload();
    await expect(page.locator("#view .scr"), msg).toBeVisible();
    await page.locator('.o01cl2-menu [data-cl2-tab="files"]').click();
    await expect(page.locator(".o01cl2-panel.on"), msg).toBeVisible();
    await expect(files, msg).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (await plant.sql("select key from app_state where key like 'clientdoc-f.%' and value->'d' <> 'null'::jsonb"))
            .length,
        { message: msg + " (the stored pieces are emptied)" }
      )
      .toBe(0);
  });

  await step("J36#6", async () => {
    const msg = "J36: expected: the mark decides on a contact is kept after a reload";
    const decide = page.locator("[data-cl2r-decide]").first();
    await openTab(CLIENT, "contacts");
    await expect(decide, msg).toHaveAttribute("aria-pressed", "false");
    await decide.click();
    await expect(decide, msg).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => window.moonshine.AppStore.flush());
    await page.reload();
    await expect(page.locator("#view .scr"), msg).toBeVisible();
    await page.locator('.o01cl2-menu [data-cl2-tab="contacts"]').click();
    await expect(page.locator("[data-cl2r-decide]").first(), msg).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-cl2r-decide]").nth(1), msg).toHaveAttribute("aria-pressed", "false");
  });

  const [person] = plant.roster().people;
  await plant.data({
    people: [{ id: person.id, name: person.name, headline: person.headline, stage: "Contacted", kept: true }]
  });
  /** What the page sent to the write route, and the answers it gets in turn: [status, body]. @type {{ posts: { fields: Record<string, unknown>, leftOut: string[] }[], answers: [number, object][], gate: Promise<void> | null, off: boolean }} */
  const crm = { posts: [], answers: [], gate: null, off: false };
  await page.route(WRITE, async route => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: crm.off
          ? { mode: "sample", enabled: false, reason: "Writing to the CRM is switched off on this server" }
          : { mode: "sample", enabled: true, reason: null }
      });
    crm.posts.push(route.request().postDataJSON());
    await crm.gate;
    const [status, json] = crm.answers.shift() ?? [500, {}];
    return route.fulfill({ status, json });
  });
  const panel = page.locator("[data-bw-panel]");
  const write = page.locator("[data-bw-write]");

  await step("J36#7", async () => {
    const msg = "J36: expected: the panel opens only on the click and sends nothing before Write";
    await open("view=o01-person&p=0");
    await expect(panel, msg).toHaveCount(0);
    await page.locator("[data-crm-write]").first().click();
    await expect(panel, msg).toBeVisible();
    await expect(write, msg).toBeEnabled();
    expect(crm.posts, msg).toEqual([]);
  });

  await step("J36#8", async () => {
    const msg = "J36: expected: two quick presses send one write, and the value left out is not in it";
    let release = () => {};
    crm.gate = new Promise(r => (release = r));
    crm.answers.push([200, { written: true, crmId: "cand-1" }]);
    await panel.locator('[data-f="comment"]').hover();
    await panel.locator('[data-bw-leave="comment"]').click();
    const at = await write.boundingBox();
    if (!at) throw new Error("J36: the Write button has no box");
    await page.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2);
    await expect(write, msg).toBeDisabled();
    release();
    await expect(page.locator("[data-bw-ok]"), msg).toContainText("cand-1");
    expect(crm.posts, msg).toHaveLength(1);
    expect(crm.posts[0].leftOut, msg).toContain("comment");
    expect(Object.keys(crm.posts[0].fields), msg).not.toContain("comment");
    expect(`${crm.posts[0].fields.first} ${crm.posts[0].fields.last}`, msg).toBe(person.name);
    crm.gate = null;
  });

  await step("J36#9", async () => {
    const msg = "J36: expected: a refusal and a fault are shown and not recorded as written";
    await page.locator("[data-bw-close]").first().click();
    await page.locator("[data-crm-write]").first().click();
    crm.answers.push(
      [422, { error: { message: "email is not valid (invented)" } }],
      [503, {}],
      [200, { written: true, crmId: "cand-2" }]
    );
    await write.click();
    await expect(page.locator("[data-bw-err]"), msg).toContainText("email is not valid (invented)");
    await expect(page.locator("[data-bw-ok]"), msg).toHaveCount(0);
    await write.click();
    await expect(page.locator("[data-bw-err]"), msg).toContainText("503");
    await expect(page.locator("[data-bw-ok]"), msg).toHaveCount(0);
    await write.click();
    await expect(page.locator("[data-bw-ok]"), msg).toContainText("cand-2");
    expect(crm.posts, msg).toHaveLength(4);
    expect(errs, "J36: expected: no page error on the way").toEqual([]);
  });

  await step("J36#10", async () => {
    const msg = "J36: expected: with writing switched off the panel says so, Write is locked and a click sends nothing";
    await page.locator("[data-bw-close]").first().click();
    crm.off = true;
    const before = crm.posts.length;
    await page.locator("[data-crm-write]").first().click();
    await expect(page.locator("[data-bw-off]"), msg).toContainText("switched off");
    await expect(write, msg).toBeDisabled();
    await write.click({ force: true });
    expect(crm.posts, msg).toHaveLength(before);
  });
  await plant.close();
});
