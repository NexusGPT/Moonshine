/* A refusal an action use case returns: a contract error code, the message shown as is, the field. */

export class ActionRefusal extends Error {
  constructor(code, message, field = null) {
    super(message);
    this.name = "ActionRefusal";
    this.code = code;
    this.field = field;
  }
}

export const refuse = (code, message, field = null) => {
  throw new ActionRefusal(code, message, field);
};

/** One change row of an ActionResult. */
export const change = (record, id, field, before, after) => ({ record, id, field, before, after });
