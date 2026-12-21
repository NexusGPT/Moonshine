/* The company-logos contract tests (server/connectors/contracts/company-logos.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/company-logos.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("company-logos", [["company-logos-wrong-shape", "find", "find() answered a wrong shape: expected"]]);
