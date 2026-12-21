/* The scheduled-jobs contract tests (server/connectors/contracts/scheduled-jobs.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/scheduled-jobs.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("scheduled-jobs", [["scheduled-jobs-wrong-shape", "start", "start() answered a wrong shape: expected"]]);
