/* The last contact with a person, from the runs of the sequences and the messages of the Inbox. Invented people only.
   Run: node --test public/app/ui/last-contact.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayTime, historyOf, lastContact, messagesIn } from "./last-contact.ts";

const step = { ch: "inv", on: "2026-12-03T08:00:00.000Z", dry: false };
const message = (them: boolean, at: string) => ({ them, by: "", text: "Hello", at: Date.parse(at), dry: false });

test("nothing sent and nothing received is no contact, whatever the person's status", () => {
  assert.equal(lastContact([], []), null);
  assert.equal(lastContact([{ steps: {} }], []), null);
  assert.equal(lastContact([{ steps: { 0: { ...step, failed: "no account" } } }], []), null, "a failed step");
  assert.equal(
    lastContact([{ steps: { 0: { ...step, already: "connected" } } }], []),
    null,
    "no invitation was needed"
  );
  assert.equal(
    lastContact([{ steps: { 0: { ...step, ch: "out", skipped: "opted out of e-mail in the CRM" } } }], []),
    null,
    "a skipped e-mail"
  );
});

test("the last contact is the latest of the steps and the messages, and a dry run says it did not leave", () => {
  assert.equal(lastContact([{ steps: { 0: step } }], [])?.what, "Invitation sent");
  assert.equal(lastContact([{ steps: { 0: { ...step, dry: true } } }], [])?.what, "Invitation not sent: dry run");
  const both = lastContact([{ steps: { 0: step } }], [message(true, "2026-12-07T16:40:00Z")]);
  assert.deepEqual([both?.what, both?.at], ["They replied", Date.parse("2026-12-07T16:40:00Z")]);
  assert.equal(lastContact([{ steps: { 0: step } }], [message(true, "2026-12-01T10:00:00Z")])?.what, "Invitation sent");
});

test("a run a reply stopped says they replied, with no invented time", () => {
  const c = lastContact([{ steps: { 0: step }, stopped: "replied" }], []);
  assert.equal(c?.what, "They replied");
  assert.equal(dayTime(c?.at), "");
});

test("a stored time reads as a day and an hour; a day kept in words stays", () => {
  assert.match(dayTime("2026-12-05T10:00:00.000Z"), /^\d+ December, \d\d:\d\d$/);
  assert.equal(dayTime("2 December, 11:20"), "2 December, 11:20");
});

test("Conversations hold the Inbox's messages beside the CRM's history, the latest first", () => {
  const inbox = messagesIn(
    [
      { by: 0, t: "Open to a call?", ms: Date.parse("2026-12-03T08:00:00Z") },
      { by: "them", t: "Yes.", ms: Date.parse("2026-12-07T16:40:00Z") }
    ],
    [{ t: "Thursday then.", on: "2026-12-08T09:00:00.000Z" }],
    () => "You"
  ).map(m => ({ ...m, channel: "LinkedIn", need: "Data engineer" }));
  const all = historyOf(inbox, [{ type: { label: "Call" }, text: "Called", date: "2026-12-05" }]);
  assert.deepEqual(
    all.map(x => x.text),
    ["Thursday then.", "Yes.", "Called", "Open to a call?"]
  );
  assert.deepEqual([all[0].by, all[3].by], ["Not sent: dry run", "Sent by you"]);
});
