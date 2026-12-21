// node --test kept.test.mjs : the kept counts (read/kept.mjs). A People start and the copy's state ask count once per version of the copy;
// a second identical ask runs ZERO counting statements; an import run that writes into the copy is seen by the next ask; a running run keeps
// nothing. Its own scratch database (makeScratch: app_crm_scratch_<pid>), filled by the engine's own run over a small fake CRM (invented).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { makeScratch, captureConsole } from "../../tests/scratch-db.mjs";
import { createFakeCrm } from "../../tests/fake-crm.mjs";
import { engineOf, fullRun } from "../../tests/_helpers.mjs";
import { ensureCrmCopy } from "../../schema.mjs";
import { createSyncEngine } from "../../run.mjs";
import { withRequestScope } from "../../../db/index.mjs";
import { forgetKept } from "../kept.mjs";
import { call, BASE } from "./_call.mjs";

const SMALL = {
  candidates: 60,
  resources: 15,
  companies: 6,
  contacts: 10,
  opportunities: 5,
  positionings: 6,
  actions: 8
};
/* The two asks of the People page's start (the counts ask, then the first page), as the page sends them. */
export const START = { removed: "without", counts: true, limit: 0 };
export const FIRST_PAGE = { removed: "without", limit: 50 };

const cap = captureConsole();
let scratch,
  db,
  fake,
  engine,
  seq = 0;
before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  process.env.CRM_MODE = "real";
  await ensureCrmCopy(db);
  fake = createFakeCrm({ seed: 3, ...SMALL });
  engine = engineOf(createSyncEngine, db, fake);
  await fullRun(engine, "first");
});
after(async () => {
  cap.restore();
  delete process.env.CRM_MODE;
  if (scratch) await scratch.drop();
});

/** The logo counts of the state route (crm-copy/logos.mjs readLogoCounts, a file this unit does not own): reported apart, see HANDOFF.md. */
export const isLogoCount = line => /as with_domain/.test(line);
/** A counting statement: a count over a table of the copy's data (a log line is cut at 200 characters: a cut line with a count counts). */
export const isCounting = line =>
  /count\(\*\)/i.test(line) &&
  !isLogoCount(line) &&
  (/from crm_(person|company|contact|opportunity|positioning|action)\b/i.test(line) || line.endsWith("…"));
/** One route call inside its own request scope: { answer, statements: [the [sql] lines of that request] }. */
async function ask(method, path, body) {
  const id = `kept${++seq}`;
  const answer = await withRequestScope(id, () => call(db, method, path, { body }));
  return { answer, statements: cap.lines.filter(l => l.startsWith(`[sql] req=${id} `)) };
}
const counting = r => r.statements.filter(isCounting).length;
const peopleStart = async () => {
  const [c, p] = await Promise.all([ask("POST", `${BASE}/people`, START), ask("POST", `${BASE}/people`, FIRST_PAGE)]);
  return {
    counts: c,
    page: p,
    statements: c.statements.length + p.statements.length,
    counting: counting(c) + counting(p)
  };
};

test("T-kept-1 two identical People starts: the second runs zero counting statements and answers the same numbers", async () => {
  forgetKept(db);
  const one = await peopleStart(),
    two = await peopleStart();
  process.stderr.write(
    `T-COUNT people start (counts ask + first page): first ${one.statements} statements, ${one.counting} counting; second ${two.statements} statements, ${two.counting} counting\n`
  );
  assert.ok(one.counting >= 2, `the first start counts (total and views): ${one.counting}`);
  assert.equal(
    two.counting,
    0,
    `the second start runs no counting statement: ${JSON.stringify(two.counts.statements.concat(two.page.statements))}`
  );
  assert.equal(two.counts.answer.total, one.counts.answer.total);
  assert.deepEqual(two.counts.answer.views, one.counts.answer.views);
  assert.equal(two.page.answer.total, one.page.answer.total);
  assert.equal(two.page.answer.people.length, Math.min(50, one.page.answer.total), "the page itself is still read");
  assert.equal(one.counts.answer.total, SMALL.candidates + SMALL.resources);
});

