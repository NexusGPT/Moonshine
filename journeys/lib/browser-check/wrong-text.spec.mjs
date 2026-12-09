/* Browser check of the runner (red): the same two steps with a wrong expected text. It must FAIL at
   step 2, and the runner must print the journey, "2" and the step's words. */

import { test, expect, step } from "../journey.mjs";

test("browser check: the same journey with a wrong expected text", async ({ page }) => {
  await step("SELF#1", "opens the app's first page", async () => {
    await page.goto("/app/ui/index.html");
    await expect(page, "browser check: the page title").toHaveTitle("Moonshine");
  });
  await step("SELF#2", "reads the label of the first tile of Home", async () => {
    const label = page.getByText("Open needs", { exact: true });
    await expect(label, "browser check: the tile label is visible").toBeVisible();
    expect(await label.innerText(), "browser check: the tile label reads Closed needs").toBe("Closed needs");
  });
});
