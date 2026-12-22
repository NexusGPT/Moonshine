/* The messaging contract tests (server/connectors/contracts/messaging.ts) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/messaging.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.ts";

kindTests("messaging", [["messaging-wrong-shape", "send", "send() answered a wrong shape: expected"]]);
