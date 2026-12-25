/* The one way into "Import people" (window.tsx), from any screen. Its code comes with the first press. */
import { APP } from "../../_kit/app.ts";

/** @param developer the window also points to the guide for writing a connector: it was opened from "My CRM isn't listed" */
export async function openImport(developer = false) {
  try {
    const { show } = await import("./window.tsx");
    show(developer);
  } catch {
    APP.toast("This did not load. Reload the page to try again.");
  }
}
