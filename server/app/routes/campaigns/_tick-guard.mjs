/* The guard of the scheduled run route (copied from the long-connection proof's pattern, not imported).
   It answers ONLY when both hold:
     - the edge says the caller came with the app token: `x-vibe-auth-via: app-token`;
     - the header `x-app-tick-secret` equals the setting APP_TICK_SECRET.
   A missing or empty setting, or anything else, answers the router's own 404 word for word.
   The secret is compared in constant time and never logged. */

/** @import { Ctx } from "../../router.mjs" */
import { timingSafeEqual } from "node:crypto";

export const TICK_SECRET_VAR = "APP_TICK_SECRET";
export const TICK_SECRET_HEADER = "x-app-tick-secret";
export const EDGE_VIA_HEADER = "x-vibe-auth-via";
export const EDGE_VIA_APP_TOKEN = "app-token";
export const TICK_PATH = "/api/campaigns/run-due";

/** @param {import("node:http").IncomingMessage} req @param {{ [name: string]: string | undefined }} [env] */
export function tickAllowed(req, env = process.env) {
  const want = typeof env[TICK_SECRET_VAR] === "string" ? env[TICK_SECRET_VAR].trim() : "";
  if (want === "") return false;
  if (req.headers[EDGE_VIA_HEADER] !== EDGE_VIA_APP_TOKEN) return false;
  const got = req.headers[TICK_SECRET_HEADER];
  if (typeof got !== "string") return false;
  const a = Buffer.from(got.trim(), "utf8");
  const b = Buffer.from(want, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function guard(/** @type {Ctx} */ ctx) {
  if (!tickAllowed(ctx.req)) ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
}
