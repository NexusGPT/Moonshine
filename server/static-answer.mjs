/* How a file or page is answered (used by server/server.mjs for everything it sends outside /api/): compressed when the
   browser takes it and the content is text, with an ETag, so a browser that already holds the content gets a 304.

   - The ETag is weak: one content has one ETag, however it was compressed for the trip.
   - A Range is not served: the whole content is answered with 200, which HTTP allows, so a part of a compressed body can
     never be mistaken for a part of the file.
   - The answers of /api/ do not pass here and are not compressed: they carry people's data next to text a request chose
     (a search), and the length of a compressed answer can then give the data away (the BREACH attack). */
import crypto from "node:crypto";
import { promisify } from "node:util";
import zlib from "node:zlib";

/** Under this many bytes, compressing saves nothing a network packet would show. */
export const MIN_BYTES = 1024;
/* Quality 9: near the best size at a hundredth of a second for a 350 kB script; 11 takes thirty times longer. */
const BROTLI = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } };
const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

/** The encoding to answer with, from an Accept-Encoding header: "br", else "gzip", else null (as it is).
 * @param {string | undefined} accept */
export function encodingFor(accept) {
  /** @type {Map<string, number>} */
  const weights = new Map();
  for (const part of (accept ?? "").toLowerCase().split(",")) {
    const [name, ...params] = part.split(";").map(s => s.trim());
    const q = params.find(p => p.startsWith("q="));
    if (name) weights.set(name, q ? Number(q.slice(2)) : 1);
  }
  const weightOf = (/** @type {string} */ name) => weights.get(name) ?? weights.get("*") ?? 0;
  const [br, gz] = [weightOf("br"), weightOf("gzip")];
  if (br > 0 && br >= gz) return "br";
  return gz > 0 ? "gzip" : null;
}

/* The compressed contents, by content and encoding, so each is compressed once. The oldest leaves first: a changed file
   is a new content, and the old one is not asked for again. */
const KEEP = 300;
/** @type {Map<string, Buffer>} */
const kept = new Map();

/** @param {Buffer} body @param {"br" | "gzip"} encoding @param {string} etag */
async function compressed(body, encoding, etag) {
  const key = `${encoding} ${etag}`;
  const hit = kept.get(key);
  if (hit) return hit;
  const out = encoding === "br" ? await brotli(body, BROTLI) : await gzip(body);
  kept.set(key, out);
  for (const oldest of kept.keys()) {
    if (kept.size <= KEEP) break;
    kept.delete(oldest);
  }
  return out;
}

/**
 * Answer a request with a content.
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 * @param {number} code
 * @param {Buffer | string} content
 * @param {{ "content-type": string, "cache-control": string }} headers
 */
export async function answerStatic(req, res, code, content, headers) {
  const body = Buffer.from(content);
  const etag = `W/"${crypto.createHash("sha1").update(body).digest("base64url")}"`;
  const text = headers["content-type"].startsWith("text/") && body.length >= MIN_BYTES;
  const head = { ...headers, etag, ...(text ? { vary: "Accept-Encoding" } : {}) };
  const known = (req.headers["if-none-match"] ?? "").split(",").map(t => t.trim());
  if (code === 200 && (known.includes(etag) || known.includes("*"))) {
    res.writeHead(304, head);
    res.end();
    return;
  }
  const encoding = text ? encodingFor(req.headers["accept-encoding"]) : null;
  const sent = encoding ? await compressed(body, encoding, etag) : body;
  res.writeHead(code, {
    ...head,
    ...(encoding ? { "content-encoding": encoding } : {}),
    "content-length": sent.length
  });
  res.end(sent);
}
