/* The tag that says which parts of the app are stand-ins (public/app/ui/sample-tag.ts).
   Run: node --test public/app/ui/sample-tag.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConnector } from "../../../server/connectors/registry.ts";
import { tagWords } from "./sample-tag.ts";

const S = { sample: true };

test("a fresh install says the data is invented, nothing is sent and the AI answers are examples", () => {
  assert.deepEqual(tagWords({ crm: S, "people-search": S, messaging: S, "ai-steps": S, email: {} }), {
    head: "Sample data",
    text: "Clients, needs and people are invented, no message is sent and AI answers are examples."
  });
});

test("only the parts that are stand-ins are named", () => {
  assert.equal(tagWords({ crm: {}, "people-search": S })?.text, "People found by a search are invented.");
  assert.equal(
    tagWords({ crm: S, "people-search": {}, messaging: S })?.text,
    "Clients and needs are invented and no message is sent."
  );
  assert.deepEqual(tagWords({ crm: {}, messaging: S }), { head: "Test setup", text: "No message is sent." });
});

test("an installation that works on its own data has no tag, though the services nobody chose are still the sample ones", () => {
  const none = { name: "sample", state: "none" };
  assert.equal(tagWords({ crm: none, "people-search": none, messaging: none, "ai-steps": none }), null);
});

test("no line when nothing is a stand-in, or when the server did not say", () => {
  assert.equal(tagWords({ crm: {}, "people-search": {}, messaging: {}, "ai-steps": {} }), null);
  assert.equal(tagWords(undefined), null);
});

const DECLARED: Array<[string, string, boolean]> = [
  ["crm", "sample", true],
  ["people-search", "sample", true],
  ["messaging", "dry-run", true],
  ["ai-steps", "canned", true],
  ["people-search", "pdl", false],
  ["ai-steps", "direct", false]
];
test("the stand-in connectors say so, a real one does not", async () => {
  for (const [kind, name, want] of DECLARED)
    assert.equal((await loadConnector(kind, name)).connector.sample === true, want, `${kind}/${name}`);
});
