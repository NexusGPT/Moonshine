// Logic probes of the contract invariants. Run: node --test src/contracts/probes/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as C from "../index.mjs";
import { stepTables, recordCheck } from "./_records.mjs";

const root = new URL("../../../", import.meta.url); // the repository: this file is src/contracts/probes/
const json = (/** @type {string} */ p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const T = "2026-12-03T08:00:00Z";
const entry = {
  id: "pe1",
  personId: "p1",
  needId: "n1",
  memberId: "b1",
  stage: "Sourced",
  stageDates: { Sourced: T },
  interviewAt: null,
  notes: null,
  sample: true
};
const dec = { id: "d1", needId: "n1", personId: "p1", memberId: "b1", at: T, sample: true };
const msg = { id: "m1", connectionId: "c1", threadId: "t1", text: "Hello", at: T, sample: true };

test("INV-1 a pipeline stage is one of seven names", () => {
  assert.equal(C.STAGES.length, 7);
  assert.ok(C.pipelineEntrySchema.safeParse(entry).success);
  assert.equal(C.pipelineEntrySchema.safeParse({ ...entry, stage: "Hired" }).success, false);
  assert.equal(C.pipelineEntrySchema.safeParse({ ...entry, stage: "sourced" }).success, false, "no case folding");
  assert.equal(
    C.pipelineEntrySchema.safeParse({ ...entry, stageDates: { Hired: T } }).success,
    false,
    "stage dates keyed by stage"
  );
  assert.equal(C.parseActionInput("move-pipeline-entry", { entryId: "pe1", stage: "Hired" }).success, false);
});

test("INV-2 a Skip carries a reason", () => {
  assert.ok(C.decisionSchema.safeParse({ ...dec, kind: "keep", reason: null }).success);
  assert.ok(C.decisionSchema.safeParse({ ...dec, kind: "skip", reason: "No Dutch" }).success);
  for (const reason of [null, "", "   ", undefined]) {
    assert.equal(
      C.decisionSchema.safeParse({ ...dec, kind: "skip", reason }).success,
      false,
      `record skip reason ${JSON.stringify(reason)}`
    );
    assert.equal(
      C.parseActionInput("save-decision", { needId: "n1", personId: "p1", kind: "skip", reason }).success,
      false,
      `action skip reason ${JSON.stringify(reason)}`
    );
  }
});

test("INV-3 a send carries the confirm of a person and a mode", () => {
  const ok = { draftIds: ["d1"], confirm: { confirmed: true, by: "b1", at: T }, sendMode: "dry run" };
  assert.ok(C.parseActionInput("send-message", ok).success);
  assert.equal(C.parseActionInput("send-message", { ...ok, confirm: undefined }).success, false);
  assert.equal(
    C.parseActionInput("send-message", { ...ok, confirm: { ...ok.confirm, confirmed: false } }).success,
    false
  );
  assert.equal(C.parseActionInput("send-message", { ...ok, confirm: { ...ok.confirm, by: "" } }).success, false);
  assert.equal(C.parseActionInput("send-message", { ...ok, sendMode: undefined }).success, false);
  assert.equal(C.parseActionInput("send-message", { ...ok, sendMode: "dry-run" }).success, false);
});

test("INV-4 a screen change carries the value before and after", () => {
  const sc = {
    id: "s1",
    screen: "people",
    what: "sort",
    before: null,
    after: { by: "score" },
    undone: false,
    kept: false,
    askedBy: "b1",
    conversationId: null,
    at: T,
    sample: true
  };
  assert.ok(C.screenChangeSchema.safeParse(sc).success, "null is a value");
  const { before, ...noBefore } = sc;
  void before;
  const { after, ...noAfter } = sc;
  void after;
  assert.equal(C.screenChangeSchema.safeParse(noBefore).success, false);
  assert.equal(C.screenChangeSchema.safeParse(noAfter).success, false);
  assert.equal(C.changeSchema.safeParse({ record: "need", id: "n1", field: "status", after: "won" }).success, false);
});

test('INV-5 a dry-run message has send mode "dry run" and no Unipile id', () => {
  assert.ok(
    C.messageSchema.safeParse({ ...msg, direction: "out", sendMode: "dry run", providerMessageId: null }).success
  );
  assert.equal(
    C.messageSchema.safeParse({ ...msg, direction: "out", sendMode: "dry run", providerMessageId: "u-1" }).success,
    false
  );
  assert.equal(
    C.messageSchema.safeParse({ ...msg, direction: "out", sendMode: "live", providerMessageId: null }).success,
    false
  );
  assert.equal(
    C.messageSchema.safeParse({ ...msg, direction: "out", sendMode: null, providerMessageId: null }).success,
    false
  );
  assert.ok(C.messageSchema.safeParse({ ...msg, direction: "in", sendMode: null, providerMessageId: "u-2" }).success);
  assert.equal(C.conversationMessageSchema, C.messageSchema, "INV-7 conversation-message is message");
});

test("INV-6 a test event carries its detail; other kinds carry none", () => {
  const ev = { id: "e1", connectionId: "c1", reason: null, at: T, sample: true };
  const detail = { reads: [{ what: "own profile", ok: true, note: null }] };
  assert.ok(C.connectionEventSchema.safeParse({ ...ev, kind: "test passed", detail }).success);
  assert.equal(C.connectionEventSchema.safeParse({ ...ev, kind: "test failed", detail: null }).success, false);
  assert.equal(C.connectionEventSchema.safeParse({ ...ev, kind: "connected", detail }).success, false);
  assert.equal(C.connectionTestSchema.safeParse({ ...ev, kind: "connected", detail }).success, false);
});

test("INV-8 no secret on a connection; INV-2b last contact never stored on person", () => {
  const conn = {
    id: "c1",
    memberId: "b1",
    provider: "linkedin",
    product: "LinkedIn",
    messagingAccountId: "acc",
    state: "connected",
    lastSyncAt: T,
    lastTestAt: null,
    recruiterContract: null,
    inmailCreditsLeft: null,
    sample: true
  };
  assert.ok(C.connectionSchema.safeParse(conn).success);
  assert.equal(C.connectionSchema.safeParse({ ...conn, password: "x" }).success, false);
  assert.equal(C.connectionSchema.safeParse({ ...conn, cookie: "x" }).success, false);
  for (const s of Object.values(C.RECORD_SCHEMAS)) {
    const seen = new WeakSet();
    const keys = JSON.stringify(s._def, (k, v) =>
      typeof v === "function" || (v && typeof v === "object" && (seen.has(v) || !seen.add(v))) ? undefined : v
    );
    assert.doesNotMatch(keys, /"(password|cookie|secret|token)"/i);
  }
  const p = C.personSchema.shape;
  assert.equal("lastContactAt" in p || "lastContact" in p, false);
  assert.equal("score" in C.evaluationSchema.shape, false, "INV-3 the score is not in evaluation");
});

test("INV-9 CRM and application rows are sample; every record carries the sample flag", () => {
  const br = {
    id: "b",
    kind: "consultant",
    name: "X",
    unit: null,
    benchEnd: null,
    lastInterview: null,
    interviewNotes: null,
    recordedAt: null
  };
  assert.ok(C.crmRecordSchema.safeParse({ ...br, sample: true }).success);
  assert.equal(C.crmRecordSchema.safeParse({ ...br, sample: false }).success, false);
  for (const [name, s] of Object.entries(C.RECORD_SCHEMAS)) {
    const shapes =
      "options" in s._def
        ? s._def.options.map(x => ("shape" in x ? x.shape : undefined))
        : ["shape" in s ? s.shape : undefined];
    for (const sh of shapes) assert.ok(sh && "sample" in sh, `${name} carries sample`);
  }
});

// The records: the tables the database steps create, each with one schema, each schema with its table (the rule and
// the named exceptions: ./_records.mjs). The open gaps are on the named list, so they stay visible and counted.
test("every table the database steps create has one schema, and every schema its table", () => {
  const tables = stepTables(fileURLToPath(new URL("server/app/migrations/", root)));
  const r = recordCheck({
    tables,
    schemaKeys: [...Object.keys(C.RECORD_SCHEMAS), ...Object.keys(C.TECHNICAL_SCHEMAS)]
  });
  console.log(`records: tables ${r.tables}, schemas ${r.schemas}, exceptions ${r.exceptions}, open gaps ${r.open}`);
  assert.deepEqual(r.problems, []);
});

test("grammars: route, API, test id, check id, journey id", () => {
  // 59: the 70 screens of the cut less the 11 screens of the chat assistant, which left (commit ddb6a4c): chat, chat-doc,
  // chat-result, chat-send, chat-shared, chats, chats-cards, chat-manage, copilot, copilot-activity, copilot-pipeline.
  assert.equal(C.SCREEN_IDS.length, 59);
  for (const gone of ["chat", "chats", "copilot"])
    assert.equal(
      C.SCREEN_IDS.some(id => id === gone),
      false,
      `${gone}: the chat assistant left`
    );
  assert.equal(C.routeFor("people"), "#/a/people");
  assert.equal(C.screenApiFor("people"), "/api/screens/people");
  assert.equal(C.actionApiFor("save-decision"), "/api/actions/save-decision");
  assert.ok(C.TEST_ID_RE.test(C.testIdFor("people", "row")));
  assert.throws(() => C.testIdFor("people", "Row 1"));
  assert.ok(C.CHECK_ID_RE.test("C-people-3") && !C.CHECK_ID_RE.test("C-people-0"));
  assert.ok(C.JOURNEY_ID_RE.test("J1#5") && !C.JOURNEY_ID_RE.test("J1.5"));
  const recordNames = [...Object.keys(C.RECORD_SCHEMAS), ...Object.keys(C.TECHNICAL_SCHEMAS)];
  for (const [name, a] of Object.entries(C.ACTIONS)) {
    assert.ok(recordNames.includes(a.record), `${name}: record ${a.record} is a data-map record`);
    const named = name === "merge-person" ? "person-merge" : name; // merge-person writes person-merge
    assert.ok(named.endsWith(`-${a.record}`) || named === a.record, `${name} ends with its record ${a.record}`);
    for (const s of a.screens)
      assert.ok(
        C.SCREEN_IDS.some(id => id === s),
        `${name}: screen ${s}`
      );
  }
});

test("one error shape; events are a closed list", () => {
  assert.ok(
    C.errorBodySchema.safeParse({ error: { code: "invalid", message: "Not saved. Try again.", field: "reason" } })
      .success
  );
  assert.equal(C.apiErrorSchema.safeParse({ code: "oops", message: "x", field: null }).success, false);
  assert.equal(
    C.apiErrorSchema.safeParse({ code: "invalid", message: "x" }).success,
    false,
    "field is required (null when none)"
  );
  assert.deepEqual(
    C.streamEventSchema.options.map(o => o.shape.event.value),
    [...C.STREAM_EVENT_NAMES]
  );
  assert.equal(
    C.streamEventSchema.safeParse({ seq: 1, event: "person.exploded", at: T, to: null, payload: {} }).success,
    false
  );
  assert.ok(
    C.streamEventSchema.safeParse({
      seq: 2,
      event: "pipeline-entry.moved",
      at: T,
      to: "b1",
      payload: { entryId: "pe1", needId: "n1", personId: "p1", from: "Sourced", to: "Interview" }
    }).success
  );
});

test("parse, never coerce: wrong types are refused before use", () => {
  assert.equal(
    C.parseActionInput("save-pair-answer", { needId: "n1", personAId: "a", personBId: "b", pick: "A" }).success,
    false
  );
  assert.equal(C.parseActionInput("set-onboarding-step", { step: "2", status: "done" }).success, false);
  assert.equal(
    C.parseActionInput("add-criterion", { needId: "n1", text: "x", priority: "must-have", extra: 1 }).success,
    false,
    "unknown keys refused"
  );
  assert.equal(
    C.pairAnswerSchema.safeParse({
      id: "q",
      needId: "n",
      personAId: "a",
      personBId: "a",
      pick: "a",
      memberId: "b",
      at: T,
      sample: true
    }).success,
    false
  );
  assert.equal(C.isoTimeSchema.safeParse("2026-12-03T09:00:00+01:00").success, false, "UTC only");
});

test("real data: the fixture files parse against the contract", () => {
  assert.ok(C.twinIdentitiesResponseSchema.safeParse(json("journeys/fixtures/app/identities.json")).success);
  const crm = json("journeys/fixtures/app/crm-sample.json");
  for (const k of Object.keys(crm).filter(k => Array.isArray(crm[k]))) {
    for (const row of crm[k]) assert.ok(C.crmPersonSchema.safeParse(row).success, `crm ${row.id}`);
  }
  for (const c of json("journeys/fixtures/app/clients.json").clients) {
    const { note, ...row } = c;
    void note;
    assert.ok(C.clientSchema.safeParse(row).success, `client ${c.id}`);
  }
  for (const p of json("journeys/fixtures/app/people-search-contract-manager.json").people) {
    const row = {
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      headline: p.headline ?? null,
      location: p.location ?? null,
      profileUrl: p.profileUrl ?? null,
      languages: p.languages ?? [],
      experiences: (p.experiences ?? []).map(e => ({
        title: e.title,
        company: e.company,
        location: e.location ?? null,
        startDate: e.startDate ?? null,
        endDate: e.endDate ?? null,
        description: e.description ?? null
      })),
      education: (p.education ?? []).map(e =>
        typeof e === "string" ? e : [e.school, e.degree].filter(Boolean).join(", ")
      ),
      notice: null,
      fetchedAt: T,
      sample: true
    };
    const r = C.personSchema.safeParse(row);
    assert.ok(r.success, `person ${p.id}: ${r.success ? "" : r.error.message}`);
  }
});

test("the twin routes and the CRM undo window", () => {
  assert.ok(C.twinResetRequestSchema.safeParse({ state: "J27" }).success);
  assert.equal(C.twinResetRequestSchema.safeParse({ state: "J28" }).success, false);
  assert.equal(
    C.twinSignInResponseSchema.safeParse({ identity: "outsider-kasper", access: "no access", memberId: "b1" }).success,
    false
  );
  assert.ok(C.crmUndoAllowed("2026-12-03T08:00:00Z", "2026-12-03T08:05:00Z"));
  assert.equal(C.crmUndoAllowed("2026-12-03T08:00:00Z", "2026-12-03T08:05:01Z"), false);
});

test("escaping: record text never becomes markup", () => {
  assert.equal(C.escapeHtml(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
});

test("generated declarations and types.ts are fresh", () => {
  const r = execFileSync(process.execPath, [new URL("../scripts/gen.mjs", import.meta.url).pathname, "--check"], {
    encoding: "utf8"
  });
  assert.match(r, /check: 0 stale/);
});

// ---- Delta 1: marks, factors, AI task shapes (docs/ai-tasks/task-shapes.md) ----

const fm = (/** @type {Record<string, number | null>} */ marks = {}) =>
  C.FACTORS.map(f =>
    (marks[f] ?? null) === null
      ? { factor: f, mark: null, basisLine: null }
      : { factor: f, mark: marks[f], basisLine: `experience: ${f}` }
  );

test('D1-1 marks: "partly" refused, "likely" accepted; a line for met, likely, not met; none for not stated', () => {
  assert.deepEqual([...C.MARKS], ["met", "likely", "not met", "not stated"]);
  assert.equal(C.markSchema.safeParse({ criterionId: "c1", status: "partly", profileLine: "x" }).success, false);
  assert.ok(
    C.markSchema.safeParse({ criterionId: "c1", status: "likely", profileLine: "experience: Contract Manager" }).success
  );
  assert.equal(C.markSchema.safeParse({ criterionId: "c1", status: "likely", profileLine: null }).success, false);
  assert.equal(C.markSchema.safeParse({ criterionId: "c1", status: "not stated", profileLine: "x" }).success, false);
});

test("D1-2 factors: exactly the 8; a factor outside them is refused", () => {
  assert.deepEqual(
    [...C.FACTORS],
    ["experience", "studies", "languages", "location", "certifications", "sector", "seniority", "availability"]
  );
  const crit = {
    id: "c1",
    needId: "n1",
    text: "Dutch fluent",
    priority: "must-have",
    factor: "languages",
    origin: "stated",
    quote: "Dutch",
    confirmedByClient: false,
    sample: true
  };
  assert.ok(C.criterionSchema.safeParse(crit).success);
  assert.ok(C.criterionSchema.safeParse({ ...crit, factor: null, origin: "added", quote: null }).success);
  assert.equal(C.criterionSchema.safeParse({ ...crit, factor: "charisma" }).success, false);
  assert.equal(C.criterionSchema.safeParse({ ...crit, origin: "guessed" }).success, false);
  assert.equal(
    C.factorLevelSchema.safeParse({
      id: "f",
      needId: "n",
      factor: "charisma",
      importance: "Critical",
      weight: 1,
      setBy: "model",
      sample: true
    }).success,
    false
  );
  assert.equal(
    C.scoreSchema.safeParse({
      id: "s",
      needId: "n",
      personId: "p",
      value: 50,
      factors: [{ factor: "charisma", weight: 1 }],
      calibratedAt: null,
      computedAt: T,
      sample: true
    }).success,
    false
  );
  assert.equal(
    C.parseActionInput("set-factor-level", { needId: "n", factor: "charisma", importance: "Minor" }).success,
    false
  );
});

test("D1-3 factorMarks: exactly 8 in FACTORS order; a number mark needs a basisLine", () => {
  assert.ok(C.factorMarksSchema.safeParse(fm({ experience: 4 })).success);
  assert.equal(C.factorMarksSchema.safeParse(fm().slice(0, 7)).success, false, "7 entries");
  assert.equal(
    C.factorMarksSchema.safeParse([...fm(), { factor: "experience", mark: null, basisLine: null }]).success,
    false,
    "9 entries"
  );
  assert.equal(C.factorMarksSchema.safeParse([...fm()].reverse()).success, false, "order");
  /** @type {{ factor: string, mark: number | null, basisLine: string | null }[]} */
  const noBasis = fm();
  noBasis[0] = { factor: "experience", mark: 3, basisLine: null };
  assert.equal(C.factorMarksSchema.safeParse(noBasis).success, false, "number mark with no basisLine");
  const five = fm();
  five[0] = { factor: "experience", mark: 5, basisLine: "x" };
  assert.equal(C.factorMarksSchema.safeParse(five).success, false, "mark 0 to 4");
  const ev = {
    id: "e",
    needId: "n",
    personId: "p",
    marks: [],
    traits: [{ trait: "claims expert", basisLine: "headline: x" }],
    factorMarks: fm(),
    reasonLine: "x",
    computedAt: T,
    sample: true
  };
  assert.ok(C.evaluationSchema.safeParse(ev).success);
  assert.equal(C.evaluationSchema.safeParse({ ...ev, traits: ["claims expert"] }).success, false, "traits are objects");
});

test("D1-4 AI task shapes: read-need and judge-profile", () => {
  assert.ok(C.readNeedInputSchema.safeParse({ needText: "x", today: "2026-12-03" }).success);
  const out = {
    noNeed: false,
    title: "Contract Manager",
    questions: [],
    criteria: [
      {
        text: "5 years in contract management",
        priority: "must-have",
        factor: "experience",
        origin: "stated",
        quote: "5 years"
      },
      { text: "Dutch", priority: "nice-to-have", factor: "languages", origin: "assumed", quote: null }
    ],
    conditions: [{ text: "Submit by 11 December", kind: "deadline", date: "2026-12-11", quote: "11 December" }]
  };
  assert.ok(C.readNeedOutputSchema.safeParse(out).success);
  assert.equal(
    C.readNeedOutputSchema.safeParse({ ...out, criteria: [{ ...out.criteria[1], priority: "must-have" }] }).success,
    false,
    "assumed is nice-to-have"
  );
  assert.equal(
    C.readNeedOutputSchema.safeParse({ ...out, criteria: [{ ...out.criteria[0], origin: "added" }] }).success,
    false,
    "a task never adds"
  );
  assert.equal(
    C.readNeedOutputSchema.safeParse({ ...out, criteria: Array(4).fill(out.criteria[1]) }).success,
    false,
    "at most 3 assumed"
  );
  assert.equal(C.readNeedOutputSchema.safeParse({ ...out, noNeed: true }).success, false, "no need: empty");
  assert.ok(
    C.readNeedOutputSchema.safeParse({ noNeed: true, title: null, criteria: [], conditions: [], questions: [] }).success
  );
  const jin = {
    asOf: "2026-12-03",
    needTitle: "Contract Manager",
    criteria: [{ id: "c1", text: "Dutch", priority: "must-have", factor: "languages" }],
    profileLines: ["language: Dutch (professional)"]
  };
  assert.ok(C.judgeProfileInputSchema.safeParse(jin).success);
  const jout = {
    marks: [{ criterionId: "c1", status: "met", profileLine: "language: Dutch (professional)" }],
    traits: [],
    factorMarks: fm({ languages: 3 }),
    reasonLine: "Professional Dutch."
  };
  assert.ok(C.judgeProfileOutputSchema.safeParse(jout).success);
  assert.ok(C.marksCoverCriteria(jin, jout));
  assert.equal(C.marksCoverCriteria(jin, { marks: [] }), false);
  // Length limits: the run-time refusal sits at twice the prompt's target (AI_TEXT_LIMITS), so a correct answer a few words long is kept.
  assert.equal(
    C.judgeProfileOutputSchema.safeParse({ ...jout, reasonLine: Array(24).fill("w").join(" ") }).success,
    true,
    "a reason line of 24 words (measured on the live task) is kept"
  );
  assert.equal(
    C.judgeProfileOutputSchema.safeParse({ ...jout, reasonLine: Array(41).fill("w").join(" ") }).success,
    false,
    "reason line at most 40 words"
  );
  assert.equal(
    C.judgeProfileOutputSchema.safeParse({
      ...jout,
      traits: [{ trait: "Manages construction contracts and claims", basisLine: "b" }]
    }).success,
    true,
    "a trait of 5 words (measured) is kept"
  );
  assert.equal(
    C.judgeProfileOutputSchema.safeParse({ ...jout, traits: [{ trait: Array(9).fill("w").join(" "), basisLine: "b" }] })
      .success,
    false,
    "a trait at most 8 words"
  );
  const longLabel = n => ({ ...out, criteria: [{ ...out.criteria[0], text: Array(n).fill("w").join(" ") }] });
  assert.equal(
    C.readNeedOutputSchema.safeParse(longLabel(11)).success,
    true,
    "a criterion label of 11 words (measured on the live task) is kept"
  );
  assert.equal(C.readNeedOutputSchema.safeParse(longLabel(19)).success, false, "a criterion label at most 18 words");
  assert.equal(
    C.judgeProfileOutputSchema.safeParse({ ...jout, traits: Array(6).fill({ trait: "a", basisLine: "b" }) }).success,
    false,
    "at most 5 traits"
  );
});
