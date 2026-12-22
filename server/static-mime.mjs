/* The type of a static file, by its extension (used by server/server.mjs for every file under dist/ or public/).
   A browser loads a script module only when its type is a script type: ".mjs" must be here (the PDF reader of the file viewer). */
import path from "node:path";

export const FALLBACK_TYPE = "application/octet-stream";
/** @type {{ [extension: string]: string }} */
export const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mjs": "text/javascript",
  ".txt": "text/plain; charset=utf-8"
};
export const typeOf = (/** @type {string} */ file) => MIME[path.extname(String(file)).toLowerCase()] || FALLBACK_TYPE;
