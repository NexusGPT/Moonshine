/* The recorded replies of this folder (invented, written by hand in the provider's shape; never from a live call), chosen
   for one request as the provider would answer it:
     /people/search   cursor c2 the second page; any other filters the first page
     /skills/search   the skill names (the key test): no credit
     /people/profile  id or handle of the one recorded record, else the 404 reply
   reply(route, query) -> { status, body }   (pure: no network) */

import { readFileSync } from "node:fs";

const cache: Map<string, ReturnType<typeof JSON.parse>> = new Map();
export function recorded(file: string) {
  if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(new URL(`./${file}`, import.meta.url), "utf8")));
  return structuredClone(cache.get(file));
}

export function reply(route: string, query: Record<string, string> = {}) {
  if (route === "/people/search") {
    return {
      status: 200,
      body: recorded(query.cursor === "c2" ? "people-search-page2.json" : "people-search-page1.json")
    };
  }
  if (route === "/skills/search") return { status: 200, body: recorded("skills-search.json") };
  if (route === "/people/profile") {
    const rec = recorded("profile-ysolde-vantreck.json");
    return query.id === rec.data.id || query.handle === rec.data.handle
      ? { status: 200, body: rec }
      : { status: 404, body: recorded("error-404.json") };
  }
  return { status: 404, body: { success: false, statusCode: 404, message: "no route", errors: null } };
}

/** A fetch that answers from the recorded replies, for the connector loaded without settings (the contract tests). */
export function replayFetch(base: string) {
  return async (url: string | URL | Request) => {
    const u = new URL(String(url)),
      route = u.pathname.slice(new URL(base).pathname.replace(/\/+$/, "").length);
    const { status, body } = reply(route, Object.fromEntries(u.searchParams));
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}
