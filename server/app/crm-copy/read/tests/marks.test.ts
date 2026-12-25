/* POST /api/v3/copy/marks: who has a mark, by their key in the copy. Invented data only, on a scratch database.
   Run: DATABASE_URL=... node --test server/app/crm-copy/read/tests/marks.test.ts */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { scratchDatabase } from "../../../schedule/tests/_scratch.ts";
import { captureConsole } from "../../tests/scratch-db.ts";
import { BASE, call, refused } from "./_call.ts";

const cap = captureConsole();
let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
before(async () => {
  scratch = await scratchDatabase();
  await scratch.db.query(`insert into crm_person (id, kind, crm_id, first_name, do_not_contact, no_email, no_calls, removed_at) values
    ('candidate:1', 'candidate', '1', 'Ada', false, true, null, null),
    ('candidate:2', 'candidate', '2', 'Bo', false, null, true, null),
    ('candidate:3', 'candidate', '3', 'Cy', true, true, true, null),
    ('candidate:4', 'candidate', '4', 'Di', false, false, false, null),
    ('candidate:5', 'candidate', '5', 'Ed', false, null, null, null),
    ('candidate:6', 'candidate', '6', 'Flo', false, true, false, now())`);
});
after(async () => {
  cap.restore();
  await scratch.drop();
});
const marks = (body: unknown, headers?: import("node:http").IncomingHttpHeaders) =>
  call(scratch.db, "POST", `${BASE}/marks`, { body, ...(headers ? { headers } : {}) });

test("the people asked for who have a mark, one the CRM dropped too; one without a mark reads as one nobody knows", async () => {
  const ids = ["candidate:1", "candidate:2", "candidate:4", "candidate:5", "candidate:6", "candidate:none"];
  assert.deepEqual(await marks({ ids }), {
    mode: "real",
    available: true,
    version: null,
    marks: {
      "candidate:1": { doNotContact: false, noEmail: true, noCalls: false },
      "candidate:2": { doNotContact: false, noEmail: false, noCalls: true },
      "candidate:6": { doNotContact: false, noEmail: true, noCalls: false }
    }
  });
  assert.deepEqual((await marks({ ids: ["candidate:3"] })).marks, {
    "candidate:3": { doNotContact: true, noEmail: true, noCalls: true }
  });
  assert.deepEqual((await marks({ ids: [] })).marks, {});
});

test("the version moves with a copy that ended, and is not said while one runs", async () => {
  const { db } = scratch;
  const version = async () => (await marks({ ids: [] })).version;
  await db.query(
    "insert into crm_sync_run (id, kind, state, started_at, heartbeat_at) values ('11111111-1111-4111-8111-111111111111', 'manual', 'running', now(), now())"
  );
  assert.equal(await version(), null);
  await db.query("update crm_sync_run set state = 'done', ended_at = now()");
  const first = await version();
  assert.equal(typeof first, "string");
  assert.equal(await version(), first);
  await db.query("update crm_sync_run set heartbeat_at = now() + interval '1 second'");
  assert.notEqual(await version(), first);
});

test("500 people at most, and only for someone who is signed in", async () => {
  const ids = Array.from({ length: 501 }, (_, i) => `candidate:${i}`);
  assert.equal(await refused(() => marks({ ids })), "invalid:ids");
  assert.equal(await refused(() => marks({ ids: [7] })), "invalid:ids");
  assert.equal(await refused(() => marks({ ids: [] }, {})), "unauthenticated:");
});

test("a line of the list says the same", async () => {
  const { people } = await call(scratch.db, "POST", `${BASE}/people`, { body: { sort: "name" } });
  assert.deepEqual(
    people.map(p => [p.name, p.doNotContact, p.noEmail, p.noCalls]),
    [
      ["Ada", false, true, false],
      ["Bo", false, false, true],
      ["Cy", true, true, true],
      ["Di", false, false, false],
      ["Ed", false, false, false]
    ]
  );
});
