/* The runner's parts for a typed journey: Playwright hands `app` to a test untyped, so its parts are checked here once.
     const { signIn, plant } = partsOf(app);   at the head of the test; await plant.close() at its end */
import { plantFor } from "./plant.ts";

export type Page = import("@playwright/test").Page;

/** @param app the test's fixture `app` */
export function partsOf(app: unknown) {
  if (!app || typeof app !== "object" || !("signIn" in app) || typeof app.signIn !== "function")
    throw new Error("the runner gives no app.signIn (journeys/lib/parts.ts)");
  if (!("databaseUrl" in app) || typeof app.databaseUrl !== "string")
    throw new Error("the runner gives no app.databaseUrl (journeys/lib/parts.ts)");
  const signIn = app.signIn;
  return {
    /** Signs the page in as a cast account (journeys/lib/signin.ts CAST). */
    signIn: (async (page, account) => {
      await signIn.call(app, page, account);
    }) satisfies (page: Page, account: string) => Promise<void>,
    plant: plantFor(app.databaseUrl)
  };
}
