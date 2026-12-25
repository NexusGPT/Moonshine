/* The error words of every connector. A connector throws ConnectorError with one of these codes; the core
   shows the screen's own error state for it and never the connector's raw message to a person.
   busy is a wait, not a failure: a people-search run keeps running and asks the same page again later
   (server/app/routes/v3/people-run.ts RUN_WAITS). not-yet and rate-limited are waits too: the sequences job holds the
   step and asks again the next day (server/app/schedule/sequences.ts).
   A connector adds what it knows with Object.assign(new ConnectorError(code, words), { ... }): the optional fields of the class
   below. They are only declared: an error that was given none has none, so "retryAfter" in e says whether a wait was named. */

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

export type ErrorCode = keyof typeof ERROR_CODES;

export class ConnectorError extends Error {
  code: ErrorCode;
  /** the seconds the outside service asks to wait */
  declare retryAfter?: number;
  /** true when the service took a paid ask but its answer could not be read: the caller counts its price */
  declare accepted?: boolean;
  /** with refused: the permissions the service did not give, in its own names; without them the key itself is wrong */
  declare missing?: string[];
  /** the permissions that were read with success */
  declare read?: string[];
  /** the box or the step of the Connect window to mark */
  declare mark?: string;
  constructor(code: ErrorCode, message?: string) {
    if (!Object.hasOwn(ERROR_CODES, code))
      throw new TypeError(`ConnectorError: ${code} is not an error word of server/connectors/errors.ts`);
    super(message || ERROR_CODES[code]);
    this.name = "ConnectorError";
    this.code = code;
  }
}

/** The error word a caught value carries, or undefined. */
export const codeOf = (e: unknown) => (typeof e === "object" && e !== null && "code" in e ? e.code : undefined);
/** The sentence of a caught value. */
export const messageOf = (e: unknown) =>
  String((typeof e === "object" && e !== null && "message" in e ? e.message : null) ?? e);

/* The loader's error: one line, "connector <kind>/<name> did not load: <reason>". */
export class ConnectorLoadError extends Error {
  kind: string;
  connector: string;
  constructor(kind: string, name: string, reason: string) {
    super(`connector ${kind}/${name} did not load: ${reason}`);
    this.name = "ConnectorLoadError";
    this.kind = kind;
    this.connector = name;
  }
}
