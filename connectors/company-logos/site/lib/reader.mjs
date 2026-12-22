/* The icon reader of a company's own web site (moved here from server/app/routes/v3/icon.mjs, the seed's icon route),
   fitted to the company-logos contract: a picture is png, jpg or webp (an ICO file gives its PNG picture, when it holds
   one); GIF, SVG and a bitmap-only ICO are no picture.

   makeReader({ get, lookup }) -> { read(host) -> Promise<{ picture: { type, base64 }, from: "link" | "favicon" } | null | "not-public"> }
     get(url, { timeoutMs, maxBytes, accept })  one https GET, no redirect followed: { status, headers, body } (body: at
                                                most maxBytes + 1 bytes); default: httpsGet below
     lookup(host)                               the name service: [{ address, family }]; default: node:dns, every address

   How: GET https://<host>/ (PAGE_MAX, 300 KB at most), try its <link rel="...icon..."> largest first (sizes "WxH"; an
   apple-touch-icon with no sizes counts 180, any other 16; SVG is never taken; LINKS_TRIED at most), then /favicon.ico
   when the page names none or none of the named ones gives a picture.
   Safety: a plain host name only (letters, digits, dots, hyphens, a last part of 2 letters or more, no reserved test
   name); no IP address, no localhost; every address the name resolves to must be public (no private, loopback,
   link-local, carrier, multicast or reserved range), checked before the request AND in the connection's own lookup, so
   the address connected to is the one checked. https on port 443 only. At most 3 redirects, each checked the same way.
   3 seconds per request, IMAGE_MAX per image, image types only (the first bytes are checked too). No file is written. */

import https from "node:https";
import net from "node:net";
import { lookup as dnsLookup } from "node:dns/promises";

/** The answer of one GET. @typedef {{ status: number, headers: import("node:http").IncomingHttpHeaders, body: Buffer }} HttpsAnswer */
/** The options of one GET. @typedef {{ timeoutMs: number, maxBytes: number, accept: string }} GetOptions */
/** One GET with no redirect followed. @typedef {(url: string, opts: GetOptions) => Promise<HttpsAnswer>} Get */
/** The addresses of a host name. @typedef {(host: string) => Promise<import("node:dns").LookupAddress[]>} Lookup */

export const PAGE_MAX = 300 * 1024;
export const IMAGE_MAX = 150 * 1024;
export const LINKS_TRIED = 3;
const TIMEOUT_MS = 3000;
const MAX_REDIRECTS = 3;
const RESERVED_TLD = new Set([
  "example",
  "test",
  "invalid",
  "localhost",
  "local",
  "internal",
  "lan",
  "home",
  "corp",
  "intranet",
  "onion",
  "arpa"
]);

/** A plain host name in lower case, or null. */
export function cleanHost(/** @type {unknown} */ v) {
  const h = typeof v === "string" ? v.trim().toLowerCase().replace(/\.$/, "") : "";
  if (!h || h.length > 253 || net.isIP(h)) return null;
  const parts = h.split(".");
  if (parts.length < 2) return null;
  if (!parts.every(p => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))) return null;
  const tld = parts[parts.length - 1];
  if (!/^[a-z]{2,63}$/.test(tld) || RESERVED_TLD.has(tld)) return null;
  return h;
}

/** The host of a company's web site as a person types it ("brivane.com", "https://brivane.com/about"), or null. */
export function siteHost(/** @type {string} */ site) {
  const s = typeof site === "string" ? site.trim() : "";
  if (!s) return null;
  let u;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password || u.port) return null;
  return cleanHost(u.hostname);
}

