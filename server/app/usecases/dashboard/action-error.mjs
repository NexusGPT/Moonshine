/* A refusal an action use case returns: a contract error code, the message shown as is, the field. */

/** @import { ErrorCode } from "../../router.mjs" */
/** @import { Change, JsonValue } from "../../../../src/contracts/types.ts" */

export class ActionRefusal extends Error {
  /** @param {ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "ActionRefusal";
    this.code = code;
    this.field = field;
  }
}

/** @type {(code: ErrorCode, message: string, field?: string | null) => never} */
export const refuse = (code, message, field = null) => {
  throw new ActionRefusal(code, message, field);
};

/** One change row of an ActionResult. */
/** @param {string} record @param {string} id @param {string} field @param {JsonValue} before @param {JsonValue} after @returns {Change} */
export const change = (record, id, field, before, after) => ({
  record,
  id,
  field,
  before,
  after
});
