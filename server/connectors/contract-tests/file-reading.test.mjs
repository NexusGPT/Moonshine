/* The file-reading contract tests (server/connectors/contracts/file-reading.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/file-reading.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("file-reading", [["file-reading-wrong-shape", "read", "read() answered a wrong shape: expected"]]);
