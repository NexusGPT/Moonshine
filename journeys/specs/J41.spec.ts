/* J41: people from a file. An agency whose CRM is not in the list brings its people itself: it drops a CSV file, reads what would be
   added, corrects a column, adds them, and takes the import back once one of them is in a need. On an app of its own with an EMPTY
   database (app.startCopy) that holds one need, planted.
   Invented data only: the agency Harbour team and the four people of its file. No service is asked. */

import path from "node:path";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";

type Page = import("@playwright/test").Page;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const TEAM = "Harbour team";
const NEED = "Quay planner";
/* the addresses stand under a heading that says nothing of them, and half of its cells are none; two lines are one person */
const FILE = `Prénom;Nom;Joindre;Société;Pas d'e-mail
Maëlis;Drovanek;maelis@example.com;Orvane SA;oui
Corvan;Vintermoor;corvan@example.com;Orvane SA;non
Yselle;Fenstrade;par téléphone;Orvane SA;
M.;Drovanek;MAELIS@example.com;Orvane;
Thorben;Asquill;le soir;Kestrel & fils;
`;
const csv = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });

test("J41: people from a file", async ({ page, app, ids, repoCopy }: JourneyFixtures & { page: Page }) => {
  test.setTimeout(120_000);
  const copy = repoCopy();
  const { url, databaseUrl } = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
  const plant = plantFor(databaseUrl);
  const at = (view: string) => `${url}/app/ui/index.html?view=${view}`;
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width: 1280, height: 720 });

  const win = page.locator("dialog[data-im], [data-im]").first();
  const press = (name: string | RegExp) => win.getByRole("button", { name }).click();
  const main = win.locator("[data-im-main]");
  const row = page.locator('[data-setup-row="crm"]');
  const people = page.locator("#view");
  const line = page.locator("[data-im-last]");
  const inCopy = async () =>
    (await plant.sql("select first_name from crm_person order by first_name")).map(
      (r: { first_name: string }) => r.first_name
    );

  await step("J41#1", async () => {
    const msg = "J41: expected: a CRM that is not listed has a way in, with a guide for a developer";
    await page.goto(at("o01-home"));
    await page.locator("#go").click();
    await page.locator("#x-name").fill(LEAD.name);
    await page.locator("#x-email").fill(LEAD.email);
    await page.locator("#x-password").fill(LEAD.password);
    await page.locator("#go").click();
    await page.locator("#x-team").fill(TEAM);
    await page.locator("#go").click();
    await row.locator("[data-nc-connect]").click();
    await page.locator("[data-ck-veil] .ck-tile").filter({ hasText: "My CRM isn't listed" }).click();
    await expect(win.getByRole("link", { name: /Guide to connect any CRM/ }), msg).toHaveAttribute(
      "href",
      "https://github.com/NexusGPT/moonshine/blob/main/docs/guides/write-a-connector.md"
    );
    await press("Cancel");
    const none = "J41: expected: an agency that does without a CRM is offered the file where its people would be";
    await row.locator('[data-setup-skip="crm"]').click();
    await expect(row, none).toHaveCount(0);
    await plant.doc("x.needs", [{ id: ids.next(), need: NEED, client: "Northmere Quays", people: [], invented: true }]);
    await page.goto(at("o01-people"));
    await people.getByRole("button", { name: "Import a file" }).click();
  });

  await step("J41#2", async () => {
    const msg = "J41: expected: an Excel file says what to do, and the CSV says who would be added";
    const box = win.locator("input[type=file]");
    await box.setInputFiles(csv("people.xlsx", "PK\u0003\u0004zip"));
    await expect(win, msg).toContainText("This is an Excel file. Save it as CSV, then drop it here.");
    await box.setInputFiles(csv("people.csv", FILE));
    await expect(win.locator("[data-im-add]"), msg).toHaveText("5 to add");
    await expect(main, msg).toHaveText("Add 5 people");
    expect(await inCopy(), "J41: expected: nobody is added by a look").toEqual([]);
  });

  await step("J41#3", async () => {
    const msg = "J41: expected: with the addresses known, two lines are one person, and the figures say so";
    await win.getByRole("button", { name: "1 column not imported" }).click();
    await win.locator('[data-im-col="2"]').getByRole("combobox").click();
    await page.getByRole("option", { name: "E-mail", exact: true }).click();
    await expect(main, msg).toHaveText("Add 4 people");
    await win.getByRole("button", { name: "1 can't be read" }).click();
    await expect(win, msg).toContainText("Line 5: the same person twice in the file");
  });

  await step("J41#4", async () => {
    const msg = "J41: expected: they are all there, from a file and not from a CRM";
    await main.click();
    await expect(win, msg).toContainText("4 people added");
    await press("See them");
    await expect(page.locator("[data-pp-total]"), msg).toHaveText("4");
    await expect(page.locator("[data-pp-sources]"), msg).toHaveText("Sources: File 4");
    await expect(people, msg).toContainText("Source is File");
    const mark = "J41: expected: who opted out in the file is marked, and only them";
    await expect(people.getByRole("img", { name: "No e-mail" }), mark).toHaveCount(1);
    await page.goto(at("o01-home"));
    await page.goto(at("o01-people"));
    await expect(line, "J41: expected: a closed window does not cost the undo").toContainText(
      "4 people added from people.csv"
    );
  });

  await step("J41#5", async () => {
    const msg = "J41: expected: their page says they are not in the CRM, and the need takes one of them";
    await page.getByRole("checkbox", { name: /Corvan/ }).check({ force: true });
    await page.locator('[data-pp-bulk="need"]').click();
    await page.locator("[data-pp-addok]").click();
    await page.locator("[data-rs-pop] input").first().fill("Knows the quays");
    await page.locator("[data-rs-pop] [data-rs-ok]").click();
    await expect(page.locator("dialog[open]"), msg).toHaveCount(0);
    await page.getByRole("button", { name: /^Yselle/ }).click();
    const side = page.locator(".pp-side");
    await expect(side, msg).toContainText("Orvane SA");
    await expect(side, msg).toContainText("Not in the CRM. This person came from a file.");
    await side.getByRole("button", { name: "Open the full profile" }).click();
    await expect(people, msg).toContainText("Add to the CRM");
  });

  await step("J41#6", async () => {
    const msg = "J41: expected: one press takes them back, but for the one in the need, and says so";
    await page.goto(at("o01-people"));
    await line.getByRole("button", { name: "Undo the import" }).click();
    await expect(line, msg).toHaveText("3 people removed. 1 stays: they are in a need or a conversation.");
    await expect(page.locator("[data-pp-total]"), msg).toHaveText("1");
    expect(await inCopy(), msg).toEqual(["Corvan"]);
    expect((await plant.sql("select 1 from file_opt_out")).length, msg).toBe(0);
    const after = "J41: expected: they do not come back with the next page, and there is nothing left to undo";
    await page.goto(at("o01-home"));
    await page.goto(at("o01-people"));
    await expect(page.locator("[data-pp-total]"), after).toHaveText("1");
    await expect(people, after).toContainText("Corvan");
    await expect(line, after).toHaveCount(0);
    const [{ value }] = await plant.sql("select value from app_state where key = 'data'");
    expect(JSON.stringify(value), after).not.toContain("Fenstrade");
    expect(errs, "J41: expected: no page of the journey met an error").toEqual([]);
  });
});
