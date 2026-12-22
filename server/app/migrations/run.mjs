#!/usr/bin/env node
/* Usage: DATABASE_URL=postgres://… node server/app/migrations/run.mjs up|down|status
   Reads DATABASE_URL from the environment only. Prints one line per script.
   Exit codes: 0 ok · 1 a script or a refusal · 2 bad usage or a refused target. */

import { up, down, status, MigrationError } from "./runner.mjs";

/** @type {{ [name: string]: typeof up | typeof down | typeof status }} */
const COMMANDS = { up, down, status };
const command = process.argv[2];

if (!COMMANDS[command]) {
  console.error("usage: node server/app/migrations/run.mjs up|down|status");
  process.exit(2);
}

try {
  const lines = await COMMANDS[command]({
    connectionString: process.env.DATABASE_URL,
    allowRemote: process.env.APP_MIGRATE_ALLOW_REMOTE === "1"
  });
  for (const l of lines) console.log(l);
} catch (e) {
  if (e instanceof MigrationError) {
    console.error(e.message);
    process.exit(e.exitCode);
  }
  // A connection or driver error: its real message, never the connection string.
  console.error(
    `error: ${e instanceof Error ? e.message : e}${e instanceof Error && "code" in e && e.code ? ` (${e.code})` : ""}`
  );
  process.exit(1);
}
