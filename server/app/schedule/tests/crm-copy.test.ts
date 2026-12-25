/* The crm-copy job on the CRM connector of the settings (schedule/crm-copy.ts): it goes on with a copy, and starts none; then it erases.
   A scratch database (tests/_scratch.ts); invented data only.
   Run: DATABASE_URL=... node --test server/app/schedule/tests/crm-copy.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { ConnectorError } from "../../../connectors/errors.ts";
import { createFixtureCrm } from "../../../connectors/fixtures/crm/index.mjs";
import { type CrmSource, engineFor, wireCrmSyncConnector } from "../../crm-copy/engine.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import type { Rows } from "../../db/database.ts";
import { NOT_WIRED_NOTE, SAMPLE_NOTE, runCrmCopy } from "../crm-copy.ts";
import { putDoc, scratchDatabase } from "./_scratch.ts";

let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
let crm: CrmSource;
let asked = 0;
let fails = true;
const mode = process.env.CRM_MODE;

before(async () => {
  delete process.env.CRM_MODE;
  scratch = await scratchDatabase();
  await ensureCrmCopy(scratch.db);
  const { connector: c } = createFixtureCrm();
  const connector: typeof c = {
    ...c,
    listPeople: async input => {
      asked++;
      if (fails) throw Object.assign(new ConnectorError("rate-limited"), { retryAfter: 600 });
      return c.listPeople(input);
    }
  };
  crm = { name: "fixture", connector: async () => connector };
});
after(async () => {
  wireCrmSyncConnector(null);
  if (mode !== undefined) process.env.CRM_MODE = mode;
  await scratch.drop();
});
beforeEach(async () => {
  await scratch.db.query("truncate crm_sync_run cascade");
  await scratch.db.query("delete from app_state");
  wireCrmSyncConnector(async () => crm);
  asked = 0;
  fails = true;
});
const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
const job = async (now = new Date()) => (await runCrmCopy({ db: scratch.db, now })).note;
const last = async () => {
  const { rows }: Rows<{ id: string; state: string }> = await scratch.db.query("select id, state from crm_sync_run");
  return rows[0];
};
/** A copy the CRM asked to wait ten minutes, by the button's own engine. */
async function paused() {
  const engine = engineFor(scratch.db, { crm });
  await engine.start({ kind: "manual" });
  await engine.idle();
  assert.equal((await last()).state, "stopped");
  fails = false;
  asked = 0;
  return { engine, id: (await last()).id };
}

test("a CRM that nobody copied is not copied by the job", async () => {
  assert.equal(await job(inMinutes(60 * 48)), "no run due");
  assert.deepEqual([asked, await last()], [0, undefined]);
});

test("a paused copy goes on once its time came, not before", async () => {
  const { engine, id } = await paused();
  assert.equal(await job(inMinutes(9)), "no run due");
  assert.equal(await job(inMinutes(11)), `run ${id} resumed`);
  await engine.idle();
  assert.equal((await last()).state, "done");
});

test("a sample CRM, one without its key, and no CRM: nothing is asked", async () => {
  await paused();
  const sample = await crm.connector();
  assert.ok(sample);
  wireCrmSyncConnector(async () => ({ ...crm, connector: async () => ({ ...sample, sample: true }) }));
  assert.equal(await job(inMinutes(11)), SAMPLE_NOTE);
  wireCrmSyncConnector(async () => ({ ...crm, refused: async () => new ConnectorError("not-connected") }));
  assert.equal(await job(inMinutes(11)), NOT_WIRED_NOTE);
  wireCrmSyncConnector(async () => null);
  assert.equal(await job(inMinutes(11)), NOT_WIRED_NOTE);
  assert.equal(asked, 0);
});

test("a key typed since may open another account: the place in the old one is left, by the job and by Copy now", async () => {
  const { engine, id } = await paused();
  await putDoc(scratch.db, "@server/connector-keys", { "crm/fixture": { at: inMinutes(1).toISOString() } });
  assert.equal(await job(inMinutes(11)), "no run due");
  assert.equal(asked, 0);
  const again = await engine.start({ kind: "manual" });
  assert.notEqual(again.id, id);
  await engine.idle();
});

test("each tick erases a batch: with no CRM, with the sample, and after a copy that failed; a document that does not read stops the erasing only", async () => {
  const gone = (id: string) =>
    scratch.db.query(
      `insert into crm_person (id, kind, crm_id, raw_list, removed_at)
       values ('candidate:' || $1, 'candidate', $1, '{"connector":"left"}', now() - interval '31 days')`,
      [id]
    );
  const here = async () =>
    (await scratch.db.query("select 1 from crm_person where removed_at is not null")).rows.length;
  wireCrmSyncConnector(async () => null);
  await gone("e1");
  await putDoc(scratch.db, "x.needs", { v: 1, d: "lost" });
  assert.equal(await job(), NOT_WIRED_NOTE);
  assert.equal(await here(), 1);
  await scratch.db.query("delete from app_state");
  assert.equal(await job(), NOT_WIRED_NOTE);
  assert.equal(await here(), 0);

  await gone("e2");
  assert.equal((await runCrmCopy({ db: scratch.db, crm: { mode: "sample" }, now: new Date() })).note, SAMPLE_NOTE);
  assert.equal(await here(), 0);

  await gone("e3");
  wireCrmSyncConnector(async () => ({
    ...crm,
    connector: async () => {
      throw new Error("the connector does not load");
    }
  }));
  await assert.rejects(job(), /the connector does not load/);
  assert.equal(await here(), 0);
});
