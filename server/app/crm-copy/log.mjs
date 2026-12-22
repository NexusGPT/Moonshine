/* The log lines of the import engine: the object, counts and a code from a FIXED list. Never a name, a mail, a phone or a text of CRM:
   an error text of CRM is never passed on (only its code), and a code that is not in the list is written as "other". */

export const PREFIX = "[crm-copy]";
export const CODES = Object.freeze([
  "unavailable",
  "not-found",
  "refused",
  "internal",
  "not-wired",
  "invalid",
  "other",
  "rate-limited",
  "page-failed",
  "detail-failed",
  "row-refused",
  "list-incomplete",
  "list-empty",
  "list-count-differs",
  "run-started",
  "run-resumed",
  "run-stopped",
  "run-done",
  "run-failed",
  "step-failed",
  "speed",
  "retry",
  "stalled",
  "list-read",
  "details-read",
  "domains-set",
  "paused",
  "pace-up",
  "heartbeat-failed",
  "budget",
  "refused-all",
  "rewound"
]);
const SET = new Set(CODES);

/** @param {string} code */
export const codeOf = code => (SET.has(code) ? code : "other");

/** The default sink: one console line. Tests pass their own. @param {string} line */
export const consoleLog = line => console.log(line);

/** @typedef {(line: string) => void} Sink */
/** @typedef {(what: string, code: string, counts?: Record<string, unknown>) => void} Log */
/** A logger writing "[crm-copy] <what>: <code> k=v k=v" with counts only. @param {Sink} [sink] @returns {Log} */
export function makeLog(sink = consoleLog) {
  return (what, code, counts = {}) => {
    const extra = Object.entries(counts)
      .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
      .map(([k, v]) => ` ${k}=${v}`)
      .join("");
    sink(`${PREFIX} ${/^[A-Za-z0-9_.:-]{1,60}$/.test(what) ? what : "?"}: ${codeOf(code)}${extra}`);
  };
}