test("T-kept-1 a filtered ask (words, a kind) is never kept: it counts every time", async () => {
  const body = { removed: "without", counts: true, limit: 0, kind: "consultant" };
  const a = await ask("POST", `${BASE}/people`, body),
    b = await ask("POST", `${BASE}/people`, body);
  assert.ok(counting(a) >= 1 && counting(b) >= 1, `${counting(a)} then ${counting(b)}`);
  assert.equal(a.answer.total, SMALL.resources);
});

test("T-kept-2 an import run that writes into the copy between two asks changes the next answer", async () => {
  const one = await peopleStart();
  assert.equal((await peopleStart()).counting, 0, "kept before the write");
  fake.addCandidate();
  const end = await fullRun(engine, "manual");
  assert.equal(end.state, "done");
  const three = await peopleStart();
  assert.ok(three.counting >= 2, "the new version is counted again");
  assert.equal(three.counts.answer.total, one.counts.answer.total + 1, "the new person is in the total");
  assert.equal(three.counts.answer.views.all, one.counts.answer.views.all + 1, "and in the view counts");
  assert.equal(three.page.answer.total, one.page.answer.total + 1);
});

test("T-kept-3 the copy's state: a second ask runs zero counting statements; an import run that writes is seen by the next ask", async () => {
  forgetKept(db);
  const one = await ask("GET", BASE),
    two = await ask("GET", BASE);
  const logo = r => r.statements.filter(isLogoCount).length;
  process.stderr.write(
    `T-COUNT copy state: first ${one.statements.length} statements, ${counting(one)} counting (+${logo(one)} logo count); second ${two.statements.length} statements, ${counting(two)} counting (+${logo(two)} logo count)\n`
  );
  assert.ok(counting(one) >= 1);
  assert.equal(counting(two), 0, JSON.stringify(two.statements));
  assert.deepEqual(two.answer.counts, one.answer.counts);
  assert.equal(two.answer.syncedAt, one.answer.syncedAt);
  fake.addCandidate();
  await fullRun(engine, "manual");
  const three = await ask("GET", BASE);
  assert.ok(counting(three) >= 1);
  assert.equal(three.answer.counts.candidate, one.answer.counts.candidate + 1);
  assert.ok(three.answer.syncedAt > one.answer.syncedAt, "the newer run is the one shown");
});

test("T-kept-3 a running run keeps nothing: each ask counts, the run is shown", async () => {
  await db.query(
    "insert into crm_sync_run (id, kind, started_by, state, cursor, progress) values ('kept-running', 'manual', 'test', 'running', '{}'::jsonb, '{}'::jsonb)"
  );
  try {
    const a = await ask("GET", BASE),
      b = await ask("GET", BASE);
    assert.ok(counting(a) >= 1 && counting(b) >= 1, `${counting(a)} then ${counting(b)}`);
    assert.equal(b.answer.run.id, "kept-running");
    const p = await peopleStart(),
      q = await peopleStart();
    assert.ok(p.counting >= 2 && q.counting >= 2, `${p.counting} then ${q.counting}`);
    /* a step of the run writes a person: the next ask sees it at once */
    await db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, name_search) values ('candidate:990001', 'candidate', '990001', 'Kept', 'Invented', 'kept invented')"
    );
    await db.query("update crm_sync_run set heartbeat_at = now() where id = 'kept-running'");
    assert.equal((await peopleStart()).counts.answer.total, q.counts.answer.total + 1);
  } finally {
    await db.query("delete from crm_person where id = 'candidate:990001'");
    await db.query(
      "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now() where id = 'kept-running'"
    );
  }
  const after = await ask("GET", BASE);
  assert.equal(after.answer.run, null);
  assert.equal((await ask("GET", BASE)).statements.filter(isCounting).length, 0, "kept again once the run ended");
});
