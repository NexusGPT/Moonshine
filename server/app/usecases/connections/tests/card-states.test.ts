/* The state of the cards of a fresh install's connectors (issue 1.4): the e-mail and typing-suggestions "off" connectors
   say "switched off", never "connected", and offer nothing to test; the sample people search and the dry run say connected
   with the sample agency only, and noAccount (a person has no account of their own to connect). The real connectors, loaded as
   the server loads them; then invented ones, for a key that is not enough and a CRM nobody tested.
   Run: node --test server/app/usecases/connections/tests/card-states.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConnector } from "../../../../connectors/registry.ts";
import { type Connector, cardOf, type Doc, envName, readCards } from "../connector-keys.ts";
import { MARK } from "../../setup/start.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { fakeDb } = await import(pathToFileURL(path.join(here, "../../../adapters/providers/fixtures/fakes.ts")).href);
const card = async (kind: string, name: string, sampleChosen = true) =>
  cardOf(await loadConnector(kind, name), {}, { env: {}, sampleChosen });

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

test("a sample service is connected only on an installation that chose the sample agency", async () => {
  for (const [kind, name] of [
    ["crm", "sample"],
    ["people-search", "sample"],
    ["messaging", "dry-run"],
    ["ai-steps", "canned"]
  ]) {
    const chosen = await card(kind, name, true),
      not = await card(kind, name, false);
    assert.deepEqual([chosen.state, chosen.sample], ["connected", true], `${kind}/${name}`);
    assert.deepEqual([not.state, not.sample], ["not connected", false], `${kind}/${name}`);
  }
});

test("the list of cards asks once whether the sample agency was chosen", async () => {
  const connectors = {
    crm: await loadConnector("crm", "sample"),
    messaging: await loadConnector("messaging", "dry-run")
  };
  for (const marked of [false, true]) {
    const db = fakeDb(new Map(marked ? [[MARK, {}]] : []));
    const query = db.query;
    let asked = 0;
    db.query = async (sql, params) => {
      if (/to_regclass/.test(sql)) return { rows: [{ t: "app_state" }], rowCount: 1 };
      if (params?.[0] === MARK) asked++;
      return query(sql, params);
    };
    const cards = await readCards({ db, connectors, env: {} });
    assert.deepEqual(
      cards.map(c => c.state),
      marked ? ["connected", "connected"] : ["not connected", "not connected"]
    );
    assert.equal(asked, 1);
  }
});

/* ---- invented services: a key on the server, and what the service says of itself ---- */
const KEY = "invented-server-key-9035";
/** An invented service, and what its test was asked with. */
function service(kind: string, { waits = false }: { waits?: boolean } = {}) {
  const asked: object[] = [];
  const c: Connector = {
    kind,
    name: "invented",
    dir: "/no-such-folder",
    label: "Invented service",
    connector: {
      connect: {
        needsKey: async () => waits,
        test: async input => {
          asked.push(input);
          return { state: "connected" };
        }
      }
    }
  };
  const drawn = (env: { [name: string]: string } = { [envName(kind, "invented")]: KEY }, doc: Doc = {}) =>
    cardOf(c, doc, { env });
  return { drawn, asked };
}
const tested = (kind: string): Doc => ({
  [`${kind}/invented`]: { test: { state: "connected", at: "2026-12-24T09:00:00.000Z", account: "Invented agency" } }
});

test("a CRM with a key on the server that nobody tested is not connected; after a test that passed it is", async () => {
  const crm = service("crm");
  const never = await crm.drawn();
  assert.deepEqual([never.state, never.source], ["not connected", "environment"]);
  assert.equal((await crm.drawn(undefined, tested("crm"))).state, "connected");
  assert.equal((await service("people-search").drawn()).state, "connected", "the other kinds keep their rule");
});

test("a CRM with no key waits for it", async () => {
  assert.equal((await service("crm", { waits: true }).drawn({})).state, "waits for its key");
});

test("a key that is there and not enough is never connected: the card says what its test answered", async () => {
  const at = "2026-12-24T09:00:00.000Z";
  for (const says of [
    { code: "refused", reason: "This key is not complete.", mark: undefined },
    { code: "refused", reason: "The address of the service is missing.", mark: "address" }
  ] as const) {
    const { drawn, asked } = service("crm", { waits: true });
    const c = await drawn(undefined, { "crm/invented": { test: { state: "failed", at, ...says } } });
    assert.equal(c.state, "failed");
    assert.deepEqual(
      ["code" in c && c.code, "reason" in c && c.reason, "mark" in c ? c.mark : undefined],
      [says.code, says.reason, says.mark]
    );
    assert.deepEqual(asked, [], "drawing a card runs no test");
  }
});

test("a key that is there and not enough, with no failed test: the card does not blame the key, and runs no test to know", async () => {
  for (const kind of ["crm", "people-search"])
    for (const doc of [{}, tested(kind)]) {
      const { drawn, asked } = service(kind, { waits: true });
      const c = await drawn(undefined, doc);
      assert.deepEqual(
        [c.state, "code" in c && c.code, "reason" in c && c.reason],
        ["failed", "not-connected", "waits for its settings"]
      );
      assert.deepEqual(asked, []);
    }
});
