/* The AI's verdicts on a person (public/app/ui/verdicts.ts). Invented data only. Run: node --test public/app/ui/verdicts.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { noAi } from "./data.ts";
import { readAnew } from "./read-ahead.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { mustRank, noScore, profileReader, saidOf, signature, verdictOf, verdictsFrom } from "./verdicts.ts";

const CRIT = [
  { id: "n1", name: "Fluent English", must: true },
  { id: "n2", name: "Pipelines", def: "Has built data pipelines" }
];
const NEED = { key: "Invented need|Invented client", title: "Invented need" };
const answer = (...status: string[]) => ({
  scores: status.map(s => ({ status: s, evidence: [`line ${s}`] }))
});
const person = (id = "p1"): import("./verdicts.ts").Person => ({
  id,
  name: "Invented Person",
  email: "p@example.test",
  headline: "Planner",
  languages: [{ name: "French" }]
});

test("a person is read once, with no name or address sent, and the verdicts come back by criterion", async () => {
  const sent: import("./verdicts.ts").Ask[] = [];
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

/** The place of a score as a screen draws it. */
function placeOf(html: string) {
  const el = new JSDOM(`<!doctype html><body>${html}</body>`).window.document.querySelector("[data-noscore]");
  assert.ok(el);
  return el;
}

test("a score that nothing is coming for is an empty dashed ring, named once and with no reason of its own", () => {
  const ring = placeOf(noScore(30, ""));
  assert.equal(ring.textContent, "");
  assert.deepEqual([ring.getAttribute("role"), ring.getAttribute("aria-label")], ["img", "No score"]);
  assert.equal(ring.hasAttribute("data-tip"), false, "the line at the head of the list says why");
  assert.match(ring.getAttribute("style") ?? "", /width:30px;height:30px.*dashed/);
});

test("a score that is on its way, or that waits for the criteria, keeps its dash and its reason", () => {
  assert.equal(placeOf(noScore(30, "The AI is reading")).getAttribute("data-tip"), "The AI is reading");
  assert.equal(placeOf(noScore()).textContent, "–");
  assert.match(placeOf(noScore()).getAttribute("data-tip") ?? "", /when the assessment criteria .* are confirmed/);
});

test("under a criterion: nothing when nobody reads it, else what was read or that it is still to be read", () => {
  assert.equal(saidOf({ status: "not_stated", pending: true, ev: "" }), "");
  assert.equal(saidOf({ status: "not_stated", pending: true, ev: "Not read yet: the AI reads it." }), "Not read yet");
  assert.equal(saidOf({ status: "probable", ev: "" }), "Likely");
});

test("three people that nobody has read keep their order, and nobody is dropped", () => {
  const people = [person("p1"), person("p2"), person("p3")];
  const rank = (p: (typeof people)[number]) =>
    mustRank(CRIT.filter(c => c.must).map(c => verdictOf(p, NEED.key, CRIT, c.id)?.status));
  const order = () => [...people].sort((a, b) => rank(a) - rank(b)).map(p => p.id);
  assert.deepEqual(order(), ["p1", "p2", "p3"]);
  people[0].verdicts = {
    [NEED.key]: { sig: signature(people[0], CRIT), at: "2026-12-24T09:00:00.000Z", of: { n1: { status: "not_met" } } }
  };
  assert.deepEqual(order(), ["p2", "p3", "p1"], "a reading moves a person, and leaves them in the list");
});

test("whether an AI reads people is asked at each use: one connected over the screen counts at once", async () => {
  const says = (state: string, sample = false) => ({
    "ai-steps": { name: "invented", label: "Invented", state, sample }
  });
  const put = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const { window } = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" });
  for (const [name, value] of Object.entries({ window, document: window.document, location: { search: "" } }))
    put(name, value);
  const part = { status: 200, body: {} };
  const app = { connectors: says("none"), skipped: [], admin: true };
  put("fetch", async () => Response.json({ status: 200, docs: {}, at: {}, crm: part, signin: part, app }));
  const [START] = startAddresses();
  await readAnew(START);
  startStore();
  assert.equal(noAi(), true, "none is connected");
  assert.ok(APPBOOT?.app);
  const now = (connectors: object) => Object.assign(APPBOOT?.app ?? {}, { connectors });
  now(says("waiting"));
  assert.equal(noAi(), true, "it waits for its key");
  now(says("ready"));
  assert.equal(noAi(), false, "connected, with no reload");
  now(says("ready", true));
  assert.equal(noAi(), true, "a sample reads nobody");
  now({});
  assert.equal(noAi(), false, "not known: nothing is said of it");
});
