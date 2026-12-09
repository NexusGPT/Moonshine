/* A pool use case refuses with a contract error code (docs/CONTRACT.md "Error shape").
   The route turns it into `{ ok: false, action, error }` with the code's HTTP status. */

export class PoolRefusal extends Error {
  /** @param {"invalid"|"forbidden"|"not-found"|"conflict"|"refused"} code @param {string} message @param {string|null} field */
  constructor(code, message, field = null) {
    super(message);
    this.name = "PoolRefusal";
    this.code = code;
    this.field = field;
  }
}
