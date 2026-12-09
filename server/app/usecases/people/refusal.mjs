/* A People or notes use case refuses with a contract error code (docs/CONTRACT.md "Error shape").
   A screen read turns it into `{ error }` with the code's HTTP status; an action into `{ ok: false, action, error }`. */

export class PeopleRefusal extends Error {
  /** @param {"invalid"|"forbidden"|"not-found"|"conflict"|"refused"} code @param {string} message @param {string|null} field */
  constructor(code, message, field = null) {
    super(message);
    this.name = "PeopleRefusal";
    this.code = code;
    this.field = field;
  }
}
