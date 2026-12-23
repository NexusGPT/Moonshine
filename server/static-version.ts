/* Versioned screen file addresses.

   A screen page (an HTML file under /app/) names its scripts and stylesheets by plain address
   (<script src="../_vendor/lib.js">). The hosting edge keeps a .js or .css for 4 hours, so a browser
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

export type VersionOf = (file: string) => string | null;
export type VersionOpts = { pagePath: string; root: string; versionOf: VersionOf };

/** The version of a content: the first 10 hex characters of its sha1. */
export const versionOfContent = (buf: Buffer | Uint8Array | string) =>
  crypto.createHash("sha1").update(buf).digest("hex").slice(0, 10);

/** A version lookup that hashes each file once and keeps the result while its size and change time
    stay the same. `fs` gives statSync and readFileSync. Answers null for a missing file or a folder. */
export function createVersioner(fs: {
  statSync: (file: string) => { isFile(): boolean; size: number; mtimeMs: number };
  readFileSync: (file: string) => Buffer;
}) {
  const known: Map<string, { size: number; mtimeMs: number; v: string }> = new Map(); // file path -> { size, mtimeMs, v }
  let hashed = 0;
  function versionOf(file: string): string | null {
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

/** The file a local address names, resolved as server.ts resolves a request: the address is read
    against the page's request path, and its path joined under the served root. Null when the
    address is not one this module versions. */
export function localFileOf(address: string, pagePath: string, root: string) {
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
const ATTR: { [tag: string]: RegExp } = {
  script: /(\ssrc\s*=\s*)(["'])([^"'<>]*)\2/i,
  link: /(\shref\s*=\s*)(["'])([^"'<>]*)\2/i
};
const EXT: { [tag: string]: string } = { script: ".js", link: ".css" };

/** The page with each local script (.js) and stylesheet (.css) address versioned.
    html: a latin1 string of the page bytes; pagePath: the request path of the page (for example
    "/app/ui/index.html"); root: the folder files are served from; versionOf(file) -> string|null. */
export function versionHtml(html: string, { pagePath, root, versionOf }: VersionOpts) {
  return html.replace(TAG, (tag, name) => {
    const kind = name.toLowerCase();
    return tag.replace(ATTR[kind], (whole, lead, quote, address) => {
      if (!address.toLowerCase().endsWith(EXT[kind])) return whole;
      const file = localFileOf(address, pagePath, root);
      const v = file && versionOf(file);
      return v ? `${lead}${quote}${address}?v=${v}${quote}` : whole;
    });
  });
}

/** Whether a resolved file is a screen page this module versions: an .html file under <root>/app/. */
export const isScreenPage = (file: string, root: string) => {
  const rel = path.relative(root, file).split(path.sep).join("/");
  return rel.startsWith("app/") && rel.toLowerCase().endsWith(".html");
};

/** The bytes to send for a screen page: the page bytes with the addresses versioned. */
export const versionPageBytes = (bytes: Uint8Array, opts: VersionOpts) =>
  Buffer.from(versionHtml(Buffer.from(bytes).toString("latin1"), opts), "latin1");
