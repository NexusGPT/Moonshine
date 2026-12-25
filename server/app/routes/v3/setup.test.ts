/* What Home is told is set up (setup.ts): the steps, the parts skipped, the services and the copy, from the cards, the documents
   and the skips. No database. Invented data only.
   Run: node --test server/app/routes/v3/setup.test.ts */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { CopyState } from "../../../../src/contracts/setup.ts";
import { installed, type Loaded, loadConnector } from "../../../connectors/registry.ts";
import { loadSettings, ROOT } from "../../../settings/load.ts";
import { logosOf, memberSetup, PARTS, setupOf, stepDone } from "./setup.ts";

test("a step is done with a real service that is connected", () => {
  assert.equal(stepDone({}, { state: "connected" }), true);
  assert.equal(stepDone({ sample: true }, { state: "connected" }), false);
  assert.equal(stepDone({}, { state: "failed" }), false);
  assert.equal(stepDone({}, undefined), false);
});

const LOGO = { box: "0 0 24 24", line: "M0 0h24" };
const NO_LOGOS = { crm: [], "people-search": [], messaging: [], "ai-steps": [] };
type Given = Parameters<typeof setupOf>[0];
/** An installation with nothing connected, and what a test changes of it. */
const answer = ({ cards = [], ...given }: Partial<Given> = {}) =>
  setupOf({
    connectors: {
      crm: { connector: {} },
      "people-search": { connector: {} },
      messaging: { connector: {} },
      "ai-steps": { connector: {} }
    },
    cards: PARTS.map(kind => cards.find(c => c.kind === kind) ?? { kind, state: "waits for its key" }),
    docs: {},
    skipped: [],
    copy: null,
    logos: NO_LOGOS,
    ...given
  });
const CRM = { kind: "crm", state: "connected", account: "Invented Agency", testAccount: true, logo: LOGO };
const stands = (state: CopyState["state"]): CopyState => ({ state, people: 12, at: null });
const copy = (state: CopyState["state"], onceWhole = state === "whole") => ({ now: stands(state), onceWhole });

test("nothing connected: five steps not done, in the order of the page, and nothing skipped or copied", () => {
  const a = answer();
  assert.deepEqual(Object.entries(a.steps), [
    ["crm", false],
    ["search", false],
    ["messaging", false],
    ["ai", false],
    ["need", false]
  ]);
  assert.deepEqual([a.admin, a.skipped, a.copy, a.sample], [true, [], null, false]);
  assert.deepEqual(a.parts.crm, {
    state: "waits for its key",
    account: null,
    testAccount: false,
    logo: null,
    logos: []
  });
});

test("a CRM that is connected and still copied: the step waits, the account shows", () => {
  const a = answer({ cards: [CRM], copy: copy("copying"), logos: { ...NO_LOGOS, crm: [LOGO] } });
  assert.equal(a.steps.crm, false);
  assert.deepEqual(a.copy, stands("copying"));
  assert.deepEqual(a.parts.crm, {
    state: "connected",
    account: "Invented Agency",
    testAccount: true,
    logo: LOGO,
    logos: [LOGO]
  });
});

test("the CRM step is done once a copy was whole; a later one that did less shows, and takes nothing back", () => {
  for (const state of ["none", "copying", "partial", "stopped", "refused", "whole"] as const)
    assert.equal(answer({ cards: [CRM], copy: copy(state) }).steps.crm, state === "whole", state);
  for (const state of ["copying", "partial", "stopped", "refused"] as const) {
    const a = answer({ cards: [CRM], copy: copy(state, true) });
    assert.deepEqual([a.steps.crm, a.copy], [true, stands(state)]);
  }
  assert.equal(answer({ copy: copy("whole") }).steps.crm, false, "a CRM that is not connected now");
});

test("a key that passed a test since the copy was refused works: the copy only stopped", () => {
  const at = "2026-03-02T09:00:00.000Z";
  const now = (testedAt: string | null | undefined, state: CopyState["state"] = "refused") =>
    answer({
      cards: [{ ...CRM, testedAt }],
      copy: { now: { state, people: 12, at }, onceWhole: false }
    }).copy;
  assert.deepEqual(now("2026-03-02T09:05:00.000Z"), { state: "stopped", people: 12, at });
  for (const before of ["2026-03-02T08:55:00.000Z", at, null, undefined])
    assert.equal(now(before)?.state, "refused", String(before));
  assert.equal(now("2026-03-02T09:05:00.000Z", "partial")?.state, "partial", "a test says nothing about the pages");
});

test("a member is told how the copy stands, who it kept included, and nothing else", () => {
  const at = "2026-03-02T09:00:00.000Z",
    held: CopyState = { state: "whole", people: 3, at, hold: { people: 245, clients: 0 } };
  assert.deepEqual(memberSetup({ cards: [CRM], copy: { now: held } }), { admin: false, copy: held });
  assert.deepEqual(memberSetup({ cards: [], copy: null }), { admin: false, copy: null });
  const refused: CopyState = { state: "refused", people: 3, at };
  const tested = { ...CRM, testedAt: "2026-03-02T09:05:00.000Z" };
  assert.equal(memberSetup({ cards: [tested], copy: { now: refused } }).copy?.state, "stopped");
});

test("AI is one step: the service picked is connected", () => {
  assert.equal(answer({ cards: [{ kind: "ai-steps", state: "connected" }] }).steps.ai, true);
});

test("a part skipped counts as skipped until it is connected, with nothing to undo", () => {
  assert.deepEqual(answer({ skipped: ["crm", "ai-steps"] }).skipped, ["crm", "ai-steps"]);
  const a = answer({ skipped: ["crm", "ai-steps"], cards: [CRM], copy: copy("copying") });
  assert.deepEqual(a.skipped, ["ai-steps"], "connected counts, though the copy is not done");
});

test("the need of the sample is not a first need", () => {
  const sample = { need: "Invented need", seed: "sample" };
  const a = answer({ docs: { "x.needs": [sample] } });
  assert.deepEqual([a.steps.need, a.sample], [false, true]);
  assert.equal(answer({ docs: { "x.needs": [sample, null, { need: "Own need" }] } }).steps.need, true);
});

test("the logos are those of the services to pick: no sample and no example", async () => {
  const logos = await logosOf(loadSettings());
  assert.deepEqual(Object.keys(logos), [...PARTS]);
  for (const kind of PARTS) {
    const all: Loaded[] = [];
    for (const name of readdirSync(path.join(ROOT, "connectors", kind)).filter(n => installed(kind, n)))
      all.push(await loadConnector(kind, name, { settings: loadSettings(), env: {} }));
    for (const { name, connector } of all) {
      const logo = "logo" in connector ? connector.logo : undefined;
      if (!logo) continue;
      const told = logos[kind].some(l => JSON.stringify(l) === JSON.stringify(logo));
      assert.equal(told, connector.sample !== true && connector.example !== true, `${kind}/${name}`);
    }
  }
  assert.ok(logos.crm.length > 0);
  assert.equal(await logosOf(loadSettings()), logos, "read once for the life of the process");
});
