/* The typing-suggestions contract tests (server/connectors/contracts/typing-suggestions.ts) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/typing-suggestions.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.ts";

kindTests("typing-suggestions", [
  ["typing-suggestions-wrong-shape", "suggest", "suggest() answered a wrong shape: expected"]
]);
