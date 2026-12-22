/* A pool use case refuses with a contract error code (docs/CONTRACT.md "Error shape").
   The route turns it into `{ ok: false, action, error }` with the code's HTTP status. */

export class PoolRefusal extends Error {
  code: "invalid" | "forbidden" | "not-found" | "conflict" | "refused";
  field: string | null;
  constructor(
    code: "invalid" | "forbidden" | "not-found" | "conflict" | "refused",
    message: string,
    field: string | null = null
  ) {
    super(message);
    this.name = "PoolRefusal";
    this.code = code;
    this.field = field;
  }
}
