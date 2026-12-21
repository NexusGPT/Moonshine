/* Self-test of the test clock carried into the browser (runner part L7, the page's side): app.clock.set(isoTime)
   also sets the clock of the test's pages (Playwright's clock), and app.clock.set(null) puts it back, so what a page
   computes from "now" (a search's next runs, public/app/ui/screen-searches.js:35) moves with the test clock.
   Must PASS. The server's side of app.clock is self-tested by clock.spec.mjs. */

import { test, expect, step } from "../journey.mjs";

const SET = "2027-01-04T09:00:00.000Z";
const pageNow = page => page.evaluate(() => Date.now());

test("self-test L7: the page's own clock follows the test clock", async ({ app, page }) => {
  await step("SELF#1", "the runner offers app.clock.set", async () => {
    expect(typeof app.clock?.set, "self-test L7: app.clock.set is a function").toBe("function");
  });
  await step("SELF#2", "a page shows the set time after app.clock.set, also after a reload", async () => {
    await page.goto(`${app.url}/app/ui/index.html`);
    expect(
      Math.abs((await pageNow(page)) - Date.now()),
      "self-test L7: before, the page's now is the real time"
    ).toBeLessThan(60_000);
    await app.clock.set(SET);
    const d1 = (await pageNow(page)) - Date.parse(SET);
    expect(d1 >= 0 && d1 < 60_000, `self-test L7: the page's now is the set time (${d1} ms after it)`).toBe(true);
    await page.reload();
    const d2 = (await pageNow(page)) - Date.parse(SET);
    expect(d2 >= 0 && d2 < 60_000, `self-test L7: after a reload, still the set time (${d2} ms after it)`).toBe(true);
  });
  await step("SELF#3", "put back: the page shows the real time again", async () => {
    await app.clock.set(null);
    expect(
      Math.abs((await pageNow(page)) - Date.now()),
      "self-test L7: put back, the page's now is the real time"
    ).toBeLessThan(60_000);
    await page.reload();
    expect(
      Math.abs((await pageNow(page)) - Date.now()),
      "self-test L7: put back, after a reload, the real time"
    ).toBeLessThan(60_000);
  });
});
