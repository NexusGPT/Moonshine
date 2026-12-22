/* The runner's parts for a typed journey: Playwright hands `app` to a test untyped, so its parts are checked here once.
     const { signIn, plant } = partsOf(app);   at the head of the test; await plant.close() at its end */
import { plantFor } from "./plant.mjs";

/** @typedef {import("@playwright/test").Page} Page */

/** @param {unknown} app the test's fixture `app` */
export function partsOf(app) {
  if (!app || typeof app !== "object" || !("signIn" in app) || typeof app.signIn !== "function")
    throw new Error("the runner gives no app.signIn (journeys/lib/parts.mjs)");
  if (!("databaseUrl" in app) || typeof app.databaseUrl !== "string")
    throw new Error("the runner gives no app.databaseUrl (journeys/lib/parts.mjs)");
  const signIn = app.signIn;
  return {
    /** Signs the page in as a cast account (journeys/lib/signin.mjs CAST). @type {(page: Page, account: string) => Promise<void>} */
    signIn: async (page, account) => {
      await signIn.call(app, page, account);
    },
    plant: plantFor(app.databaseUrl)
  };
}
