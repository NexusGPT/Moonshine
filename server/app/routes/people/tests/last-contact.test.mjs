/* Contract tests of WHO made the last contact on the People rows (J4.1: "contacted before: by <name>, <day>").
   The name is the display name of the owner of the thread that holds the person's latest message, as the
   pool reads `lastContact.memberName`; null when the person was never contacted. Scratch database, seed J16.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test on this file. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, call } from "./_harness.mjs";
import { peopleReadSchema, peopleRowSchema } from "../../../../../src/contracts/screens/api-people.mjs";

const NOW = new Date("2026-12-03T10:00:00Z");
const NEED = "need-hollisant";
const P = { pieterJan: "test-person-04", casper: "test-person-06" };
let s;
let rubenName;

async function contact({ thread, person, owner, msg, at }) {
  await s.db.query(
    `insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample)
    select $1, c.id, $2, 'LinkedIn', null, $3, 'open', true from connection c order by (c.member_id = $3) desc, c.id limit 1
    on conflict (id) do nothing`,
    [thread, person, owner]
  );
  await s.db.query(
    `insert into message (id, connection_id, thread_id, direction, text, at, send_mode, provider_message_id, sample)
    select $1, t.connection_id, t.id, 'out', 'Hello', $2, 'dry run', null, true from thread t where t.id = $3`,
    [msg, at, thread]
  );
}

before(async () => {
  s = await scratch("J16", NOW);
  rubenName = (await s.db.query("select name from member where id = 'member-ruben'")).rows[0].name;
  assert.ok(rubenName, "seed: member-ruben has a display name");
  // Pieter-Jan: Lena wrote first, Ruben (another member) made the LATEST contact.
  await contact({
    thread: "th-pj-lena",
    person: P.pieterJan,
    owner: "member-lena",
    msg: "m-pj-1",
    at: "2026-03-01T09:00:00Z"
  });
  await contact({
    thread: "th-pj-ruben",
    person: P.pieterJan,
    owner: "member-ruben",
    msg: "m-pj-2",
    at: "2026-03-12T10:15:00Z"
  });
});
after(async () => {
  const left = await s.drop();
  assert.equal(left, 0, "the scratch database is dropped");
});

const read = () => call(s.base, "GET", `/api/screens/people?needId=${NEED}`, { as: "member-lena" });
const row = (d, id) => d.rows.find(r => r.person.id === id);

test("T1 a person contacted by another member reads that member's name, the date unchanged", async () => {
  const d = peopleReadSchema.parse((await read()).body).data;
  const pj = row(d, P.pieterJan);
  assert.equal(pj.lastContactBy, rubenName);
  assert.equal(pj.lastContactAt, "2026-03-12T10:15:00Z", "the date is still the latest message's");
});

test("T2 a person never contacted reads lastContactBy null", async () => {
  const d = peopleReadSchema.parse((await read()).body).data;
  const c = row(d, P.casper);
  const threads = (await s.db.query("select count(*)::int as n from thread where person_id = $1", [P.casper])).rows[0]
    .n;
  assert.equal(threads, 0, "seed: Casper has no thread");
  assert.equal(c.lastContactAt, null);
  assert.equal(c.lastContactBy, null);
});

test("T3 the read is still ONE SQL statement", async () => {
  const r = await read();
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.sql, 2, "identity + ONE screen statement");
});

test("T4 an older payload row without lastContactBy still parses", async () => {
  const d = peopleReadSchema.parse((await read()).body).data;
  const { lastContactBy: _dropped, ...old } = row(d, P.pieterJan);
  assert.equal("lastContactBy" in old, false);
  const parsed = peopleRowSchema.safeParse(old);
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues));
});
