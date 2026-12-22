/* A refusal an action use case returns: a contract error code, the message shown as is, the field. */

import type { ErrorCode } from "../../router.ts";
import type { Change, JsonValue } from "../../../../src/contracts/types.ts";

export class ActionRefusal extends Error {
  code: ErrorCode;
  field: string | null;
  constructor(code: ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.name = "ActionRefusal";
    this.code = code;
    this.field = field;
  }
}

export const refuse: (code: ErrorCode, message: string, field?: string | null) => never = (
  code,
  message,
  field = null
) => {
  throw new ActionRefusal(code, message, field);
};

/** One change row of an ActionResult. */
export const change = (record: string, id: string, field: string, before: JsonValue, after: JsonValue): Change => ({
  record,
  id,
  field,
  before,
  after
});
