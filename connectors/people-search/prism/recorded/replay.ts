/* The recorded replies of this folder (invented, written by hand in the service's shape; never from a live call), chosen
   for one request as the service would answer it:
     POST /searches                     like_person_ids given: search-similar.json; else search-page1.json
     POST /searches/{id}/more           search-more.json
     POST /people/{person_id}/refresh   the one recorded person, else the 404 reply
     POST /people/{person_id}/contact   contact-a1b2.json for the first person of search-page1.json, else the 404 reply
     POST, DELETE /searches/{id}/people/{person_id}/feedback   the verdict, or that it is taken back
     GET  /balance                      balance.json
   reply(method, route, body) -> { status, body }   (pure: no network) */

import { readFileSync } from "node:fs";

const cache: Map<string, ReturnType<typeof JSON.parse>> = new Map();
export function recorded(file: string) {
  if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(new URL(`./${file}`, import.meta.url), "utf8")));
  return structuredClone(cache.get(file));
}

export function reply(method: string, route: string, body: ReturnType<typeof JSON.parse> = null) {
  if (method === "POST" && route === "/searches") {
    return {
      status: 200,
      body: recorded(
        Array.isArray(body?.like_person_ids) && body.like_person_ids.length
          ? "search-similar.json"
          : "search-page1.json"
      )
    };
  }
  if (method === "POST" && /^\/searches\/[^/]+\/more$/.test(route))
    return { status: 200, body: recorded("search-more.json") };
  const r = /^\/people\/([^/]+)\/refresh$/.exec(route);
  if (method === "POST" && r) {
    const rec = recorded("refresh-ysolde-vantreck.json");
    return decodeURIComponent(r[1]) === rec.person.id
      ? { status: 200, body: rec }
      : { status: 404, body: recorded("error-404.json") };
  }
  const ct = /^\/people\/([^/]+)\/contact$/.exec(route);
  if (method === "POST" && ct) {
    const rec = recorded("contact-a1b2.json");
    return decodeURIComponent(ct[1]) === rec.person_id
      ? { status: 200, body: rec }
      : { status: 404, body: recorded("error-404.json") };
  }
  if (/^\/searches\/[^/]+\/people\/[^/]+\/feedback$/.test(route)) {
    if (method === "POST")
      return {
        status: 200,
        body: { verdict: body?.verdict, reason: null, note: null, updated_at: "2026-12-01T09:00:00.000Z" }
      };
    if (method === "DELETE") return { status: 200, body: { deleted: true } };
  }
  if (method === "GET" && route === "/balance") return { status: 200, body: recorded("balance.json") };
  return { status: 404, body: recorded("error-404.json") };
}

/** A fetch that answers from the recorded replies, for the connector loaded without settings (the contract tests). */
export function replayFetch(base: string): (url: string | URL | Request, init?: RequestInit) => Promise<Response> {
  return async (url, init = {}) => {
    const u = new URL(String(url)),
      route = u.pathname.slice(new URL(base).pathname.replace(/\/+$/, "").length);
    const { status, body } = reply(init.method || "GET", route, init.body ? JSON.parse(String(init.body)) : null);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}
