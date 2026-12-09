/* The worked example of a journey test. Copy it to journeys/specs/J<number>.spec.mjs and change it.
   The file name decides the journey (J7.spec.mjs is journey J7) and its range of record numbers.

   Run it:  node journeys/run.mjs journeys/lib/example/example.spec.mjs
   (journeys/specs/README.md says how to run it in the browser queue.) */

import { test, expect, step } from "../journey.mjs";

// One Playwright test per journey; its steps are named blocks, in the order of docs/JOURNEYS.md.
test("example: a journey of three steps", async ({ page, app, ids, plant }) => {
  // The starting state of a step is planted BEFORE the step, never by the step itself:
  // record numbers come from this file's own range, so no other test can collide with them.
  const needNumber = ids.next();
  await plant.state(`example.note.${needNumber}`, { text: "invented sample note", number: needNumber });

  // A step id is <journey>#<number> (the last column of docs/JOURNEYS.md). With no words given,
  // the words are the step's "does" column; give your own words when the step is not in that file.
  await step("SELF#1", "opens the app's first page", async () => {
    await page.goto("/app/ui/index.html"); // the base address is the running app
    await expect(page, "example: the page title").toHaveTitle("Moonshine");
  });

  await step("SELF#2", "reads one visible text", async () => {
    await expect(page.getByText("Open needs", { exact: true }), "example: the tile label").toBeVisible();
  });

  await step("SELF#3", "checks what the app stored", async () => {
    // plant.sql reads the scratch database of this run (a read, to check what a step wrote)
    const rows = await plant.sql("select value from app_state where key = $1", [`example.note.${needNumber}`]);
    expect(rows.length, "example: the planted document is stored once").toBe(1);
    expect(rows[0].value.number, "example: the planted number comes back").toBe(needNumber);
    expect(app.url, "example: the app answers on a local address").toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });
});
