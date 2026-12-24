/* A sample letter stored in a sequence step is held at the send, by the sequences job and by a campaign: with no AI connected
   "Write with AI" answers the first case of the step write-message, a letter to an invented person. The documents are held in
   memory, and the messaging connector is a stand-in with real sending on that writes down each send. Invented data only.
   Run: node --test server/app/schedule/tests/sample-text.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { readStep } from "../../../ai/step.ts";
import { isSampleText } from "../../usecases/outreach/sample-text.ts";
import { stepsOf } from "../sequence-campaigns.ts";
import { runSequences } from "../sequences.ts";
import { memoryDb } from "./_memory-db.ts";

const NOON = new Date("2026-12-09T11:03:00Z"); /* a Wednesday, 12:03 in Brussels */
const HELD = "step 1 holds a sample text: write your own";
const SHARED = "Would you send me your CV and tell me when you are available?";

const Case = z.object({
  input: z.object({ person: z.object({ firstName: z.string(), currentCompany: z.string().nullish() }) }),
  expected: z.object({ text: z.string() })
});
const [first, ...later] = z.array(Case).parse(readStep("write-message").cases);
const LETTER = first.expected.text;
const NAME = first.input.person.firstName;
const COMPANY = String(first.input.person.currentCompany);
/* the letter as the page stores it when the open person has the invented one's name and company */
const SWAPPED = LETTER.replaceAll(NAME, "{first}").replaceAll(COMPANY, "{company}");

const PERSON = {
  id: "roster-1",
  firstName: "Oriane",
  linkedin: "https://www.linkedin.com/in/inv-oriane-delvaux",
  positions: [{ company: "Invented Works", title: "Planner" }]
};
const OWNER = {
  id: "member-1",
  name: "Ines Vandaal",
  accounts: [
    {
      id: "conn-1",
      memberId: "member-1",
      provider: "linkedin",
      product: "LinkedIn",
      messagingAccountId: "acc-1",
      state: "connected",
      sample: false
    }
  ]
};

/** One run of the job on a sequence of one LinkedIn message: what was sent, the note, and the person's record. */
async function runWith(text: string) {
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
            steps: [{ ch: "msg", d: 0, b: text }]
          }
        ],
        enrolled: { s1: [PERSON.id] },
        runs: { s1: {} },
        tests: []
      }
    },
    data: { v: 1, d: { people: [PERSON] } }
  });
  const sends: string[] = [];
  const out = await runSequences({
    db,
    now: NOON,
    messaging: {
      live: async () => ({ live: true }),
      channels: async () => [{ id: "network", label: "Messages" }],
      send: async input => {
        sends.push(input.text);
        return { id: "m-1", state: "sent" };
      }
    }
  });
  assert.equal(out.ok, true, out.note);
  return { sends, run: db.doc("x.sequences").d.runs.s1[PERSON.id] };
}

test("a stored sample letter is held with its reason, never sent and never written as failed", async () => {
  const { sends, run } = await runWith(LETTER);
  assert.equal(sends.length, 0, "a letter to an invented person was sent to a real one");
  assert.equal(run.held, HELD);
  assert.deepEqual(run.steps ?? {}, {}, "no record on the step: it goes once its text is changed");
});

test("the letter is held with the page's placeholders, another greeting or other spaces", async () => {
  const [, ...body] = LETTER.split("\n\n");
  const forms = {
    "both names swapped for placeholders": SWAPPED,
    "swapped, and cut at the length of an invitation's note": SWAPPED.slice(0, 300),
    "swapped, with another greeting": SWAPPED.replace("Hello {first},", "Good morning {first},"),
    "another greeting": ["Good morning,", ...body].join("\n\n"),
    "spaces trimmed": `  ${LETTER.replace(/\s+/g, " ")}\n`
  };
  for (const [form, text] of Object.entries(forms)) {
    const { sends, run } = await runWith(text);
    assert.equal(sends.length, 0, form);
    assert.equal(run.held, HELD, form);
  }
});

test("a real message that shares only an ordinary sentence with the letter is sent", async () => {
  assert.ok(LETTER.includes(SHARED), "the sentence is one of the letter's");
  const { sends } = await runWith(`Hello {first},\n\nYour experience at {company} caught my eye. ${SHARED}`);
  assert.deepEqual(sends, [`Hello Oriane,\n\nYour experience at Invented Works caught my eye. ${SHARED}`]);
});

test("only the first case is the sample letter, and an empty text is not one", () => {
  for (const c of later) assert.equal(isSampleText(c.expected.text), false, c.expected.text);
  for (const text of ["", "  ", null, undefined]) assert.equal(isSampleText(text), false);
});

test("a campaign whose second step holds the letter waits with the same reason", () => {
  assert.deepEqual(
    stepsOf({
      steps: [
        { ch: "inv", d: 0 },
        { ch: "msg", d: 2, b: LETTER }
      ]
    }),
    { why: "step 2 holds a sample text: write your own" }
  );
  assert.equal(
    stepsOf({
      steps: [
        { ch: "inv", d: 0 },
        { ch: "msg", d: 2, b: SHARED }
      ]
    }).why,
    undefined
  );
});
