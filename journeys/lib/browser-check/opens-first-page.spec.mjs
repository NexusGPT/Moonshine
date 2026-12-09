/* Browser check of the runner (green): a journey of two steps against the running app, which the
   runner started on a scratch database in the pages' sample mode.
   Step 1 opens the app's first page. Step 2 reads one visible text: the label "Open needs" of Home. */

import { test, expect, step } from "../journey.mjs";

test("browser check: open the first page and read one text", async ({ page }) => {
  await step("SELF#1", "opens the app's first page", async () => {
    await page.goto("/app/ui/index.html");
    await expect(page, "browser check: the page title").toHaveTitle("Moonshine");
  });
  await step("SELF#2", "reads the label of the first tile of Home", async () => {
    const label = page.getByText("Open needs", { exact: true });
    await expect(label, "browser check: the tile label is visible").toBeVisible();
    expect(await label.innerText(), "browser check: the tile label reads Open needs").toBe("Open needs");
  });
});
