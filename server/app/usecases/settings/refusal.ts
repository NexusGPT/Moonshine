/* A refusal of the settings part: a contract error code (docs/CONTRACT.md "Error shape"), the message shown
   to the person as is, and the input field at fault (or null). The route turns it into the action answer. */

export class SettingsRefusal extends Error {
  code: import("../../router.ts").ErrorCode;
  field: string | null;
  constructor(code: import("../../router.ts").ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.name = "SettingsRefusal";
    this.code = code;
    this.field = field;
  }
}
