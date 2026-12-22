/* The identity rule of the sequences routes on the hosted path (twin switch off): every caller the identity part
   resolves to a person reads the screens, exactly as People does; a caller with no person is refused, no data.
   Seed state J18 (Lena's draft sequence "seq-hollisant"). member-lena is a sample row whose Nexus identity is "member-lena".
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/routes/sequences/tests/identity-rule.test.mjs */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, call, CALLERS, SECRET } from "./_harness.mjs";
import {
  sequencesReadSchema,
  sequenceReadSchema,
  sequencePeopleReadSchema,
  followupsReadSchema
} from "../../../../../src/contracts/screens/api-sequences.mjs";

const NOW = new Date();
const LENA = "member-lena";
const SEQ = "seq-hollisant";
/** @type {[string, { safeParse: (value: unknown) => { success: boolean } }][]} */
const READS = [
  ["/api/screens/followups", followupsReadSchema],
  ["/api/screens/sequences", sequencesReadSchema],
  [`/api/screens/sequence?id=${SEQ}`, sequenceReadSchema],
  [`/api/screens/sequence-people?id=${SEQ}`, sequencePeopleReadSchema]
];
let s;

before(async () => {
  assert.equal(process.env.APP_LIVE_SENDS, undefined, "APP_LIVE_SENDS must stay unset");
  process.env.APP_PROBE_SECRET = SECRET;
  s = await scratch("J18", NOW);
  assert.deepEqual(s.report().failed, [], "every sequences route file loads");
});
after(async () => {
  delete process.env.APP_PROBE_SECRET;
  assert.equal(await s.drop(), 0, "the scratch database is dropped");
});

const get = (route, headers) => call(s.base, "GET", route, { headers });
const dataOf = r => JSON.stringify(r.body?.data);

test("T2 a session person in the group reads each screen: 200, in its schema, one statement", async () => {
  for (const [route, schema] of READS) {
    const r = await get(route, CALLERS.session(LENA));
    assert.equal(r.status, 200, `${route}: ${JSON.stringify(r.body)}`);
    assert.ok(schema.safeParse(r.body).success, `${route}: in its schema`);
    assert.equal(r.sql, "1", `${route}: a session person costs no identity statement`);
  }
});

test("T1 the probe-door person reads each screen: 200 with the same data as that person's session", async () => {
  for (const [route, schema] of READS) {
    const door = await get(route, CALLERS.door(LENA));
    console.log(`T1 ${route} door -> ${door.status}${door.status === 200 ? "" : ` ${JSON.stringify(door.body)}`}`);
    assert.equal(door.status, 200, `${route}: ${JSON.stringify(door.body)}`);
    assert.ok(schema.safeParse(door.body).success, `${route}: in its schema`);
    const session = await get(route, CALLERS.session(LENA));
    assert.equal(dataOf(door), dataOf(session), `${route}: the door person sees what the session person sees`);
  }
});

test("T3 a caller with no person is refused 401 on each screen, with no data", async () => {
  const nobody = {
    none: CALLERS.none(),
    public: CALLERS.publicVia(),
    appTokenNoDoor: CALLERS.appTokenNoDoor(),
    wrongSecret: CALLERS.door(LENA, `${SECRET}x`),
    notSampleRow: CALLERS.door("member-zz-nobody")
  };
  for (const [route] of READS) {
    for (const [name, headers] of Object.entries(nobody)) {
      const r = await get(route, headers);
      assert.equal(r.status, 401, `${route} as ${name}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error.code, "unauthenticated", `${route} as ${name}`);
      assert.equal(r.body.data, undefined, `${route} as ${name}: no data`);
      assert.equal(r.sql, name === "notSampleRow" ? "1" : "0", `${route} as ${name}: no read statement runs`);
    }
  }
});

test("T4 the write actions take the probe-door person by the same rule (save-sequence-step, publish-sequence, pause-sequence)", async () => {
  const act = (name, body, headers) => call(s.base, "POST", `/api/actions/${name}`, { headers, body });
  const step = {
    sequenceId: SEQ,
    number: 3,
    channel: "email",
    daysAfterPrevious: 7,
    text: "Hello {firstName}, a last note from me.",
    stopRule: "Stops when the person replies"
  };
  /** @type {[string, { [field: string]: string | number }][]} */
  const writes = [
    ["save-sequence-step", step],
    ["publish-sequence", { sequenceId: SEQ }],
    ["pause-sequence", { sequenceId: SEQ }]
  ];
  for (const [name, body] of writes) {
    const refused = await act(name, body, CALLERS.none());
    assert.equal(refused.status, 401, `${name} with no person: ${JSON.stringify(refused.body)}`);
    const door = await act(name, body, CALLERS.door(LENA));
    console.log(`T4 ${name} door -> ${door.status}`);
    assert.equal(door.status, 200, `${name} door: ${JSON.stringify(door.body)}`);
    assert.equal(door.body.ok, true, name);
  }
  const {
    rows: [seq]
  } = await s.db.query("select status from sequence where id = $1", [SEQ]);
  assert.equal(seq.status, "paused", "the door person's writes landed on Lena's sequence");
});
