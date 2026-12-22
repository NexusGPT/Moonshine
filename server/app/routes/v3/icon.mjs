/* The icon of a company, answered by the company-logos connector of the settings.

   GET /api/v3/icon?domain=<host>[&company=<name>]
   200  the picture (png, jpeg, webp, or svg in a sandbox), cache-control "private, max-age=86400"; the bytes come through
        this server, never from an address of the connector's source
   404  { error: { code: "not-found", message: "no icon for this domain" } } for a refusal or a miss; never the connector's text.
   Who may call: a signed-in person, as people-search.mjs.

   How: a plain host name only (cleanHost); then find({ company: <name, else the host>, site: <host> }) of the company-logos
   connector (server/connectors/contracts/company-logos.mjs). Its answer is checked against the contract, at most 150 KB, and its
   bytes must be of the type it says (pictureOf). The answers are kept in memory (CACHE_MAX, CACHE_MS); a connector that throws
   is asked again next time.

   The reading of a company's own site is the site connector's (connectors/company-logos/site/lib/reader.mjs): the core makes
   no request of its own. cleanHost (a plain public host name) and sniff (the image type of the first bytes) are that
   reader's, answered here too for the core's other callers.
   Memory: at most CACHE_MAX domains, misses included, for CACHE_MS; the oldest leaves first. No file is written. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { CompanyLogosConnector } from "../../../connectors/contracts/company-logos.mjs" */
/** One picture of a company: its type word and its bytes. @typedef {{ type: string, body: Buffer }} Picture */
import { resolveCaller } from "../../identity/caller.mjs";
import { faultOf } from "../../db/database.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors, contractOf } from "../../../connectors/registry.mjs";
import { cleanHost, sniff } from "../../../../connectors/company-logos/site/lib/reader.mjs";

export { cleanHost, sniff };
export const CACHE_MAX = 500;
export const CACHE_MS = 86_400_000;
const IMAGE_MAX = 150 * 1024;
const MISS = "no icon for this domain";
const LOG = "[app:v3-icon]";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to see company icons");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** @type {Map<string, { at: number, hit: Picture | null }>} */
const cache = new Map(); // host and name -> { at, hit: { type, body } | null } ; insertion order = age
/** @type {Map<string, Promise<Picture | null>>} */
const pending = new Map();
export function clearIconCache() {
  cache.clear();
  pending.clear();
}
export const cacheSize = () => cache.size;

/** @type {Pick<CompanyLogosConnector, "find"> | undefined} */
let connectorOverride;
/** For the tests: the company-logos connector the route asks (an object with find), or undefined for the one of the settings. */
export function setLogoConnector(/** @type {Pick<CompanyLogosConnector, "find"> | undefined} */ c) {
  connectorOverride = c;
  clearIconCache();
}
/** The company-logos connector of the settings (server/connectors/registry.mjs, as the server's start loaded it). */
async function logoConnector() {
  if (connectorOverride !== undefined) return connectorOverride;
  return (await currentConnectors(loadSettings()))["company-logos"].connector;
}

/** The content type of each picture type of the company-logos contract. */
export const PICTURE_TYPES = Object.freeze({
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml"
});
const isSvg = (/** @type {Buffer} */ b) =>
  /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(b.toString("utf8").replace(/^﻿/, ""));

/** A connector's answer as { type, body }, or null: none, outside the contract, over IMAGE_MAX, or bytes not of the type said. */
export async function pictureOf(/** @type {unknown} */ answer) {
  const out = (await contractOf("company-logos")).functions.find.output.safeParse(answer);
  if (!out.success || !out.data.picture) return null;
  /** @type {{ type: "png" | "svg" | "webp" | "jpg", base64: string }} */
  const { type, base64 } = out.data.picture;
  const body = Buffer.from(base64, "base64");
  if (!body.length || body.length > IMAGE_MAX) return null;
  if (type === "svg" ? !isSvg(body) : sniff(body) !== PICTURE_TYPES[type]) return null;
  return { type: PICTURE_TYPES[type], body };
}

/** The picture of a company through the company-logos connector, from memory when asked in the last CACHE_MS:
    { type, body } or null. `company` is the company's name (the host when none is given). A connector that throws is
    not kept: it is asked again next time. */
export async function iconOf(/** @type {string} */ host, /** @type {{ company?: unknown }} */ { company } = {}) {
  const name = typeof company === "string" && company.trim() ? company.trim().slice(0, 200) : host;
  const key = `${host}\n${name}`;
  const now = Date.now();
  const kept = cache.get(key);
  if (kept && now - kept.at < CACHE_MS) return kept.hit;
  if (kept) cache.delete(key);
  if (pending.has(key)) return pending.get(key);
  const p = logoConnector()
    .then(c => c.find({ company: name, site: host }))
    .then(pictureOf)
    .then(
      hit => {
        cache.set(key, { at: Date.now(), hit });
        while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value ?? ""); // a key always holds a newline, so "" deletes nothing
        return hit;
      },
      e => {
        console.error(
          `${LOG} find failed: ${typeof faultOf(e).code === "string" && /^[a-z-]{1,24}$/.test(faultOf(e).code ?? "") ? faultOf(e).code : "error"}`
        );
        return null;
      }
    )
    .finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}

export const routes = [
  {
    method: "GET",
    path: "/api/v3/icon",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const host = cleanHost(ctx.query.get("domain"));
      if (!host) ctx.fail("not-found", MISS);
      const hit = await iconOf(host, { company: ctx.query.get("company") });
      if (!hit) ctx.fail("not-found", MISS);
      ctx.res.writeHead(200, {
        "content-type": hit.type,
        "content-length": String(hit.body.length),
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff",
        "content-security-policy":
          hit.type === PICTURE_TYPES.svg
            ? "default-src 'none'; style-src 'unsafe-inline'; sandbox"
            : "default-src 'none'",
        "x-app-request-id": ctx.requestId
      });
      ctx.res.end(hit.body);
    }
  }
];
