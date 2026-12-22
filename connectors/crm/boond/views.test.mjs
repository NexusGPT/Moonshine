/* The saved views of the example CRM connector (lib/connector/views.mjs) on its hand-written recorded replies
   (lib/connector/recorded/, invented data), on a fixed day. No call leaves this machine: the recorded replies answer.
   Run: node --test connectors/crm/boond/views.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.mjs";
import contract from "../../../server/connectors/contracts/crm.mjs";
import { VIEWS as SAMPLE_VIEWS } from "../sample/views.mjs";

const F = contract.functions;
const TODAY = new Date("2026-12-10T12:00:00Z");
const connector = () => create({ env: {}, now: () => TODAY });

const namesOf = async (c, id) => {
  const page = await c.viewPeople({ id });
  assert.ok(F.viewPeople.output.safeParse(page).success, JSON.stringify(page));
  assert.equal(page.next, null);
  return page.items.map(p => p.name).sort();
};

test("views() answers the contract's shape, with the sample's ids and labels, in-need left out", async () => {
  const v = await connector().views();
  assert.ok(F.views.output.safeParse(v).success, JSON.stringify(v));
  assert.deepEqual(
    v.map(x => x.id),
    ["consultants", "bench", "free-60", "not-contacted"]
  );
  for (const x of v) {
    const sample = SAMPLE_VIEWS.find(s => s.id === x.id);
    assert.ok(sample);
    assert.equal(x.label, sample.label, x.id);
  }
});

test("consultants: every resource but the one who left", async () => {
  assert.deepEqual(await namesOf(connector(), "consultants"), [
    "Bram Tolvaneer",
    "Dariusz Feltrane",
    "Elric Mavendor",
    "Ines Vandaal",
    "Tobiah Quellmar"
  ]);
});

test("bench: state Bench, and a Mission whose free day is today or before", async () => {
  assert.deepEqual(await namesOf(connector(), "bench"), ["Bram Tolvaneer", "Tobiah Quellmar"]);
});

test("free-60: a Mission whose free day is after today and within 60 days; a later day or no day is left out", async () => {
  assert.deepEqual(await namesOf(connector(), "free-60"), ["Elric Mavendor"]);
  const later = create({ env: {}, now: () => new Date("2026-10-05T12:00:00Z") });
  assert.deepEqual(await namesOf(later, "free-60"), ["Bram Tolvaneer"]);
});

test("not-contacted: the candidates with no action in the last 90 days", async () => {
  assert.deepEqual(await namesOf(connector(), "not-contacted"), ["Saskia Ondervel"]);
  const later = create({ env: {}, now: () => new Date("2027-01-10T12:00:00Z") });
  assert.deepEqual(await namesOf(later, "not-contacted"), ["Neliah Brustor", "Saskia Ondervel"]);
});

test("viewPeople: an unknown view throws not-found, a bad cursor invalid, a page after the last is empty", async () => {
  const c = connector();
  await assert.rejects(c.viewPeople({ id: "no-such-view" }), { code: "not-found" });
  await assert.rejects(c.viewPeople({ id: "in-need" }), { code: "not-found" });
  await assert.rejects(c.viewPeople({ id: "bench", after: "x" }), { code: "invalid" });
  assert.deepEqual(await c.viewPeople({ id: "bench", after: "2" }), { items: [], next: null });
});

test("a view's line holds no e-mail and no history", async () => {
  const page = await connector().viewPeople({ id: "consultants" });
  assert.ok(page.items.every(p => p.email === null && p.history.length === 0));
});
