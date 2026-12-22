/* The scheduled-jobs connector "timer": runs the jobs the core gives to start() at their due times, inside the app's
   server, one run per due time across every server process on one database (a lease document in app_state).
   Contract: server/connectors/contracts/scheduled-jobs.mjs (guide docs/connectors/scheduled-jobs.md); the timer
   itself: lib/jobs.mjs.

   create({ settings, env, db }) answers the connector:
     start({ jobs: [{ name, everyMinutes }], run })   -> { running: [names] }   run(name) -> Promise<{ ok, note? }>
     stop({})                                         -> { stopped: true }
     connect.test({})                                 -> { state: "connected" } | { state: "failed", reason }
     close()                                          -> stops the timer and ends the pool this connector opened
   The database: the db the core gives (the app's pool), else DATABASE_URL (a pool of 2 opened on the first due time),
   else none: then the lease is kept in this process only and connect.test says so. No key: the timer reaches no
   outside service. */

import { createRequire } from "node:module";
import { createTimer } from "./lib/jobs.mjs";

/** @import { Pg, StartInput } from "./lib/jobs.mjs" */
/** @import { Env } from "../../../server/connectors/contracts/_shapes.mjs" */

const pg = createRequire(import.meta.url)("pg");
const NO_DATABASE = "no database: set DATABASE_URL so that two server processes never run one due job twice";
const NO_ANSWER = "the database did not answer: check DATABASE_URL and that the database server runs";

/** @param {Pick<import("../../../server/connectors/contracts/_shapes.mjs").Given, "settings" | "env" | "db">} [given] */
export default function create({ env = process.env, db = null } = {}) {
  /** @type {(Pg & { end: () => Promise<void>, on: (event: string, listener: () => void) => void }) | null} */
  let own = null;
  if (!db && env?.DATABASE_URL) {
    const pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: 2,
      connectionTimeoutMillis: 5_000,
      application_name: "scheduled-jobs-timer"
    });
    own = pool;
    pool.on("error", () => {}); // an idle connection that drops: the next statement opens another
  }
  /** @type {Pg | null} */
  const database = db ?? own;
  const timer = createTimer({ db: database });
  return {
    label: "Timer of this app",
    connect: {
      async test() {
        if (!database) return { state: "failed", reason: NO_DATABASE };
        try {
          await database.query("select 1");
          return { state: "connected" };
        } catch {
          return { state: "failed", reason: NO_ANSWER };
        }
      }
    },
    start: (/** @type {StartInput} */ input) => timer.start(input),
    stop: () => timer.stop(),
    async close() {
      await timer.stop();
      if (own) await own.end();
      own = null;
    }
  };
}
