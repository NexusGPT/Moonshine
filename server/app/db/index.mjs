/* The one entry point of the Moonshine database layer. */

/** @typedef {import("./database.mjs").Database} Database */
/** @typedef {import("./database.mjs").Queryable} Queryable */

export { createDatabase, DatabaseError, faultOf } from "./database.mjs";
export { readDatabaseHealth } from "./health.mjs";
export { camelKey, snakeKey, rowToWire, wireToColumns, needsIdentityKind, IDENTITY_KIND } from "./names.mjs";
export { withRequestScope, statementCount } from "./sql-log.mjs";
