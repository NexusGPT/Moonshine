// Done-when 5 (signed choice 5): only a person who works at a client is set aside by a rule alone;
// a colleague's message this month gives a warning mark, a long notice gives a mark, and neither removes the person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankNeed } from "../rank-need.ts";
import { colleagueMessageThisMonth } from "../warnings/colleague-message.ts";
import { longNotice, noticeWeeks } from "../warnings/long-notice.ts";
import { thinProfile } from "../thin-profile.ts";
import { plainPerson, fixtureClients, mark } from "../../hard-rules/test/fixtures.mjs";

const now = "2026-12-03T09:00:00Z";
const timeZone = "Europe/Brussels";
const base = {
  criteria: [],
  factorLevels: [],
  clients: fixtureClients(),
  broughtBack: [],
  viewerMemberId: "member-me",
  now,
  timeZone
};
/** @typedef {import("../rank-need.ts").PersonInput["messages"][number]} Message */
/** @param {string} memberId @param {string} at @returns {Message} */
const out = (memberId, at) => ({ at, direction: "out", memberId });

test("T5 only the person at a client is set aside; the colleague message and the long notice are marks on kept rows", () => {
  const people = [
    plainPerson("p-client", {
      experiences: [{ title: "Contract Manager", company: "Nordhaven Energie", endDate: null }]
    }),
    plainPerson("p-colleague", { messages: [out("member-colleague", "2026-12-01T10:00:00Z")] }),
    plainPerson("p-notice", { notice: "3 months" }),
    plainPerson("p-plain")
  ];
  const { ranked, ruledOut } = rankNeed({ ...base, people });
  assert.deepEqual(
    ruledOut.map(r => [r.personId, r.rule]),
    [["p-client", "works-at-client"]]
  );
  assert.deepEqual(ranked.map(r => r.personId).sort(), ["p-colleague", "p-notice", "p-plain"]);
  const row = (/** @type {string} */ id) => {
    const found = ranked.find(r => r.personId === id);
    assert.ok(found);
    return found;
  };
  assert.deepEqual(
    row("p-colleague").warnings.map(w => w.kind),
    ["colleague-message-this-month"]
  );
  assert.equal(row("p-colleague").warnings[0].text, "A colleague wrote this calendar month");
  assert.deepEqual(
    row("p-notice").warnings.map(w => [w.kind, "weeks" in w ? w.weeks : null]),
    [["long-notice", 13]]
  );
  assert.deepEqual(row("p-plain").warnings, []);
  // A mark changes no score: all three have the same factor marks, so the same score.
  assert.deepEqual(
    ranked.map(r => r.score),
    [75, 75, 75]
  );
});

test("T5b the colleague mark reads the calendar month in the time zone, and never the viewer's own message", () => {
  const call = (/** @type {Message[]} */ messages, nowAt = now) =>
    colleagueMessageThisMonth({ messages, viewerMemberId: "member-me", now: nowAt, timeZone });
  assert.equal(call([out("member-colleague", "2026-11-28T10:00:00Z")]), null, "last month");
  assert.equal(call([out("member-me", "2026-12-02T10:00:00Z")]), null, "own message");
  assert.equal(
    call([{ at: "2026-12-02T10:00:00Z", direction: "in", memberId: "member-colleague" }]),
    null,
    "an incoming message"
  );
  // 23:10 UTC on 30 Nov is 00:10 on 1 Dec in Brussels: this month in Brussels, last month in UTC.
  assert.notEqual(call([out("member-colleague", "2026-11-30T23:10:00Z")]), null, "time zone: this month in Brussels");
  // Seen from 1 Dec 00:30 Brussels (23:30 UTC on 30 Nov), a message at 23:30 Brussels on 30 Nov is last month.
  assert.equal(
    call([out("member-colleague", "2026-11-30T22:30:00Z")], "2026-11-30T23:30:00Z"),
    null,
    "time zone: last month in Brussels"
  );
  const hit = call([out("member-a", "2026-12-01T08:00:00Z"), out("member-b", "2026-12-02T08:00:00Z")]);
  assert.deepEqual([hit?.memberId, hit?.at], ["member-b", "2026-12-02T08:00:00Z"], "the latest names the mark");
});

test("T5c a notice is long only above the threshold of weeks", () => {
  assert.equal(longNotice({ notice: null }), null);
  assert.equal(longNotice({ notice: "immediately available" }), null);
  assert.equal(longNotice({ notice: "8 weeks" }), null);
  assert.equal(longNotice({ notice: "6 à 8 semaines" }), null);
  assert.equal(longNotice({ notice: "9 weeks" })?.weeks, 9);
  assert.equal(longNotice({ notice: "2 maanden" })?.weeks, 9);
  assert.equal(noticeWeeks("2 mois"), 52 / 6);
  assert.equal(noticeWeeks("30 days"), 30 / 7);
});

test('T5d a thin profile is flagged from 2 marks "not stated" and changes no score or place', () => {
  assert.deepEqual(thinProfile({ marks: [mark("c-1", "not stated"), mark("c-2", "met")] }), {
    thin: false,
    notStated: 1
  });
  assert.deepEqual(thinProfile({ marks: [mark("c-1", "not stated"), mark("c-2", "not stated")] }), {
    thin: true,
    notStated: 2
  });
  /** @type {import("../../hard-rules/must-have-contradicted.ts").Criterion[]} */
  const criteria = [
    { id: "c-1", priority: "nice-to-have" },
    { id: "c-2", priority: "nice-to-have" }
  ];
  const thin = plainPerson("p-thin", { marks: [mark("c-1", "not stated"), mark("c-2", "not stated")] });
  const full = plainPerson("p-full", { marks: [mark("c-1", "not met"), mark("c-2", "not met")] });
  const { ranked, ruledOut } = rankNeed({ ...base, criteria, people: [thin, full] });
  assert.deepEqual(ruledOut, []);
  assert.deepEqual(
    ranked.map(r => [r.personId, r.score, r.thin]),
    [
      ["p-full", 75, false],
      ["p-thin", 75, true]
    ]
  );
});
