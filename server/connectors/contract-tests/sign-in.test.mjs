/* The sign-in contract tests (server/connectors/contracts/sign-in.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/sign-in.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("sign-in", [["sign-in-wrong-shape", "start", "start() answered a wrong shape: expected"]]);
