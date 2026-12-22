/* The sign-in contract tests (server/connectors/contracts/sign-in.ts) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/sign-in.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.ts";

kindTests("sign-in", [["sign-in-wrong-shape", "start", "start() answered a wrong shape: expected"]]);
