/* The AI's verdicts on a person (public/app/ui/verdicts.js). Invented data only. Run: node --test public/app/ui/verdicts.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mustRank, profileReader, signature, verdictOf, verdictsFrom } from "./verdicts.js";

const CRIT = [
  { id: "n1", name: "Fluent English", must: true },
  { id: "n2", name: "Pipelines", def: "Has built data pipelines" }
];
const NEED = { key: "Invented need|Invented client", title: "Invented need" };
const answer = (/** @type {string[]} */ ...status) => ({
  scores: status.map(s => ({ status: s, evidence: [`line ${s}`] }))
});
/** @returns {import("./verdicts.js").Person} */
const person = (id = "p1") => ({
  id,
  name: "Invented Person",
  email: "p@example.test",
  headline: "Planner",
  languages: [{ name: "French" }]
});

test("a person is read once, with no name or address sent, and the verdicts come back by criterion", async () => {
  /** @type {import("./verdicts.js").Ask[]} */
  const sent = [];
  let reads = 0;
  const read = profileReader({
    ask: async body => {
      sent.push(body);
      return answer("not met", "likely");
    },
    read: () => reads++
  });
  const p = person();
  assert.equal(verdictOf(p, NEED.key, CRIT, "n1"), null, "not read yet");
  await read([p], NEED, CRIT);
  await read([p], NEED, CRIT);
  assert.deepEqual(sent, [
    {
      person: { headline: "Planner", languages: [{ name: "French" }] },
      needTitle: "Invented need",
      criteria: [
        { name: "Fluent English", type: "hard" },
        { name: "Pipelines: Has built data pipelines", type: "soft" }
      ]
    }
  ]);
  assert.equal(reads, 1);
  assert.deepEqual(verdictOf(p, NEED.key, CRIT, "n1"), { status: "not_met", ev: "line not met" });
  assert.equal(verdictOf(p, NEED.key, CRIT, "n2")?.status, "probable");
});

test("a changed criterion or profile makes the reading old; a weight does not", () => {
  const p = person(),
    sig = signature(p, CRIT);
  assert.notEqual(signature(p, [{ ...CRIT[0], name: "Fluent Dutch" }, CRIT[1]]), sig);
  assert.notEqual(signature({ ...p, headline: "Data engineer" }, CRIT), sig);
  assert.equal(signature({ ...p, email: "other@example.test" }, CRIT), sig);
  assert.equal(
    signature(
      p,
      CRIT.map(c => ({ ...c, weight: 50 }))
    ),
    sig
  );
});

test("a sample answer, a missing verdict and an unknown word are no reading", () => {
  assert.equal(verdictsFrom({ ...answer("met", "met"), sample: true }, CRIT), null);
  assert.equal(verdictsFrom(answer("met"), CRIT), null);
  assert.equal(verdictsFrom(answer("met", "maybe"), CRIT), null);
  assert.equal(verdictsFrom(null, CRIT), null);
});

test("at most four people are read at once, and one failure leaves the others read", async () => {
  let now = 0,
    most = 0;
  const people = Array.from({ length: 10 }, (_, i) => person(`p${i}`));
  people[3].headline = "Unlucky";
  const read = profileReader({
    ask: async body => {
      most = Math.max(most, ++now);
      await new Promise(r => setTimeout(r, 2));
      now--;
      if (body.person.headline === "Unlucky") throw new Error("no answer");
      return answer("met", "met");
    },
    read: () => {}
  });
  await read(people, NEED, CRIT);
  assert.equal(most, 4);
  assert.deepEqual(
    people.filter(p => !verdictOf(p, NEED.key, CRIT, "n1")).map(p => p.id),
    ["p3"]
  );
});

test("a must-have the profile does not state comes after the met ones and before a failed one", () => {
  assert.equal(mustRank([]), 0);
  assert.equal(mustRank([undefined]), 0, "not read yet: nothing to say");
  assert.equal(mustRank(["met", "probable"]), 0);
  assert.equal(mustRank(["met", "not_stated"]), 1);
  assert.equal(mustRank(["not_stated", "not_met"]), 2);
});
