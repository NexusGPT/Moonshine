/* The Moonshine seed: one loader and 28 named states ('base', 'J1'..'J27').
   - loadState(name, { db, now }) empties the Moonshine tables and loads the state (test twin only).
   - buildState(name, now) returns the rows without a database.
   - `node server/app/seed/run.mjs base` loads 'base' into an EMPTY database (the hosted door). */

export { loadState, buildState, emptyAppTables } from "./loader.mjs";
export { STATE_NAMES } from "./states/index.mjs";
export { SeedError, tableOf } from "./rows.mjs";
