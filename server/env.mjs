/* Env validation — fail FAST with a table, never half-boot (a partial env half-breaks:
   UI fine, API 500 — the measured class). Zod-validated once at boot; import { env }
   everywhere server-side. Copy .env.example to start.

   Order of settings: the process environment FIRST, then `.env.local` at the repo root
   (gitignored and dockerignored) for keys the environment does not set. A key set in
   both keeps the environment's value. */

import { z } from "zod";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const LOCAL_ENV = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), ".env.local");
if (existsSync(LOCAL_ENV)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(LOCAL_ENV, "utf8")))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// An empty value ("DATABASE_URL=") means unset, never "connect to nothing".
const emptyAsUnset = (/** @type {unknown} */ v) => (v === "" ? undefined : v);

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  // Moonshine state lives in Postgres (Neon when hosted). Unset = the server still boots and
  // reports the database "not configured". A secret: environment only, never a tracked file.
  // The message never echoes the value.
  DATABASE_URL: z.preprocess(
    emptyAsUnset,
    z
      .string()
      .regex(/^postgres(ql)?:\/\//, "must be a postgres:// or postgresql:// connection string")
      .optional()
  ),
  // The test twin: "1" turns on the test-only routes (route definitions marked `twin: true`).
  // Local test server only; refused in production (below).
  APP_TWIN: z.preprocess(emptyAsUnset, z.enum(["0", "1"]).optional()),
  // The settings file (server/settings/load.mjs): a path from the repository root; unset = moonshine.settings.yaml.
  // The settings name the connector of each kind; the server loads them at start (server/connectors/registry.mjs).
  MOONSHINE_SETTINGS: z.preprocess(
    emptyAsUnset,
    z
      .string()
      .regex(/\.ya?ml$/, "a .yaml file")
      .optional()
  ),
  // "1" writes one [sql] log line per statement (server/app/db/sql-log.mjs: the text, never the values). Unset = only the
  // statements that fail or are slow.
  MOONSHINE_SQL_LOG: z.preprocess(emptyAsUnset, z.enum(["0", "1"]).optional()),
  // Auth seam (both or neither): "email:password,email2:pass2" + a cookie-signing secret
  AUTH_USERS: z.string().optional(),
  // Full accounts mode: self-serve signup + verification/reset/deletion flows
  // (needs APP_SECRET; mail goes to the dev outbox until SMTP_URL is wired)
  AUTH_MODE: z.enum(["accounts"]).optional(),
  SMTP_URL: z.string().optional(),
  // job seam knobs: recurring digest interval + its mail target (both optional)
  DIGEST_EVERY_MS: z.coerce.number().int().positive().optional(),
  // trash retention in DAYS (fractional ok); 0/unset = keep trashed rows forever
  TRASH_RETENTION_DAYS: z.coerce.number().nonnegative().optional(),
  DIGEST_TO: z.string().optional(),
  // How long a job may sit "running" before the scheduler declares its process
  // dead and flips it to failed with a reason, so the UI never inherits an
  // eternal "running" (server/jobs.mjs).
  JOB_STALE_MS: z.coerce.number().int().positive().default(600_000),
  APP_SECRET: z.string().min(16, "APP_SECRET must be ≥16 chars").optional(),
  // The Nexus platform, for the connectors that use it (server-side only, never reaches the browser).
  NEXUS_API_KEY: z.string().startsWith("nxs_").optional(),
  NEXUS_BASE_URL: z.string().url().optional()
  // No AI task id lives here: each AI step is a folder (ai-steps/<step>/) and its runner is a setting
  // (moonshine.settings.yaml, ai_steps). A connector's key comes from the environment or the Connections screen.
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("[env] INVALID environment — fix and reboot:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}
export const env = parsed.data;

if ((env.AUTH_USERS || env.AUTH_MODE) && !env.APP_SECRET) {
  console.error(
    "[env] AUTH_USERS/AUTH_MODE is set but APP_SECRET is missing — sessions cannot be signed. Set both or neither."
  );
  process.exit(1);
}

export const APP_TWIN = env.APP_TWIN === "1";
if (APP_TWIN && process.env.NODE_ENV === "production") {
  console.error("[env] APP_TWIN=1 is refused in production: test sign-in and test reset never run on the hosted app.");
  process.exit(1);
}

export const ACCOUNTS_ENABLED = Boolean(env.AUTH_MODE === "accounts" && env.APP_SECRET);
export const AUTH_ENABLED = Boolean((env.AUTH_USERS || ACCOUNTS_ENABLED) && env.APP_SECRET);
export const USERS = new Map(
  (env.AUTH_USERS ?? "")
    .split(",")
    .map(pair => pair.trim())
    .filter(Boolean)
    .map(pair => {
      const i = pair.indexOf(":");
      return [pair.slice(0, i).toLowerCase(), pair.slice(i + 1)];
    })
);