const v4num = (/** @type {string} */ a) => a.split(".").reduce((n, x) => n * 256 + Number(x), 0);
/** @type {[string, number][]} */
const V4_RANGES = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4]
];
const V4_BLOCKED = V4_RANGES.map(([b, bits]) => [v4num(b), bits]);
function v4Public(/** @type {string} */ a) {
  const n = v4num(a);
  return !V4_BLOCKED.some(([b, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(b / 2 ** (32 - bits)));
}
function v6Words(/** @type {string} */ a) {
  let s = a.toLowerCase().split("%")[0];
  const tail = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const n = v4num(tail[1]);
    s = s.slice(0, -tail[1].length) + ((n >>> 16) & 0xffff).toString(16) + ":" + (n & 0xffff).toString(16);
  }
  const [l, r] = s.split("::");
  const L = l ? l.split(":") : [],
    R = r !== undefined && r ? r.split(":") : [];
  const fill = r !== undefined ? Array(8 - L.length - R.length).fill("0") : [];
  return [...L, ...fill, ...R].map(x => parseInt(x || "0", 16));
}
/** True only for a public unicast address. */
export function isPublicAddress(/** @type {string} */ a) {
  const kind = net.isIP(String(a || ""));
  if (kind === 4) return v4Public(a);
  if (kind !== 6) return false;
  const w = v6Words(a);
  if (w.length !== 8 || w.some(x => !Number.isFinite(x))) return false;
  if (w.every(x => x === 0)) return false; // ::
  if (w.slice(0, 7).every(x => x === 0) && w[7] === 1) return false; // ::1
  const asV4 = (/** @type {number} */ hi, /** @type {number} */ lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  if (w.slice(0, 5).every(x => x === 0) && (w[5] === 0xffff || w[5] === 0)) return v4Public(asV4(w[6], w[7])); // mapped, compatible
  if (w[0] === 0x64 && w[1] === 0xff9b) return v4Public(asV4(w[6], w[7])); // NAT64
  if ((w[0] & 0xfe00) === 0xfc00) return false; // unique local
  if ((w[0] & 0xffc0) === 0xfe80) return false; // link-local
  if ((w[0] & 0xffc0) === 0xfec0) return false; // site-local
  if ((w[0] & 0xff00) === 0xff00) return false; // multicast
  if (w[0] === 0x2001 && w[1] === 0xdb8) return false; // documentation
  if (w[0] === 0x2002) return v4Public(asV4(w[1], w[2])); // 6to4
  return true;
}

const systemLookup = (/** @type {string} */ h) => dnsLookup(h, { all: true, verbatim: true });

/** A lookup for node:https that answers only public addresses: the address connected to is the one checked. */
/** @param {Lookup} [resolve] @returns {import("node:net").LookupFunction} */
export function checkedLookup(resolve = systemLookup) {
  return (host, opts, cb) => {
    if (typeof opts === "function") {
      cb = opts;
      opts = {};
    }
    Promise.resolve()
      .then(() => resolve(host))
      .then(addrs => {
        const list = Array.isArray(addrs) ? addrs : [];
        if (!list.length || !list.every(x => isPublicAddress(x.address)))
          throw new Error(`${host} resolves to an address that is not public`);
        if (opts && opts.all)
          cb(
            null,
            list.map(x => ({ address: x.address, family: x.family }))
          );
        else cb(null, list[0].address, list[0].family);
      })
      .catch(e => cb(e, ""));
  };
}

/** One https GET with no redirect followed: { status, headers, body } where body holds at most maxBytes + 1 bytes. */
/** @param {string} url @param {GetOptions} opts @param {Lookup} [resolve] @returns {Promise<HttpsAnswer>} */
export function httpsGet(url, { timeoutMs, maxBytes, accept }, resolve = systemLookup) {
  return new Promise((done, fail) => {
    const req = https.get(
      url,
      {
        lookup: checkedLookup(resolve),
        timeout: timeoutMs,
        headers: { "user-agent": "Mozilla/5.0 (compatible; AppIcon/1.0)", accept, "accept-encoding": "identity" }
      },
      res => {
        /** @type {Buffer[]} */
        const chunks = [];
        let size = 0;
        res.on("data", c => {
          chunks.push(c);
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) });
          }
        });
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", fail);
      }
    );
    const timer = setTimeout(() => req.destroy(new Error(`no answer within ${timeoutMs / 1000} seconds`)), timeoutMs);
    req.on("close", () => clearTimeout(timer));
    req.on("timeout", () => req.destroy(new Error(`no answer within ${timeoutMs / 1000} seconds`)));
    req.on("error", fail);
  });
}

/** The image type from the first bytes; SVG and anything else is null. */
export function sniff(/** @type {Buffer} */ b) {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 6 && b.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (
    b.length >= 12 &&
    b.subarray(0, 4).toString("latin1") === "RIFF" &&
    b.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "image/webp";
  if (b.length >= 4 && b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 2) && b[3] === 0) return "image/x-icon";
  return null;
}
const IMAGE_TYPES = /^image\/(png|jpeg|jpg|pjpeg|gif|webp|x-icon|vnd\.microsoft\.icon|ico)$/;
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The largest PNG picture inside an ICO file, or null (an ICO of bitmaps only). */
export function pngOfIco(/** @type {Buffer} */ b) {
  if (b.length < 6 || b.readUInt16LE(0) !== 0 || b.readUInt16LE(2) !== 1) return null;
  /** @type {{ side: number, body: Buffer } | null} */
  let best = null;
  for (let i = 0, n = b.readUInt16LE(4); i < n && 6 + 16 * (i + 1) <= b.length; i++) {
    const at = 6 + 16 * i;
    const side = b[at] || 256,
      size = b.readUInt32LE(at + 8),
      off = b.readUInt32LE(at + 12);
    if (size < 8 || off + size > b.length || !b.subarray(off, off + 8).equals(PNG_HEAD)) continue;
    if (!best || side > best.side) best = { side, body: b.subarray(off, off + size) };
  }
  return best ? best.body : null;
}

