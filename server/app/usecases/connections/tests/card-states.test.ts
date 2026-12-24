/* The state of the cards of a fresh install's connectors (issue 1.4): the e-mail and typing-suggestions "off" connectors
   say "switched off", never "connected", and offer nothing to test; the sample people search and the dry run say connected,
   with noAccount (a person has no account of their own to connect). The real connectors, loaded as the server loads them.
   Run: node --test server/app/usecases/connections/tests/card-states.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConnector } from "../../../../connectors/registry.ts";
import { cardOf } from "../connector-keys.ts";

const card = async (kind: string, name: string) => cardOf(await loadConnector(kind, name), {}, { env: {} });

test("an off connector's card says switched off and offers nothing to test", async () => {
  for (const kind of ["email", "typing-suggestions"]) {
    const c = await card(kind, "off");
    assert.deepEqual([c.state, c.can], ["switched off", []], kind);
  }
});

test("the sample people search and the dry run say connected, with no account of a person's own", async () => {
  for (const [kind, name] of [
    ["people-search", "sample"],
    ["messaging", "dry-run"]
  ]) {
    const c = await card(kind, name);
    assert.deepEqual([c.state, c.noAccount], ["connected", true], `${kind}/${name}`);
  }
});

test("a connector that reaches an outside account has one of a person's own", async () => {
  const c = await card("people-search", "pdl");
  assert.equal(c.noAccount, false);
});

test("a card says whether its data is invented, and carries the logo of its service", async () => {
  assert.equal((await card("crm", "sample")).sample, true);
  const real = await card("crm", "hubspot");
  assert.equal(real.sample, false);
  assert.match(real.logo?.paths?.[0][1] ?? "", /^M/);
  assert.equal((await card("crm", "sample")).logo, undefined);
});
