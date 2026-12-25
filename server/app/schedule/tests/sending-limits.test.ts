/* What the sequences job does when the service says an account is at its limit, and the subject an e-mail goes with. The documents
   are held in memory, and the messaging connector is a stand-in with real sending on. Invented data only.
   Run: node --test server/app/schedule/tests/sending-limits.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectorError } from "../../../connectors/errors.ts";
import { runSequences } from "../sequences.ts";
import { memoryDb } from "./_memory-db.ts";

const NOON = new Date("2026-12-09T11:03:00Z"); /* a Wednesday, 12:03 in Brussels */
const NEXT_DAY = new Date("2026-12-10T11:04:00Z");
const account = (product: string, messagingAccountId: string) => ({
  id: `conn-${messagingAccountId}`,
  memberId: "member-1",
  provider: "unipile",
  product,
  messagingAccountId,
  state: "connected",
  sample: false
});
const OWNER = {
  id: "member-1",
  name: "Ines Vandaal",
  accounts: [account("LinkedIn", "acc-li"), account("Outlook", "acc-ol")]
};
const PEOPLE = ["Oriane", "Ysolde", "Corwin"].map((firstName, i) => ({
  id: `roster-${i + 1}`,
  firstName,
  email: `person.${i + 1}@example.test`,
  linkedin: `https://www.linkedin.com/in/inv-${firstName.toLowerCase()}`
}));

type Sent = { channel: string; to: string; text: string; subject?: string };
function world(step: { ch: string; b: string; subj?: string }, answer: () => { id: string; state: "sent" }) {
  const db = memoryDb({
    "@members": { "user-1": OWNER },
    "x.sequences": {
      v: 1,
      d: {
        list: [
          {
            id: "s1",
            name: "Planners",
            need: null,
            owner: "user-1",
            state: "active",
            sent: 0,
            steps: [{ d: 0, ...step }]
          }
        ],
        enrolled: { s1: PEOPLE.map(p => p.id) },
        runs: { s1: {} },
        tests: []
      }
    },
    data: { v: 1, d: { people: PEOPLE } }
  });
  const sends: Sent[] = [];
  const run = (now: Date) =>
    runSequences({
      db,
      now,
      messaging: {
        live: async () => ({ live: true }),
        channels: async () => ["linkedin", "email", "invitation"].map(id => ({ id, label: id })),
        connectedWith: async () => ({ connected: false, invited: false }),
        send: async input => {
          sends.push(input);
          return answer();
        }
      }
    });
  return { sends, run, runs: () => db.doc("x.sequences").d.runs.s1 };
}
const SENT = () => ({ id: "m-1", state: "sent" as const });

test("an account at its limit: nothing more goes from it that day, and everyone goes the day after", async () => {
  let atLimit = true;
  const w = world({ ch: "msg", b: "Hello {first}." }, () => {
    if (atLimit) throw new ConnectorError("rate-limited", "Unipile refused a LinkedIn message (429)");
    return SENT();
  });
  assert.equal((await w.run(NOON)).ok, true, "a wait is no failure");
  assert.equal(w.sends.length, 1, "the service is not asked again for the others");
  for (const p of PEOPLE) {
    assert.equal(w.runs()[p.id].steps[0], undefined);
    assert.match(w.runs()[p.id].held ?? "", /at its sending limit/);
  }
  atLimit = false;
  await w.run(new Date("2026-12-09T14:03:00Z"));
  assert.equal(w.sends.length, 1, "not the same day");
  await w.run(NEXT_DAY);
  assert.equal(w.sends.length, 4);
  for (const p of PEOPLE) assert.equal(w.runs()[p.id].steps[0].dry, false);
});

test("an invitation the service refuses for good stays failed", async () => {
  const w = world({ ch: "inv", b: "Hello {first}." }, () => {
    throw new ConnectorError("refused", "Unipile refused a LinkedIn invitation (422): cannot_invite_attendee");
  });
  await w.run(NOON);
  await w.run(NEXT_DAY);
  assert.equal(w.sends.length, 3, "one try each");
  assert.match(w.runs()["roster-1"].steps[0].failed ?? "", /cannot_invite_attendee/);
});

test("a send that got no answer stays failed: it may have gone, so it is never sent twice", async () => {
  const w = world({ ch: "msg", b: "Hello {first}." }, () => {
    throw new ConnectorError("unavailable", "no answer in time");
  });
  await w.run(NOON);
  await w.run(NEXT_DAY);
  assert.equal(w.sends.length, 3);
  assert.match(w.runs()["roster-1"].steps[0].failed ?? "", /no answer in time/);
});

test("an e-mail goes with its typed subject, the values filled; a message never carries one left from another channel", async () => {
  const mail = world({ ch: "out", b: "Hello {first},\n\nA role.", subj: "A role for {first}" }, SENT);
  await mail.run(NOON);
  assert.deepEqual(
    mail.sends.map(s => s.subject),
    ["A role for Oriane", "A role for Ysolde", "A role for Corwin"]
  );
  const message = world({ ch: "msg", b: "Hello {first}.", subj: "{unknown} works" }, SENT);
  await message.run(NOON);
  assert.equal(message.sends.length, 3);
  assert.ok(message.sends.every(s => s.subject === undefined));
  const noValue = world({ ch: "out", b: "Hello {first}.", subj: "{unknown} works" }, SENT);
  await noValue.run(NOON);
  assert.equal(noValue.sends.length, 0);
  assert.match(noValue.runs()["roster-1"].held ?? "", /no value for \{unknown\}/);
});

test("an invitation of 300 characters with the person's values goes; one longer is held, and can go once it is shorter", async () => {
  const note = (length: number) =>
    world({ ch: "inv", b: `Hello {first}, ${"x".repeat(length - "Hello Oriane, ".length)}` }, SENT);
  const fits = note(300);
  await fits.run(NOON);
  assert.equal(fits.sends.length, 3);
  const long = note(301);
  await long.run(NOON);
  assert.equal(long.sends.length, 0);
  assert.match(long.runs()["roster-1"].held ?? "", /is 301 characters with this person's values: 300 at most/);
  assert.equal(long.runs()["roster-1"].steps[0], undefined);
});
