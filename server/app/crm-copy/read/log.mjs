/* The log lines of the read routes: the route, a code from a fixed list and counts. Never a name, a mail, a phone, a text of CRM or a find text. */

export const PREFIX = "[crm-copy-read]";
const ROUTES = new Set([
  "status",
  "people",
  "person",
  "clients",
  "client",
  "client-proposals",
  "client-activity",
  "logos",
  "requests",
  "request"
]);
const CODES = new Set(["ok", "not-found", "invalid", "empty", "pick"]);

/** `[crm-copy-read] people: ok total=12 ms=34` (numbers only; any other value is left out).
    @param {string} route @param {string} code @param {Record<string, unknown>} [counts] */
export function readLog(route, code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(Number(v))}`)
    .join("");
  console.log(`${PREFIX} ${ROUTES.has(route) ? route : "?"}: ${CODES.has(code) ? code : "ok"}${extra}`);
}
