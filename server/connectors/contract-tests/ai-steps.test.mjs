/* The ai-steps contract tests (server/connectors/contracts/ai-steps.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/ai-steps.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("ai-steps", [["ai-steps-wrong-shape", "run", "run() answered a wrong shape: expected"]]);
