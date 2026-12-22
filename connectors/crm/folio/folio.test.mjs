/* Tests of the Folio CRM connector (connectors/crm/folio/) on its recorded invented replies: no address, no key,
   no network. Run: node --test connectors/crm/folio/folio.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { protectedPaths } from "../../../server/connectors/protected.mjs";
import { person } from "../../../server/connectors/contracts/crm.mjs";
import { createFolio } from "./index.mjs";

const noCall = () => {
  throw new Error("the connector called out");
};
const folio = () => createFolio({ fetch: noCall });

test("a person of a recorded reply comes back in the contract's shape", async () => {
  const p = await folio().getPerson({ id: "c-1001" });
  assert.equal(person.safeParse(p).success, true);
  assert.equal(p.name, "Maelis Drovanek");
  assert.deepEqual(p.positions[0], {
    title: "Freight planner",
    company: "Tindrabel Freight",
    from: "2021-03-01",
    to: null
  });
  assert.equal(p.history[0].kind, "call");
  assert.match(p.history[0].at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
});

test("an unknown id throws the typed not-found error", async () => {
  await assert.rejects(
    folio().getPerson({ id: "c-9999" }),
    e => e instanceof Error && "code" in e && e.name === "ConnectorError" && e.code === "not-found"
  );
});

test("no answer carries gender, birth date or age", async () => {
  const c = folio();
  const people = [...(await c.listPeople({})).items, ...(await c.listPeople({ after: "fc-Q2ln" })).items];
  assert.equal(people.length, 8);
  const answers = [
    people,
    ...(await Promise.all(people.map(p => c.getPerson({ id: p.id })))),
    await c.listNeeds({ state: "all" }),
    await c.listClients({})
  ];
  assert.deepEqual(
    answers.flatMap(a => protectedPaths(a)),
    []
  );
});
