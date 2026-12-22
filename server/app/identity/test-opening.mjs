/* The guards of a test-only identity (the twin: header x-app-test-person, its signed cookie, /api/test/*).
   On a started server it exists only when ALL hold:
     1. MOONSHINE_TEST_HOOKS=1 in the environment of the start;
     2. NODE_ENV is not "production";
     3. the request's socket comes from this machine (127.0.0.1 or ::1; a header is never read) and it carries no forwarding
        header (x-forwarded-for, forwarded, x-real-ip: the rule of the test opening);
     4. the start says so loudly (server/server.mjs prints TEST_IDENTITY_LINE).
   An in-process router of a test (no start, no sign-in connector handed over) keeps the twin as its tests set it. */

export const TEST_HOOKS_VAR = "MOONSHINE_TEST_HOOKS";
export const testIdentityOn = (env = process.env) => env[TEST_HOOKS_VAR] === "1" && env.NODE_ENV !== "production";
export const TEST_IDENTITY_LINE =
  "[server] TEST IDENTITY IS ON (MOONSHINE_TEST_HOOKS=1): x-app-test-person and /api/test/sign-in give an identity to requests from this machine. Never on a real installation.";

const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
/** True when the request's socket comes from this machine's loopback. Headers are never read.
    @param {{ socket?: { remoteAddress?: string } }} req */
export const fromThisMachine = req => LOCAL.has(String(req?.socket?.remoteAddress ?? ""));
