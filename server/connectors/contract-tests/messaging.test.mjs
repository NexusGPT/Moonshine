/* The messaging contract tests (server/connectors/contracts/messaging.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/messaging.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("messaging", [["messaging-wrong-shape", "send", "send() answered a wrong shape: expected"]]);
