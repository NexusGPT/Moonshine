/* Invented data: no real person or company. */
/* Reads the journey fixtures (journeys/fixtures/app/**, read only). Read on call, never at import:
   the hosted image has no journeys/ folder and only test states read these files. */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../../../../journeys/fixtures/app/", import.meta.url));
const cache = new Map();

export function fixture(/** @type {string} */ name) {
  if (!cache.has(name)) {
    const text = readFileSync(DIR + name, "utf8");
    cache.set(name, name.endsWith(".json") ? JSON.parse(text) : text);
  }
  return cache.get(name);
}
