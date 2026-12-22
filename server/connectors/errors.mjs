/* The error words of every connector. A connector throws ConnectorError with one of these codes; the core
   shows the screen's own error state for it and never the connector's raw message to a person.
   busy is a wait, not a failure: a people-search run keeps running and asks the same page again later
   (server/app/routes/v3/people-run.mjs RUN_WAITS). not-yet is a wait too: the sequences job holds the step and asks again
   the next day (server/app/schedule/sequences.mjs). A connector may set retryAfter on the error: the seconds the
   outside service asks to wait; and accepted: true when the service took a paid ask but its answer could not be read, so the caller
   counts its price (a similar run's credit ceiling). */

export const ERROR_CODES = Object.freeze({
  "not-connected": "the connector has no key or no sign-in yet: open Connections",
  refused: "the outside service refused the key or the request",
  unavailable: "the outside service did not answer in time",
  "rate-limited": "the outside service asks to wait before the next call",
  busy: "the outside service is busy: the same call may work in a moment",
  "not-yet": "the person cannot get this yet (on a network: not a connection): the same send may work later",
  "not-found": "no record with this id",
  invalid: "the input does not have the contract's shape",
  "needs-ocr": "the file holds pictures of pages and no text: reading it needs OCR, which is off"
});

/** @typedef {keyof typeof ERROR_CODES} ErrorCode */

export class ConnectorError extends Error {
  /** @param {ErrorCode} code @param {string} [message] */
  constructor(code, message) {
    if (!Object.hasOwn(ERROR_CODES, code))
      throw new TypeError(`ConnectorError: ${code} is not an error word of server/connectors/errors.mjs`);
    super(message || ERROR_CODES[code]);
    this.name = "ConnectorError";
    this.code = code;
  }
}

/** The error word a caught value carries, or undefined. @param {unknown} e */
export const codeOf = e => (typeof e === "object" && e !== null && "code" in e ? e.code : undefined);
/** The sentence of a caught value. @param {unknown} e */
export const messageOf = e => String((typeof e === "object" && e !== null && "message" in e ? e.message : null) ?? e);

/* The loader's error: one line, "connector <kind>/<name> did not load: <reason>". */
export class ConnectorLoadError extends Error {
  /** @param {string} kind @param {string} name @param {string} reason */
  constructor(kind, name, reason) {
    super(`connector ${kind}/${name} did not load: ${reason}`);
    this.name = "ConnectorLoadError";
    this.kind = kind;
    this.connector = name;
  }
}
