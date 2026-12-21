/* The crm contract tests (server/connectors/contracts/crm.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/crm.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("crm", [
  ["crm-wrong-shape", "listNeeds", "listNeeds() answered a wrong shape: expected"],
  ["crm-no-window", "connect-window", "connect-window: missing"],
  ["crm-window-calls-other", "window-calls", "/api/v3/connections/messaging/fixture/send"],
  ["crm-views-wrong-shape", "viewPeople", "viewPeople() answered a wrong shape: expected"],
  ["crm-throws", "loads", "connector crm/fixture-crm-throws did not load: invented failure"]
]);
