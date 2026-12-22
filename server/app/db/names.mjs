/* The ONE place where table column names (snake_case) meet wire fields (camelCase),
   docs/CONTRACT.md "Names": `ownerMemberId` <-> `owner_member_id`, `personAId` <-> `person_a_id`.

   Only top-level keys are renamed. The inside of a json/jsonb value is a wire value
   already and stays as stored.

   Round trip holds for every contract field (checked over every record schema by
   server/app/db/tests/names.test.mjs). It does NOT hold for a column whose segment starts
   with a digit (`step_1` -> `step1` -> `step1`): name such a column with a letter first. */

/* The one bridge between a column and a wire field that do not share a name. The database steps
   gave three columns neutral names (RENAME-MAP B14, B20, B21); the contract keeps its wire fields:
   - member `identity` (with its kind `identity_kind` beside it, unique on both) <-> `nexusIdentity`;
   - message `provider_message_id` <-> `providerMessageId`;
   - connection `provider_account_id` <-> `messagingAccountId` (the id of the account the messaging service gave).
   Each column exists in one table only. */
/** @type {Record<string, string>} */
const FIELD_OF_COLUMN = {
  identity: "nexusIdentity",
  provider_message_id: "providerMessageId",
  provider_account_id: "messagingAccountId"
};
/* a field name a stored document may still carry: written to its neutral column, never read back under that name */
const OLD_FIELD_NAMES = { unipileAccountId: "provider_account_id" };
/** @type {Record<string, string>} */
const COLUMN_OF_FIELD = {
  ...Object.fromEntries(Object.entries(FIELD_OF_COLUMN).map(([c, f]) => [f, c])),
  ...OLD_FIELD_NAMES
};

/** The kind of every identity Moonshine writes today: the login identity a Nexus session carries. */
export const IDENTITY_KIND = "nexus";

/** True when a column list writes a member's identity without its kind: the writer adds `identity_kind`.
    @param {string[]} columns */
export const needsIdentityKind = columns => columns.includes("identity") && !columns.includes("identity_kind");

/** `owner_member_id` -> `ownerMemberId`. @param {string} snake */
export function camelKey(snake) {
  if (Object.hasOwn(FIELD_OF_COLUMN, snake)) return FIELD_OF_COLUMN[snake];
  return snake.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

/** `ownerMemberId` -> `owner_member_id`. @param {string} camel */
export function snakeKey(camel) {
  if (Object.hasOwn(COLUMN_OF_FIELD, camel)) return COLUMN_OF_FIELD[camel];
  return camel.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
}

/** A database row with snake_case keys -> a wire object with camelCase keys. @param {Record<string, unknown>} row */
export function rowToWire(row) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [k, v] of Object.entries(row)) out[camelKey(k)] = v;
  return out;
}

/** A wire object with camelCase keys -> column names and values, in key order. @param {object} obj */
export function wireToColumns(obj) {
  /** @type {string[]} */
  const columns = [];
  /** @type {unknown[]} */
  const values = [];
  for (const [k, v] of Object.entries(obj)) {
    columns.push(snakeKey(k));
    values.push(v);
  }
  if (needsIdentityKind(columns)) {
    columns.push("identity_kind");
    values.push(IDENTITY_KIND);
  }
  return { columns, values };
}
