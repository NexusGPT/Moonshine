/* The people-search contract tests (server/connectors/contracts/people-search.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/people-search.test.mjs   (CONNECTOR=<name> for another connector) */
import { kindTests } from "./_kind-test.mjs";

kindTests("people-search", [["people-search-wrong-shape","search","search() answered a wrong shape: expected"],["people-search-refuses-section","section-values","section loc (Locations)"],["people-search-private-part","private-part","getProfile() answered gender"]]);
