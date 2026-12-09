/* The error words of every connector. A connector throws ConnectorError with one of these codes; the core
   shows the screen's own error state for it and never the connector's raw message to a person. */

export const ERROR_CODES = Object.freeze({
  "not-connected": "the connector has no key or no sign-in yet: open Connections",
  refused: "the outside service refused the key or the request",
  unavailable: "the outside service did not answer in time",
  "rate-limited": "the outside service asks to wait before the next call",
  "not-found": "no record with this id",
  invalid: "the input does not have the contract's shape",
  "needs-ocr": "the file holds pictures of pages and no text: reading it needs OCR, which is off",
});

export class ConnectorError extends Error {
  constructor(code, message) {
    if (!Object.hasOwn(ERROR_CODES, code)) throw new TypeError(`ConnectorError: ${code} is not an error word of server/connectors/errors.mjs`);
    super(message || ERROR_CODES[code]);
    this.name = "ConnectorError";
    this.code = code;
  }
}

/* The loader's error: one line, "connector <kind>/<name> did not load: <reason>". */
export class ConnectorLoadError extends Error {
  constructor(kind, name, reason) {
    super(`connector ${kind}/${name} did not load: ${reason}`);
    this.name = "ConnectorLoadError";
    this.kind = kind;
    this.connector = name;
  }
}
