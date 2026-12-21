/* The configuration the library's own command-line tool reads (the development tool "auth", pinned in package.json),
   to write the SQL of the library's tables for Postgres:
     DATABASE_URL=<an empty scratch database> pnpm dlx auth@1.7.30 generate --config connectors/sign-in/local/cli-config.mjs --output <file>.sql --yes
   It reads the same options as the connector (lib/auth.mjs), so the SQL holds the two fields of lib/auth.mjs.
   The app's database step 0008 (server/app/migrations/sql/) is that SQL. Never used by the running app; it signs
   nothing, so it is given no secret. */

import pg from "pg";
import { betterAuth } from "better-auth";
import { authOptions } from "./lib/auth.mjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
export const auth = betterAuth(authOptions({ pool, secret: undefined }));
export default auth;
