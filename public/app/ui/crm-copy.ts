/* The app's own copy of the CRM (/api/v3/copy): how a screen asks it for the open requests, and one request as a list shows it. */
import type { Needs } from "../../../src/screen-types.ts";
import { dayFull } from "./need-dates.ts";
import type { CopyBody, CopyLine, CopyRequest } from "./screen-need.ts";

const CPY = "/api/v3/copy";
export const NOTEAM = /^no team stated$/i;
export const COPYEMPTY = "The CRM copy is empty. Run the first import from the clients page.";

/** one line of the copy as the page lists it */
export const copyLine = (l: CopyRequest | null | undefined): CopyLine => ({
  id: l?.id || null,
  t: l?.title || "",
  c: l?.client?.name || "",
  team: l?.team && !NOTEAM.test(l.team) ? String(l.team) : "",
  d: dayFull(l?.received),
  ad: dayFull(l?.answerDue),
  place: l?.place || null
});

export async function copyAsk(method: string, route: string, body?: CopyBody) {
  try {
    const r = await fetch(
      CPY + route,
      method === "GET"
        ? { method, credentials: "same-origin" }
        : {
            method,
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body || {})
          }
    );
    let j = null;
    try {
      j = await r.json();
    } catch (e) {
      j = null;
    }
    if (!r.ok)
      return {
        available: false,
        reason: (j && (j.reason || (j.error && j.error.message))) || "The copy did not answer (" + r.status + ")"
      };
    return j && typeof j === "object" ? j : { available: false, reason: "The copy gave no answer" };
  } catch (e) {
    return { available: false, reason: "The copy could not be reached" };
  }
}

/** the requests of the CRM that are needs already */
export const heldIds = (X: Needs) =>
  [...new Set(X.needs.map(n => n.boId).filter(b => typeof b === "string" && /^opportunity:\d+$/.test(b)))].slice(
    0,
    500
  );
