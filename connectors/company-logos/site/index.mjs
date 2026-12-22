/* The company-site logo connector (kind "company-logos", name "site"): the icon a company's own web site names, read
   from the site itself (lib/reader.mjs: public hosts only, a home page of 300 KB at most, the favicon when the page
   names none). No key, no outside service but the company's own site. Contract: server/connectors/contracts/company-logos.mjs,
   guide docs/connectors/company-logos.md.

   create({ env })          -> the connector, reading with node:https and node:dns
   makeSite({ get, lookup }) -> the same connector on another transport (the tests' local stub site)
   find({ company, site? }) -> { picture: { type, base64 } | null, via }; with no site, no request is made.
   Memory: at most CACHE_MAX hosts, misses included, for CACHE_MS; the oldest leaves first. No file is written. */

import { z } from "zod";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { makeReader, siteHost } from "./lib/reader.mjs";

export const CACHE_MAX = 500;
export const CACHE_MS = 86_400_000;
const INPUT = z.object({ company: z.string().min(1), site: z.string().nullable().optional() }).strict();

/** @param {{ get?: import("./lib/reader.mjs").Get, lookup?: import("./lib/reader.mjs").Lookup, now?: () => number }} [given] */
export function makeSite({ get, lookup, now = () => Date.now() } = {}) {
  const reader = makeReader({ get, lookup });
  const cache = new Map(); // host -> { at, answer }; insertion order = age
  const pending = new Map();

  async function answerFor(/** @type {string} */ host) {
    const hit = await reader.read(host).catch(() => null);
    if (hit === "not-public") return { picture: null, via: `the web site ${host} is not a public address: not read` };
    if (!hit) return { picture: null, via: `no icon found on the web site ${host}` };
    return {
      picture: hit.picture,
      via: hit.from === "favicon" ? `the favicon of the web site ${host}` : `the icon named by the home page of ${host}`
    };
  }

  function kept(/** @type {string} */ host) {
    const k = cache.get(host);
    if (k && now() - k.at < CACHE_MS) return k.answer;
    if (k) cache.delete(host);
    if (pending.has(host)) return pending.get(host);
    const p = answerFor(host).then(answer => {
      pending.delete(host);
      cache.set(host, { at: now(), answer });
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      return answer;
    });
    pending.set(host, p);
    return p;
  }

  return {
    label: "Company web sites",
    connect: { test: async () => ({ state: /** @type {const} */ ("connected") }) },
    async find(/** @type {unknown} */ input) {
      const p = INPUT.safeParse(input);
      if (!p.success) throw new ConnectorError("invalid");
      const { site } = p.data;
      if (site == null || !String(site).trim()) return { picture: null, via: "no web site given for this company" };
      const host = siteHost(site);
      if (!host) return { picture: null, via: "the web site is not a public address: not read" };
      const answer = await kept(host);
      return { picture: answer.picture && { ...answer.picture }, via: answer.via };
    }
  };
}

export default function create() {
  return makeSite();
}
