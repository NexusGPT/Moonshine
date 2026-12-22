/* Contract tests of the People part, over real HTTP through the real router, on a scratch database
   loaded with seed state J16 (J1's state: Lena's Hollisant need, 12 judged people, Zoë ruled out at a client,
   Mathéo and Inès kept under Sourced, Lucien skipped). One scratch database per file, dropped at the end.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test on this file (the handoff gives the exact command). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, call } from "./_harness.mjs";
import {
  peopleReadSchema,
  peopleBoardReadSchema,
  peopleSplitReadSchema,
  peopleViewsReadSchema,
  peekReadSchema,
  candidateReadSchema,
  candidateExperienceReadSchema,
  candidateActivityReadSchema,
  candidateNotesReadSchema
} from "../../../../../src/contracts/screens/api-people.mjs";

const NOW = new Date("2026-12-03T10:00:00Z");
const P = {
  matheo: "test-person-01",
  zoe: "test-person-02",
  ines: "test-person-03",
  pieterJan: "test-person-04",
  casper: "test-person-06",
  tibo: "test-person-10",
  noor: "test-person-11",
  lucien: "test-person-12"
};
const NEED = "need-hollisant";
let s;

before(async () => {
  s = await scratch("J16", NOW);
  // A dry-run message to Inès and a reply: the latest is her last contact (shared number last-contact).
  await s.db.query(
    `insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample)
    select 'th-ines', c.id, $1, 'LinkedIn', null, 'member-lena', 'open', true from connection c where c.member_id = 'member-lena' order by c.id limit 1`,
    [P.ines]
  );
  await s.db.query(`insert into message (id, connection_id, thread_id, direction, text, at, send_mode, provider_message_id, sample)
    select 'msg-ines-1', t.connection_id, 'th-ines', 'out', 'Hello', '2026-12-01T09:00:00Z', 'dry run', null, true from thread t where t.id = 'th-ines'`);
  await s.db.query(`insert into message (id, connection_id, thread_id, direction, text, at, send_mode, provider_message_id, sample)
    select 'msg-ines-2', t.connection_id, 'th-ines', 'in', 'Yes', '2026-12-02T14:30:00Z', null, 'uni-1', true from thread t where t.id = 'th-ines'`);
});
after(async () => {
  const left = await s.drop();
  assert.equal(left, 0, "the scratch database is dropped");
});

/** @param {string} screen @param {string | null} [as] */
const read = (screen, as = "member-lena") => call(s.base, "GET", `/api/screens/${screen}`, { as });
const act = (name, body, as = "member-lena") => call(s.base, "POST", `/api/actions/${name}`, { as, body });
const row = (data, id) => data.rows.find(r => r.person.id === id);

