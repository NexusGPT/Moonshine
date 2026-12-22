/* recordedExecute(action, input): answers one action of the CRM tool from the hand-written recorded replies of
   ./recorded/<action>.json (invented data in the tool's answer shape; nothing was recorded from a live call). It is the
   connector's answer when the environment names no tool, and the stand-in of the tests.
   - A search file holds one `result`; the replay applies the filters the connector sends: opportunityStates (a state
     code), keywords with keywordsType "fullName" (every word in the first and last name, case ignored), and the page
     (a page after the first is empty; maxResults rows at most).
   - A get file holds `byId`; an id it does not hold throws code "not-found", as the tool client does for the tool
     endpoint's 404.
   - An action with no file, or any action that is not a read, throws "refused": a write is never recorded. */

import { readFileSync, existsSync } from "node:fs";
import { NexusAdapterError } from "../../../../_lib/nexus-client/errors.mjs";
import { READ_ACTION_RE } from "./guard.mjs";

const DIR = new URL("./recorded/", import.meta.url);
const ACTION_RE = /^[A-Za-z][A-Za-z0-9]{0,79}$/;
/** The recorded file of each action, read once; null: none. @type {Map<string, { byId?: { [id: string]: unknown }, result: { data?: unknown, meta?: object } } | null>} */
const cache = new Map();

function fileOf(/** @type {string} */ action) {
  if (!cache.has(action)) {
    const url = new URL(`./${action}.json`, DIR);
    cache.set(action, existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : null);
  }
  return cache.get(action);
}

const words = (/** @type {unknown} */ s) =>
  String(s ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/** @param {{ data?: unknown, meta?: object }} result @param {{ [name: string]: unknown }} input */
function search(result, input) {
  let rows = Array.isArray(result.data) ? result.data : [];
  if (input.opportunityStates !== undefined)
    rows = rows.filter(r => Number(r.attributes?.state) === Number(input.opportunityStates));
  if (input.keywords) {
    const want = words(input.keywords);
    rows = rows.filter(r => {
      const a = r.attributes ?? {};
      const have = input.keywordsType === "fullName" ? `${a.firstName ?? ""} ${a.lastName ?? ""}` : JSON.stringify(a);
      return want.every(w => have.toLowerCase().includes(w));
    });
  }
  const page = typeof input.page === "number" && Number.isInteger(input.page) && input.page > 1 ? input.page : 1;
  const size = Number(input.maxResults) > 0 ? Number(input.maxResults) : rows.length;
  const total = rows.length;
  rows = rows.slice((page - 1) * size, page * size);
  return structuredClone({ ...result, meta: { ...(result.meta ?? {}), totals: { rows: total } }, data: rows });
}

/** @param {string} action @param {{ [name: string]: unknown }} [input] */
export async function recordedExecute(action, input = {}) {
  if (typeof action !== "string" || !ACTION_RE.test(action) || !READ_ACTION_RE.test(action)) {
    throw new NexusAdapterError(
      "refused",
      `The recorded replies answer reads only; "${String(action).slice(0, 80)}" is not one`
    );
  }
  const file = fileOf(action);
  if (!file) throw new NexusAdapterError("refused", `No recorded reply for the action "${action}"`);
  if (file.byId) {
    const hit = file.byId[String(input?.id ?? "")];
    if (!hit) throw new NexusAdapterError("not-found", "The recorded replies hold no record with this id");
    return structuredClone(hit);
  }
  return search(file.result, input ?? {});
}
