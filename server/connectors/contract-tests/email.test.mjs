/* The e-mail contract tests (server/connectors/contracts/email.ts) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/email.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.ts";

kindTests("email", [["email-wrong-shape", "send", "send() answered a wrong shape: expected"]]);
