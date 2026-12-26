/* A broad role ("consultant") read from a sentence: on a people search that searches by the kind of employer the titles carry it, on
   any other the titles the AI added stay. Against the fake step runner of _ai-fake-runner.ts; every sentence is invented.
   Run: node --test server/app/routes/v3/ai-read-search-employer.test.ts */
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, call, envelope } from "./_ai-fake-runner.ts";
import { loadSettings } from "../../../settings/load.ts";
import { plantForTests } from "../../found/people-connector.ts";
import { routes } from "./ai-read-search.ts";

const NAME = "read-search";
const V = (value: string, words: string, origin = "said") => ({
  value,
  words,
  origin,
  sure: true,
  intended_field: null
});
const C = (field: string, include: object[]) => ({ field, include, exclude: [], range: null });
let fake: Awaited<ReturnType<typeof startFake>>;
const reply = (out: object) => {
  fake.reply = () => ({ status: 200, body: envelope(out) });
};
before(async () => {
  fake = await startFake();
});
after(async () => {
  plantForTests();
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  plantForTests(loadSettings().connectors["people-search"], "employerKinds", true);
});

/* The added titles that are not a form of the role go; a role outside the table is unchanged. */
const EMP = {
  concept: "consultant",
  industries: ["management consulting"],
  subroles: ["consulting", "business_analyst", "strategy", "advisor", "project_management"],
  label: "Any consulting job at a consulting firm",
  why: "consultant is a broad role: also searched through consulting firms, whatever the title"
};
test('R5 "worked as a consultant", past or current: the titles criterion carries the employer kind; Business Analyst is no longer added', async () => {
  const sentence =
    "Studied engineering and worked as a consultant in Belgium or France and has 1 to 5 years of experience";
  for (const when of ["any", "past", null]) {
    const tc = {
      field: "titles",
      ...(when ? { when } : {}),
      include: [
        V("Consultant", "consultant"),
        V("Conseiller", "consultant", "added"),
        V("Business Analyst", "consultant", "added"),
        V("Engagement Manager", "consultant", "added")
      ],
      exclude: [],
      range: null
    };
    reply({ criteria: [tc, C("loc", [V("Belgium", "Belgium")])], set_aside: [] });
    const r = await call(routes, NAME, { sentence });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.available, true, JSON.stringify(r.body));
    const t = r.body.criteria.find(c => c.field === "titles");
    assert.deepEqual(t.employer, EMP, `employer for when ${when}`);
    assert.equal(t.when, when || "current");
    assert.deepEqual(
      t.include.map(v => v.value),
      ["Consultant", "Conseiller"],
      `titles for when ${when}`
    );
    for (const v of ["Business Analyst", "Engagement Manager"])
      assert.ok(
        r.body.dropped.some(
          d => d.field === "titles" && d.value === v && d.why === "searched through the employer kind"
        ),
        `${v} named in dropped`
      );
    assert.equal(r.body.reasons[0].why, EMP.why);
    assert.equal(r.body.reasons[0].words, "consultant");
  }
});
test("R5 on a people search that cannot search by the kind of employer, the added titles stay and nothing says it was widened", async () => {
  plantForTests();
  const added = ["Conseiller", "Business Analyst", "Engagement Manager"];
  reply({
    criteria: [C("titles", [V("Consultant", "consultant"), ...added.map(t => V(t, "consultant", "added"))])],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence: "Worked as a consultant" });
  const t = r.body.criteria.find(c => c.field === "titles");
  assert.deepEqual(
    t.include.map(v => v.value),
    ["Consultant", ...added]
  );
  assert.equal(Object.hasOwn(t, "employer"), false);
  assert.deepEqual([r.body.reasons, r.body.dropped], [[], []]);
});
test("R5 a role outside the table is unchanged: no employer kind, its added titles stay", async () => {
  reply({
    criteria: [
      C("titles", [V("Contract manager", "Contract manager"), V("Contract Administrator", "Contract manager", "added")])
    ],
    set_aside: []
  });
  const r = await call(routes, NAME, { sentence: "Contract manager in Brussels" });
  const t = r.body.criteria.find(c => c.field === "titles");
  assert.equal(Object.hasOwn(t, "employer"), false, JSON.stringify(t));
  assert.deepEqual(
    t.include.map(v => v.value),
    ["Contract manager", "Contract Administrator"]
  );
  assert.equal(r.body.reasons.length, 0);
});
