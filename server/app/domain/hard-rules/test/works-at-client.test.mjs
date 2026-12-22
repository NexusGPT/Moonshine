// Done-when 1: a person employed at a client is ruled out with the rule's reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setAside } from "../set-aside.mjs";
import { worksAtClient } from "../works-at-client.mjs";
import { foldCompanyName } from "../company-name.mjs";
import { fixturePeople, fixtureClients } from "./fixtures.mjs";

/** @param {{ id: string, experiences: import("../works-at-client.mjs").Experience[] }} person @param {string[]} [broughtBack] */
const run = (person, broughtBack = []) =>
  setAside({ person: { ...person, marks: [] }, criteria: [], clients: fixtureClients(), broughtBack });

test("T1 a person employed at a client is ruled out with the rule's reason; the 11 others are not", () => {
  const people = fixturePeople();
  assert.equal(people.length, 12);
  const out = people.filter(p => run(p).setAside);
  assert.deepEqual(
    out.map(p => p.id),
    ["test-person-02"]
  );
  const v = run(people.find(p => p.id === "test-person-02"));
  assert.equal(v.rule, "works-at-client");
  assert.match(v.reason, /^Works at a client of the agency$/);
  const [hit] = v.hits;
  assert.ok(hit && "clientId" in hit);
  assert.equal(hit.clientId, "client-02");
  assert.equal(hit.job.company, "L'Atelier Ferroviaire");
});

test("T1b names fold apostrophes, accents and the legal form at the end only", () => {
  assert.equal(foldCompanyName("L’Atelier Ferroviaire SA"), foldCompanyName("L'Atelier Ferroviaire"));
  assert.equal(foldCompanyName("Brabo Dornavel BV"), "brabo dornavel");
  assert.equal(foldCompanyName("Meuse Énergie Projets"), "meuse energie projets");
  assert.equal(foldCompanyName("SA Holding"), "sa holding");
});

test("T1c a client in a PAST job does not set the person aside", () => {
  const person = {
    id: "p-past",
    experiences: [
      { title: "Contract Manager", company: "Invented Fennimoor BV", endDate: null },
      { title: "Buyer", company: "Brabo Infra", endDate: "2020-01" }
    ]
  };
  assert.equal(worksAtClient({ experiences: person.experiences, clients: fixtureClients() }), null);
  assert.equal(run(person).setAside, false);
});

test("T1d a company that is not a client of the firm does not count", () => {
  const clients = [{ id: "c-x", name: "Invented Works", ownClient: false }];
  const experiences = [{ title: "Contract Manager", company: "Invented Fennimoor BV", endDate: null }];
  assert.equal(worksAtClient({ experiences, clients }), null);
});

test("T1e a person brought back stays in the main list on the next search", () => {
  const zoe = fixturePeople().find(p => p.id === "test-person-02");
  const v = run(zoe, ["test-person-02"]);
  assert.equal(v.setAside, false);
  assert.equal(v.broughtBack, true);
  assert.equal(v.hits[0].rule, "works-at-client");
});
