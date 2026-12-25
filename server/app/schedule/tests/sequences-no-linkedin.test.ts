/* A sequence's e-mail to someone whose LinkedIn address nobody knows, as most people of a CRM: an e-mail address is enough, and the rules
   of contact still hold them. Invented data only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runSequences } from "../sequences.ts";
import type { SequenceMessaging } from "../sequences.ts";
import type { PersonRun, SequencesDoc } from "../stored-docs.ts";
import { memoryDb } from "./_memory-db.ts";

const NOW = new Date("2026-12-09T11:03:00Z"); /* a Wednesday, inside the sending hours */
const ADA = { id: "roster-1", firstName: "Ada", lastName: "Morvelle", email: "ada.morvelle@example.test" };

/** One run of a sequence of one e-mail step on this person: the addresses written to, and what their record says. */
async function sentTo(person: typeof ADA, saidNo: string[] = []) {
  const db = memoryDb({
    "@members": { "user-1": { id: "member-1", name: "Ines Vandaal", accounts: [] } },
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
            steps: [{ ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" }]
          }
        ],
        enrolled: { s1: [person.id] },
        runs: { s1: {} },
        tests: []
      }
    },
    data: { v: 1, d: { people: [person] } }
  });
  for (const id of saidNo) db.saidNo.add(id);
  const sends: string[] = [];
  const messaging: SequenceMessaging = {
    live: async () => ({ live: false }),
    channels: async () => [{ id: "email", label: "email" }],
    send: async ({ to }) => {
      sends.push(to);
      return { id: "m-1", state: "dry-run" };
    }
  };
  await runSequences({ db, messaging, now: NOW });
  const doc: { d: SequencesDoc } = db.doc("x.sequences");
  const run: PersonRun | undefined = doc.d.runs.s1[person.id];
  return { sends, held: run?.held };
}

test("a person with an e-mail address and no LinkedIn address gets the e-mail", async () => {
  assert.deepEqual(await sentTo(ADA), { sends: [ADA.email], held: undefined });
});

test("their address marked do not contact in the CRM holds them", async () => {
  assert.deepEqual(await sentTo({ ...ADA, email: "ada.dnc@example.test" }), {
    sends: [],
    held: "marked do not contact in the CRM"
  });
});

test("their no in a conversation holds them, by their id in the app", async () => {
  assert.deepEqual(await sentTo(ADA, [ADA.id]), { sends: [], held: "said no in the last 6 months" });
});
