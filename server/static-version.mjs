/* Versioned screen file addresses.

   A screen page (an HTML file under /app/) names its scripts and stylesheets by plain address
   (<script src="screen-person.js">). The hosting edge keeps a .js or .css for 4 hours, so a browser
   that loaded a file before a push keeps the old one. When the server sends such a page, each LOCAL
   script and stylesheet address gets `?v=<first 10 hex characters of the sha1 of the file served>`:
   a new content is a new address, and the page itself is answered "no-cache".

   Left unchanged: an address with a query or a fragment, an address with a scheme (http:, https:,
   data:, ...) or starting with "//", and an address whose file does not exist. Nothing else in the
   page changes: the page is read byte for byte (latin1, one character per byte) and only the
   address text inside <script src> and <link href> is extended.

   Pure functions; the file system is passed in (stat, read), so the tests run on a temp folder. */
import crypto from "node:crypto";
import path from "node:path";

/** @typedef {(file: string) => string | null} VersionOf */
/** @typedef {(file: string) => string} ReadText */
/** @typedef {{ pagePath: string, root: string, versionOf: VersionOf, readText?: ReadText }} VersionOpts */

/** The version of a content: the first 10 hex characters of its sha1. */
export const versionOfContent = (/** @type {Buffer | Uint8Array | string} */ buf) =>
  crypto.createHash("sha1").update(buf).digest("hex").slice(0, 10);

/** A version lookup that hashes each file once and keeps the result while its size and change time
    stay the same. `fs` gives statSync and readFileSync. Answers null for a missing file or a folder. */
export function createVersioner(
  /** @type {{ statSync: (file: string) => { isFile(): boolean, size: number, mtimeMs: number }, readFileSync: (file: string) => Buffer }} */ fs
) {
  /** @type {Map<string, { size: number, mtimeMs: number, v: string }>} */
  const known = new Map(); // file path -> { size, mtimeMs, v }
  let hashed = 0;
  /** @param {string} file @returns {string | null} */
  function versionOf(file) {
    let st;
    try {
      st = fs.statSync(file);
    } catch {
      known.delete(file);
      return null;
    }
    if (!st.isFile()) return null;
    const hit = known.get(file);
    if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) return hit.v;
    const v = versionOfContent(fs.readFileSync(file));
    hashed += 1;
    known.set(file, { size: st.size, mtimeMs: st.mtimeMs, v });
    return v;
  }
  versionOf.hashCount = () => hashed;
  return versionOf;
}

/** The file a local address names, resolved as server.mjs resolves a request: the address is read
    against the page's request path, and its path joined under the served root. Null when the
    address is not one this module versions. */
export function localFileOf(/** @type {string} */ address, /** @type {string} */ pagePath, /** @type {string} */ root) {
  if (!address || /[?#]/.test(address)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith("//")) return null;
  let pathname;
  try {
    pathname = new URL(address, "http://x" + pagePath).pathname;
  } catch {
    return null;
  }
  return path.join(root, pathname);
}

const TAG = /<(script|link)\b[^>]*>/gi;
/** @type {{ [tag: string]: RegExp }} */
const ATTR = { script: /(\ssrc\s*=\s*)(["'])([^"'<>]*)\2/i, link: /(\shref\s*=\s*)(["'])([^"'<>]*)\2/i };
/** @type {{ [tag: string]: string }} */
const EXT = { script: ".js", link: ".css" };

/** The page with each local script (.js) and stylesheet (.css) address versioned.
    html: a latin1 string of the page bytes; pagePath: the request path of the page (for example
    "/app/ui/index.html"); root: the folder files are served from; versionOf(file) -> string|null. */
export function versionHtml(
  /** @type {string} */ html,
  /** @type {VersionOpts} */ { pagePath, root, versionOf, readText }
) {
  const versioned = html.replace(TAG, (tag, name) => {
    const kind = name.toLowerCase();
    return tag.replace(ATTR[kind], (whole, lead, quote, address) => {
      if (!address.toLowerCase().endsWith(EXT[kind])) return whole;
      const file = localFileOf(address, pagePath, root);
      const v = file && versionOf(file);
      return v ? `${lead}${quote}${address}?v=${v}${quote}` : whole;
    });
  });
  const first = MODULE_TAG.exec(html);
  if (!readText || !first) return versioned;
  const entries = [...html.matchAll(new RegExp(MODULE_TAG.source, "gi"))]
    .map(t => ATTR.script.exec(t[0]))
    .map(m => m && localFileOf(m[3], pagePath, root))
    .filter(f => f !== null);
  const imports = importMapOf(entries, { root, versionOf, readText });
  if (!Object.keys(imports).length) return versioned;
  const map = `<script type="importmap">${JSON.stringify({ imports })}</script>\n`;
  const found = MODULE_TAG.exec(versioned);
  if (!found) throw new TypeError("the versioned page lost its module script");
  const at = found.index;
  return versioned.slice(0, at) + map + versioned.slice(at);
}

const MODULE_TAG = /<script\b[^>]*\btype\s*=\s*["']module["'][^>]*>/i;
const IMPORTS =
  /^\s*(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm;

/** The import map of a page's module scripts: every module they reach through a local import, mapped to its versioned
    address. A module's own imports name plain addresses ("./words.js"), which the page's ?v= does not reach; the map,
    in the page that is never cached, gives each one its version, so a push never mixes old and new modules. */
export function importMapOf(
  /** @type {string[]} */ entries,
  /** @type {{ root: string, versionOf: VersionOf, readText: ReadText }} */ { root, versionOf, readText }
) {
  /** @type {{ [url: string]: string }} */
  const imports = {};
  const seen = new Set();
  const queue = [...entries];
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    if (seen.has(file)) continue;
    seen.add(file);
    let text;
    try {
      text = readText(file);
    } catch {
      continue;
    }
    for (const m of text.matchAll(IMPORTS)) {
      const spec = m[1] ?? m[2] ?? m[3] ?? "";
      if (!spec.startsWith(".")) continue;
      const target = path.resolve(path.dirname(file), spec);
      const v = versionOf(target);
      if (!v) continue;
      const url = "/" + path.relative(root, target).split(path.sep).join("/");
      imports[url] = `${url}?v=${v}`;
      queue.push(target);
    }
  }
  return imports;
}

/** Whether a resolved file is a screen page this module versions: an .html file under <root>/app/. */
export const isScreenPage = (/** @type {string} */ file, /** @type {string} */ root) => {
  const rel = path.relative(root, file).split(path.sep).join("/");
  return rel.startsWith("app/") && rel.toLowerCase().endsWith(".html");
};

/** The bytes to send for a screen page: the page bytes with the addresses versioned. */
export const versionPageBytes = (/** @type {Uint8Array} */ bytes, /** @type {VersionOpts} */ opts) =>
  Buffer.from(versionHtml(Buffer.from(bytes).toString("latin1"), opts), "latin1");
