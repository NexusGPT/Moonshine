/* The Postgres server of every database test and seed script: the one DATABASE_URL names. The public checks set
   postgres://app@127.0.0.1:54329/app_test, which is also the default here. A test makes its own scratch databases on
   that server and drops them at its end; nothing else picks a server. */
const url = new URL(process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test");
const who = url.username ? `${url.username}${url.password ? `:${url.password}` : ""}@` : "";

/** The server, without a database: "postgres://user@host:port". */
export const TEST_SERVER = `${url.protocol}//${who}${url.host}`;

/** The same server as "user@host:port", the form the scratch helpers build their addresses from. */
export const TEST_HOST = `${who}${url.host}`;

/** The address of one database on the test server. @param {string} name */
export const testDatabaseUrl = name => `${TEST_SERVER}/${name}`;