test("people: the people of a need in one query, with marks, score, source, decision and last contact", async () => {
  const r = await read(`people?needId=${NEED}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.sql, 2, "identity + ONE screen statement");
  const d = peopleReadSchema.parse(r.body).data;
  assert.equal(d.rows.length, 11, "12 judged, Zoë ruled out");
  const m = row(d, P.matheo);
  assert.equal(m.marks.length, 4);
  assert.equal(typeof m.score, "number");
  assert.ok(m.sources.includes("campaign search"));
  assert.equal(m.decision, "keep");
  assert.equal(m.status, "Kept");
  assert.equal(m.stage, "Sourced");
  assert.equal(row(d, P.lucien).decision, "skip");
  assert.equal(row(d, P.ines).lastContactAt, "2026-12-02T14:30:00Z", "latest message, either direction");
  assert.equal(m.lastContactAt, null, "no message: none");
  assert.deepEqual(
    d.rows.map(x => x.rank),
    d.rows.map((_, i) => i + 1)
  );
  for (let i = 1; i < d.rows.length; i += 1)
    assert.ok((d.rows[i - 1].score ?? -1) >= (d.rows[i].score ?? -1), "score descending");
  assert.equal(d.counts.kept, 2);
});

test("people: Zoë at a client is ruled out with the rule's words, out of the main list", async () => {
  const d = (await read(`people?needId=${NEED}`)).body.data;
  assert.equal(row(d, P.zoe), undefined);
  const z = d.ruledOut.find(x => x.person.id === P.zoe);
  assert.equal(z.ruledOut.ruleText, "Works at a client of the agency");
  assert.equal(z.ruledOutReason, "Works at a client of the agency");
});

test("people: the CRM sample people of the need's unit come with their source mark", async () => {
  const d = (await read(`people?needId=${NEED}`)).body.data;
  const names = d.crm.map(b => b.name).sort();
  assert.deepEqual(
    names,
    ["Camille Delobelle", "Olivier Stassart", "Thibault Verhaegen"],
    "Projects unit consultants and past candidates; Mathéo's record sits on his row"
  );
  for (const b of d.crm) {
    assert.deepEqual(b.sources, ["CRM"]);
    assert.equal(b.sample, true);
  }
  const m = row(d, P.matheo);
  assert.ok(m.sources.includes("CRM"), "the CRM record of the same name marks the listed person");
  assert.equal(m.crm.id, "crm-c02");
  assert.equal(d.counts.crm, 3);
});

test("save-decision: keep writes the decision and a Sourced pipeline entry; skip writes the decision only", async () => {
  const k = await act("save-decision", { needId: NEED, personId: P.pieterJan, kind: "keep", reason: null });
  assert.equal(k.status, 200, JSON.stringify(k.body));
  assert.ok(k.body.changes.some(c => c.record === "pipeline-entry" && c.after === "Sourced"));
  const dec = (
    await s.db.query(
      "select kind, member_id, at from decision where need_id = $1 and person_id = $2 order by at desc limit 1",
      [NEED, P.pieterJan]
    )
  ).rows[0];
  assert.equal(dec.kind, "keep");
  assert.equal(dec.memberId, "member-lena");
  const pe = (
    await s.db.query("select stage, stage_dates from pipeline_entry where need_id = $1 and person_id = $2", [
      NEED,
      P.pieterJan
    ])
  ).rows;
  assert.equal(pe.length, 1);
  assert.equal(pe[0].stage, "Sourced");
  assert.equal(Date.parse(pe[0].stageDates.Sourced), Date.parse(dec.at), "one moment: written together");

  const sk = await act("save-decision", {
    needId: NEED,
    personId: P.casper,
    kind: "skip",
    reason: "Too far from the site"
  });
  assert.equal(sk.status, 200);
  assert.equal(
    (await s.db.query("select count(*)::int as n from pipeline_entry where person_id = $1", [P.casper])).rows[0].n,
    0
  );
  const noReason = await act("save-decision", { needId: NEED, personId: P.casper, kind: "skip", reason: null });
  assert.equal(noReason.status, 400, "a Skip carries a reason");
  const d = (await read(`people?needId=${NEED}`)).body.data;
  assert.equal(row(d, P.pieterJan).status, "Kept");
  assert.equal(row(d, P.casper).status, "Skipped");
});

test("save-decision: a refused keep writes nothing (ruled out, not on the list, unknown need)", async () => {
  const before = (
    await s.db.query(
      "select (select count(*) from decision)::int as d, (select count(*) from pipeline_entry)::int as p"
    )
  ).rows[0];
  assert.equal((await act("save-decision", { needId: NEED, personId: P.zoe, kind: "keep", reason: null })).status, 422);
  assert.equal(
    (await act("save-decision", { needId: NEED, personId: "person-odile", kind: "keep", reason: null })).status,
    422
  );
  assert.equal(
    (await act("save-decision", { needId: "need-none", personId: P.tibo, kind: "keep", reason: null })).status,
    404
  );
  const after_ = (
    await s.db.query(
      "select (select count(*) from decision)::int as d, (select count(*) from pipeline_entry)::int as p"
    )
  ).rows[0];
  assert.deepEqual(after_, before);
});

test("bring-back-ruled-out writes who, when and why; Zoë returns to the list marked brought back", async () => {
  const ro = (await s.db.query("select id from ruled_out where person_id = $1", [P.zoe])).rows[0].id;
  const r = await act("bring-back-ruled-out", { ruledOutId: ro, why: "She left the client in October, she says" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const bb = (await s.db.query("select brought_back from ruled_out where id = $1", [ro])).rows[0].broughtBack;
  assert.equal(bb.by, "member-lena");
  assert.equal(bb.why, "She left the client in October, she says");
  assert.match(bb.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  const d = (await read(`people?needId=${NEED}`)).body.data;
  const z = row(d, P.zoe);
  assert.ok(z, "back in the main list");
  assert.equal(z.ruledOut.broughtBack.byYou, true);
  assert.equal(z.ruledOut.broughtBack.by.name, "Lena Marivaux");
  assert.ok(
    d.ruledOut.some(x => x.person.id === P.zoe),
    "the Ruled out tab keeps the line"
  );
  assert.equal((await act("bring-back-ruled-out", { ruledOutId: ro, why: "again" })).status, 409);
  const c = (await read(`candidate?personId=${P.zoe}&needId=${NEED}`)).body.data;
  assert.equal(c.row.ruledOut.broughtBack.why, "She left the client in October, she says");
});

test("saved view: save, read back, rename, delete; another person never sees it", async () => {
  const list = {
    filters: [{ field: "status", op: "is", value: "Kept" }],
    sort: [{ field: "score", dir: "desc" }],
    group: "status",
    fields: ["name", "score"],
    selection: []
  };
  const saved = await act("save-saved-view", { viewId: null, name: "Kept, Dutch", list });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const id = saved.body.changes[0].id;
  let v = peopleViewsReadSchema.parse((await read(`people-views?needId=${NEED}`)).body).data.views;
  assert.deepEqual(
    v.find(x => x.id === id),
    { id, name: "Kept, Dutch", list, sample: false }
  );
  assert.equal(
    (await read(`people-views`, "member-ruben")).body.data.views.some(x => x.id === id),
    false
  );
  assert.equal((await act("save-saved-view", { viewId: id, name: "Kept", list }, "member-ruben")).status, 404);
  assert.equal((await act("save-saved-view", { viewId: id, name: "Kept only", list })).status, 200);
  v = (await read(`people?needId=${NEED}`)).body.data.views;
  const kept = v.find(x => x.id === id);
  assert.ok(kept);
  assert.equal(kept.name, "Kept only");
  assert.equal((await act("delete-saved-view", { viewId: id })).status, 200);
  assert.equal(
    (await read(`people-views`)).body.data.views.some(x => x.id === id),
    false
  );
});

test("add-note: the note is written with author, text, mentions and time; each mention writes one alert", async () => {
  const r = await act("add-note", {
    subject: { kind: "person", id: P.matheo },
    text: " Call him after the 15th ",
    mentions: ["member-ruben", "partner-helene", "member-ruben"]
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const noteId = r.body.changes.find(c => c.record === "note").id;
  const n = (await s.db.query("select author_id, text, mentions, at, subject from note where id = $1", [noteId]))
    .rows[0];
  assert.equal(n.authorId, "member-lena");
  assert.equal(n.text, "Call him after the 15th");
  assert.deepEqual(n.mentions, ["member-ruben", "partner-helene"]);
  assert.deepEqual(n.subject, { kind: "person", id: P.matheo });
  assert.equal(Date.parse(n.at), Date.parse(r.body.at));
  const alerts = (
    await s.db.query("select member_id, kind, target from alert where target->>'id' = $1 order by member_id", [noteId])
  ).rows;
  assert.deepEqual(
    alerts.map(a => [a.memberId, a.kind, a.target.record]),
    [
      ["member-ruben", "mention", "note"],
      ["partner-helene", "mention", "note"]
    ]
  );
  const d = candidateNotesReadSchema.parse(
    (await read(`candidate-notes?personId=${P.matheo}&needId=${NEED}`)).body
  ).data;
  assert.equal(d.notes[0].author.name, "Lena Marivaux");
  assert.deepEqual(
    d.notes[0].mentions.map(x => x.id),
    ["member-ruben", "partner-helene"]
  );
});

test("add-note: an unknown mention or subject writes nothing", async () => {
  const before = (
    await s.db.query("select (select count(*) from note)::int as n, (select count(*) from alert)::int as a")
  ).rows[0];
  const bad = await act("add-note", {
    subject: { kind: "person", id: P.matheo },
    text: "x",
    mentions: ["member-nobody"]
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.field, "mentions");
  assert.equal(
    (await act("add-note", { subject: { kind: "client", id: "client-none" }, text: "x", mentions: [] })).status,
    404
  );
  const after_ = (
    await s.db.query("select (select count(*) from note)::int as n, (select count(*) from alert)::int as a")
  ).rows[0];
  assert.deepEqual(after_, before);
});

test("the nine screens answer in one SQL query each, in their contract shape", async () => {
  /** @type {[string, { parse: (value: unknown) => unknown }][]} */
  const cases = [
    [`people?needId=${NEED}`, peopleReadSchema],
    [`people-board?needId=${NEED}&group=status`, peopleBoardReadSchema],
    [`people-split?needId=${NEED}`, peopleSplitReadSchema],
    [`people-views?needId=${NEED}`, peopleViewsReadSchema],
    [`peek?personId=${P.matheo}&needId=${NEED}`, peekReadSchema],
    [`candidate?personId=${P.matheo}&needId=${NEED}`, candidateReadSchema],
    [`candidate-experience?personId=${P.matheo}&needId=${NEED}`, candidateExperienceReadSchema],
    [`candidate-activity?personId=${P.matheo}&needId=${NEED}`, candidateActivityReadSchema],
    [`candidate-notes?personId=${P.matheo}&needId=${NEED}`, candidateNotesReadSchema]
  ];
  for (const [path, schema] of cases) {
    const r = await read(path);
    assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body)}`);
    assert.equal(r.sql, 2, `${path}: identity + ONE screen statement`);
    schema.parse(r.body);
  }
  const board = (await read(`people-board?needId=${NEED}&group=status`)).body.data;
  assert.deepEqual(
    board.columns.map(c => c.title),
    ["To review", "Kept", "Skipped"]
  );
  assert.ok(board.columns.find(c => c.key === "Kept").rows.some(x => x.person.id === P.matheo));
  const peek = (await read(`peek?personId=${P.matheo}&needId=${NEED}`)).body.data;
  assert.equal(peek.decision.label, "Kept", "the same decision People shows");
  const split = (await read(`people-split?needId=${NEED}&personId=${P.matheo}`)).body.data;
  assert.equal(split.record.person.id, P.matheo);
  const act_ = (await read(`candidate-activity?personId=${P.matheo}&needId=${NEED}`)).body.data;
  assert.ok(act_.items.some(i => i.kind === "decision" && i.text === "Kept"));
  assert.equal((await read("candidate")).status, 400, "personId is required");
  assert.equal((await read(`people?needId=need-none`)).status, 404);
  assert.equal((await read("people", null)).status, 401);
});

test("a person merged away is not listed, and its messages count for the winner", async () => {
  await s.db.query(
    `insert into person_merge (id, winner_person_id, merged_person_id, facts_kept, "by", at, undone, sample)
    values ('merge-t', $1, $2, '[]', 'member-lena', '2026-12-03T09:00:00Z', false, true)`,
    [P.tibo, P.noor]
  );
  await s.db.query(
    `insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample)
    select 'th-noor', c.id, $1, 'LinkedIn', null, 'member-lena', 'open', true from connection c where c.member_id = 'member-lena' order by c.id limit 1`,
    [P.noor]
  );
  await s.db.query(`insert into message (id, connection_id, thread_id, direction, text, at, send_mode, provider_message_id, sample)
    select 'msg-noor', t.connection_id, 'th-noor', 'out', 'Hi', '2026-11-30T08:00:00Z', 'dry run', null, true from thread t where t.id = 'th-noor'`);
  const d = (await read(`people?needId=${NEED}`)).body.data;
  assert.equal(row(d, P.noor), undefined);
  assert.equal(row(d, P.tibo).lastContactAt, "2026-11-30T08:00:00Z");
  await s.db.query("update person_merge set undone = true where id = 'merge-t'");
});