/** The contract's picture of an image body: png, jpg or webp; null for any other. */
function pictureOf(/** @type {string} */ type, /** @type {Buffer} */ body) {
  if (type === "image/png") return { type: "png", base64: body.toString("base64") };
  if (type === "image/jpeg") return { type: "jpg", base64: body.toString("base64") };
  if (type === "image/webp") return { type: "webp", base64: body.toString("base64") };
  if (type === "image/x-icon") {
    const png = pngOfIco(body);
    return png ? { type: "png", base64: png.toString("base64") } : null;
  }
  return null;
}

const attr = (/** @type {string} */ tag, /** @type {string} */ name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "").trim() : null;
};
const decode = (/** @type {string} */ s) =>
  s
    .replace(/&amp;/gi, "&")
    .replace(/&#x2f;/gi, "/")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");

/** The icon links of a page, largest first: [{ href, size }]. SVG and data: links are left out. */
export function iconLinks(/** @type {unknown} */ html) {
  /** @type {{ href: string, size: number }[]} */
  const out = [];
  for (const m of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (attr(tag, "rel") || "").toLowerCase().split(/\s+/);
    if (!rel.some(x => x === "icon" || x === "apple-touch-icon" || x === "apple-touch-icon-precomposed")) continue;
    const href = attr(tag, "href");
    if (!href || /^data:/i.test(href)) continue;
    const type = (attr(tag, "type") || "").toLowerCase();
    if (type.includes("svg") || /\.svg(\?|#|$)/i.test(href)) continue;
    const sizes = (attr(tag, "sizes") || "").toLowerCase();
    const dims = [...sizes.matchAll(/(\d+)x(\d+)/g)].map(d => Math.max(+d[1], +d[2]));
    const size = dims.length ? Math.max(...dims) : rel.some(x => x.startsWith("apple-touch-icon")) ? 180 : 16;
    out.push({ href: decode(href), size });
  }
  return out.sort((a, b) => b.size - a.size);
}

/** @param {{ get?: Get, lookup?: Lookup }} [given] */
export function makeReader({ get, lookup = systemLookup } = {}) {
  const request = get ?? ((/** @type {string} */ url, /** @type {GetOptions} */ opts) => httpsGet(url, opts, lookup));

  async function hostIsPublic(/** @type {string} */ host) {
    try {
      const addrs = await lookup(host);
      return Array.isArray(addrs) && addrs.length > 0 && addrs.every(x => isPublicAddress(x?.address));
    } catch {
      return false;
    }
  }

  /** A checked https URL, or null. @param {string} [baseUrl] */
  async function checkedUrl(/** @type {string} */ raw, baseUrl) {
    let u;
    try {
      u = new URL(raw, baseUrl);
    } catch {
      return null;
    }
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
    const host = cleanHost(u.hostname);
    if (!host || !(await hostIsPublic(host))) return null;
    u.hash = "";
    return u.toString();
  }

  /** GET with at most MAX_REDIRECTS redirects, each checked. null on a refusal, a failure or a body over the limit. */
  async function follow(/** @type {string} */ url, /** @type {number} */ maxBytes, /** @type {string} */ accept) {
    let at = await checkedUrl(url);
    for (let hop = 0; at && hop <= MAX_REDIRECTS; hop++) {
      /** @type {HttpsAnswer} */
      let r;
      try {
        r = await request(at, { timeoutMs: TIMEOUT_MS, maxBytes, accept });
      } catch {
        return null;
      }
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers?.location;
        if (!loc || hop === MAX_REDIRECTS) return null;
        at = await checkedUrl(Array.isArray(loc) ? loc[0] : loc, at);
        continue;
      }
      if (r.status !== 200 || !Buffer.isBuffer(r.body) || r.body.length > maxBytes) return null;
      return { url: at, headers: r.headers || {}, body: r.body };
    }
    return null;
  }

  async function image(/** @type {string} */ url) {
    const r = await follow(url, IMAGE_MAX, "image/png,image/x-icon,image/*;q=0.8");
    if (!r) return null;
    const declared = String(r.headers["content-type"] || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const type = sniff(r.body);
    if (!type || (declared && !IMAGE_TYPES.test(declared))) return null;
    return pictureOf(type, r.body);
  }

  async function read(/** @type {string} */ host) {
    if (!(await hostIsPublic(host))) return "not-public";
    const page = await follow(`https://${host}/`, PAGE_MAX, "text/html");
    const links = page ? iconLinks(page.body.toString("utf8")).slice(0, LINKS_TRIED) : [];
    for (const l of links) {
      let url;
      try {
        url = new URL(l.href, page?.url).toString();
      } catch {
        continue;
      }
      const picture = await image(url);
      if (picture) return { picture, from: "link" };
    }
    const picture = await image(`https://${host}/favicon.ico`);
    return picture ? { picture, from: "favicon" } : null;
  }

  return { read };
}
