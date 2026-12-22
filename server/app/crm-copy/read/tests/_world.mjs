/* The world of the read tests: ONE scratch database holding the copy of a fake CRM of 25,000 invented people (the engine's own full run),
   plus a few planted lines. Every test file of a `node --test` run shares it (they are separate processes): the first one makes and fills
   it while the others wait on an advisory lock; the last one to leave drops it. Its name is app_crm_scratch_<pid of the test runner>,
   so it is a scratch database by the same rule as the engine's tests. Tests only READ it: every plant is made here, once.
   The file name starts with "_": not a test file. */

import pg from "pg";
import os from "node:os";
import { createDatabase } from "../../../db/index.mjs";
import { createFakeCrm } from "../../tests/fake-crm.mjs";
import { engineOf, fullRun } from "../../tests/_helpers.mjs";
import { ensureCrmCopy } from "../../schema.mjs";
import { createSyncEngine } from "../../run.mjs";
import { TEST_HOST } from "../../../db/test-server.mjs";

const HOST = TEST_HOST;
const LOCK = 726650077;
export const WORLD_SEED = 11;
/** The planted lines the tests look for (every value invented). */
export const WORLD = Object.freeze({
  removedPeople: ["candidate:11", "candidate:12", "resource:7"],
  twinName: "Twin Name Firm",
  twinIds: ["1", "2"],
  soloName: "Solo Name Firm",
  soloId: "3",
  removedClient: "5",
  relationshipActive: { "1": [1, 0], "2": [1, 1], "3": [3, 2], "4": [2, 0], "8": [1, 1], "900001": [30, 8] },
  bigClient: "900001",
  bigContacts: 50,
  bigNeeds: 30,
  bigProposals: 200,
  freeSoon: "resource:6",
  freeLater: "resource:8",
  freeNoDate: "resource:5",
  noteLong: 2600,
  noteBody: "planted history note",
  bulkPerson: "candidate:779",
  rawPerson: "candidate:780"
});

const adminUrl = `postgres://${HOST}/postgres`;
const worldName = () => {
  const name = `app_crm_scratch_${process.ppid}`;
  if (!/^app_crm_scratch_[0-9]+$/.test(name)) throw new Error("bad scratch name");
  return name;
};
/** @param {number} pid */
const alive = pid => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** @param {import("../../schema.mjs").Queryable} db */
async function plant(db) {
  await db.query("update crm_person set removed_at = now() where id = any($1::text[])", [WORLD.removedPeople]);
  /* requests of the last 12 months of a few clients, for the relationship level (state 1 = GO): N and F of each below; one old, one removed, one with no date, two on each side of the window */
  await db.query(`insert into crm_opportunity (crm_id, title, state, company_id, crm_created_at) values
    ('930001', 'rel 1', 0, '1', now() - interval '10 days'), ('930002', 'rel 2', 1, '2', now() - interval '20 days'),
    ('930003', 'rel 3', 1, '3', now() - interval '30 days'), ('930004', 'rel 4', 1, '3', now() - interval '40 days'), ('930005', 'rel 5', 5, '3', now() - interval '50 days'),
    ('930006', 'rel 6', 0, '4', now() - interval '60 days'), ('930007', 'rel 7', 2, '4', now() - interval '70 days'),
    ('930008', 'old go', 1, '6', now() - interval '400 days'), ('930009', 'removed go', 1, '7', now() - interval '5 days'),
    ('930010', 'edge in', 1, '8', now() - interval '364 days'), ('930011', 'edge out', 1, '9', now() - interval '367 days'), ('930012', 'no date', 1, '10', null)`);
  await db.query("update crm_opportunity set removed_at = now() where crm_id = '930009'");
  /* two clients with one name, one client with a name of its own, one removed client */
  await db.query("update crm_company set name = $1, name_search = lower($1) where crm_id = any($2::text[])", [
    WORLD.twinName,
    WORLD.twinIds
  ]);
  await db.query("update crm_company set name = $1, name_search = lower($1) where crm_id = $2", [
    WORLD.soloName,
    WORLD.soloId
  ]);
  await db.query(
    "update crm_company set removed_at = now(), name = 'Removed Planted Firm', name_search = 'removed planted firm' where crm_id = $1",
    [WORLD.removedClient]
  );
  /* a big client: 50 contacts (one removed), 30 needs, 200 proposals, actions about it */
  const c = WORLD.bigClient;
  await db.query(
    `insert into crm_company (crm_id, name, state, town, expertise_area, name_search, domain, domain_source, main_manager_id, crm_created_at, parent_company_id)
    values ($1, 'Big Planted Firm', 1, 'Fakeville', 'Sector 1', 'big planted firm', 'big-planted.invalid', 'website', '5', now() - interval '400 days', '1')`,
    [c]
  );
  await db.query(
    `insert into crm_contact (crm_id, company_id, first_name, last_name, role, department, email, phone, state, town, crm_created_at)
    select 900000 + g, $1, 'Contact' || g, 'Planted', 'Buyer', case when g % 3 = 0 then '' else 'Team ' || (g % 3) end, 'c' || g || '@big-planted.invalid', '+99400' || g, 1, 'Fakeville', now() - interval '300 days'
    from generate_series(1, $2::int) g`,
    [c, WORLD.bigContacts]
  );
  await db.query("update crm_contact set removed_at = now() where crm_id = '900050'");
  await db.query(
    `insert into crm_opportunity (crm_id, reference, title, state, company_id, contact_id, main_manager_id, place, start_date, end_date, answer_date, closing_date, crm_created_at)
    select 900000 + g, 'BIG-' || g, 'Planted need ' || g, (array[0, 5, 1, 2])[1 + g % 4], $1, (900000 + 1 + g % 49)::text, '6', 'Fakeville', '2027-01-10', '2027-06-30', '2026-12-20', '2027-01-02', now() - (g || ' days')::interval
    from generate_series(1, $2::int) g`,
    [c, WORLD.bigNeeds]
  );
  await db.query(
    `insert into crm_positioning (crm_id, person_id, opportunity_id, state, state_reason, start_date, end_date, comments, created_by, crm_created_at, crm_updated_at)
    select 900000 + g, 'candidate:' || (1000 + g), (900000 + 1 + g % 30)::text, g % 6, case when g % 6 = 1 then (case g % 12 when 1 then '2' when 7 then 'Budget freeze (invented)' else '3' end) when g % 6 = 5 then (case g % 12 when 5 then 'No interest' else '9' end) end, '2026-11-01', case when g % 6 = 2 then '2027-03-31'::date else '2026-12-31'::date end,
      case when g = 1 then repeat('c', 900) else 'planted comment ' || g end, '3', now() - (g || ' hours')::interval, now() - (g || ' minutes')::interval
    from generate_series(1, $1::int) g`,
    [WORLD.bigProposals]
  );
  await db.query(
    `insert into crm_action (crm_id, type_of, about_kind, about_id, company_id, body, action_date, created_by, crm_created_at)
    select 900000 + g, case when g % 2 = 0 then 13 else 64 end, case when g % 2 = 0 then 'company' else 'contact' end, case when g % 2 = 0 then $1 else (900001 + g % 49)::text end, $1, 'planted note ' || g, now() - (g || ' hours')::interval, '4', now()
    from generate_series(1, 130) g`,
    [c]
  );
  /* twenty actions about the requests of the big client: they name no client (the real CRM fills the client only for an action about a contact), and one about a request of another client */
  await db.query(`insert into crm_action (crm_id, type_of, about_kind, about_id, company_id, body, action_date, created_by, crm_created_at)
    select 940000 + g, 50, 'opportunity', (900001 + g % 30)::text, null, 'planted request note ' || g, now() - ((g + 200) || ' hours')::interval, '4', now() from generate_series(1, 20) g`);
  await db.query(`insert into crm_action (crm_id, type_of, about_kind, about_id, company_id, body, action_date, crm_created_at) values
    ('940100', 50, 'opportunity', '930001', null, 'a note about a request of another client', now(), now())`);
  /* the engine fills the client of an action about a request after the lists are read; here some lines are as before that step (or as a copy of an older import) */
  await db.query(
    "update crm_action set company_id = null where about_kind = 'opportunity' and crm_id::int < 900000 and crm_id::int % 7 = 0"
  );
  /* the history of one person: a note, a long note, a proposal */
  await db.query(
    `insert into crm_action (crm_id, type_of, about_kind, about_id, body, action_date, created_by, crm_created_at) values
    ('910001', 12, 'candidate', '777', $1, now() - interval '1 hour', '3', now()), ('910002', 13, 'candidate', '777', repeat('n', $2::int), now() - interval '2 hours', null, now()),
    ('910003', 13, 'candidate', '778', 'a note of another person', now(), '3', now())`,
    [WORLD.noteBody, WORLD.noteLong]
  );
  await db.query(`insert into crm_positioning (crm_id, person_id, opportunity_id, state, state_reason, created_by, crm_created_at, crm_updated_at) values
    ('910001', 'candidate:777', '5', 1, '3', '3', now() - interval '30 minutes', now()), ('910002', 'candidate:778', '5', 2, null, '3', now(), now())`);
  /* one person with 120 actions (the history stops at 100); one person whose stored records carry the three fields that are never shown */
  await db.query(`insert into crm_action (crm_id, type_of, about_kind, about_id, body, action_date, crm_created_at)
    select 920000 + g, 13, 'candidate', '779', 'bulk note ' || g, now() - (g || ' minutes')::interval, now() from generate_series(1, 120) g`);
  await db.query(
    `update crm_person set raw_list = raw_list || $1::jsonb, raw_information = coalesce(raw_information, '{}'::jsonb) || $1::jsonb, raw_technical = coalesce(raw_technical, '{}'::jsonb) || $1::jsonb where id = 'candidate:780'`,
    [JSON.stringify({ dateOfBirth: "1888-01-01", civility: 1, thumbnail: "https://invented.invalid/pic/planted.png" })]
  );
  /* availability of three consultants: in 10 days, in 100 days, no date */
  await db.query("update crm_person set real_availability = to_char(current_date + 10, 'YYYY-MM-DD') where id = $1", [
    WORLD.freeSoon
  ]);
  await db.query("update crm_person set real_availability = to_char(current_date + 100, 'YYYY-MM-DD') where id = $1", [
    WORLD.freeLater
  ]);
  await db.query(
    "update crm_person set availability = 'when the project ends', real_availability = null where id = $1",
    [WORLD.freeNoDate]
  );
  /* runs: one failed after the last done run, one running */
  await db.query(`insert into crm_sync_run (id, kind, started_by, started_at, ended_at, state, progress, heartbeat_at)
    values ('zz-failed', 'manual', 'test', now() + interval '1 second', now() + interval '2 seconds', 'failed', '{}', now())`);
  await db.query(`insert into crm_sync_run (id, kind, started_by, started_at, state, progress, heartbeat_at)
    values ('zz-running', 'manual', 'test', now() + interval '3 seconds', 'running', '{"candidate":{"total":5,"read":2}}', now() + interval '4 seconds')`);
  await db.query("analyze");
}

/** @param {string} name */
async function build(name) {
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  const db = createDatabase({ connectionString: `postgres://${HOST}/${name}`, applicationName: "crm-copy-read-test" });
  await ensureCrmCopy(db);
  const fake = createFakeCrm({ seed: WORLD_SEED });
  const end = await fullRun(engineOf(createSyncEngine, db, fake), "first");
  if (end.state !== "done") throw new Error(`the world's full run ended ${end.state}`);
  await db.query("create table zz_world_users (pid integer primary key)");
  await db.query("create table zz_world_ready (at timestamptz not null default now())");
  await plant(db);
  await db.query("insert into zz_world_ready default values");
  return db;
}

/** @param {import("../../schema.mjs").Queryable} db */
async function livingUsers(db) {
  /** @type {import("../../../db/database.mjs").Rows<{ pid: number }>} */
  const { rows } = await db.query("select pid from zz_world_users");
  return rows.filter(u => alive(u.pid));
}

/** Enter the world: { db, name, leave() }. The first caller builds it; the others wait and use it. */
export async function enterWorld() {
  const name = worldName();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query("select pg_advisory_lock($1)", [LOCK]);
    /** @type {import("../../schema.mjs").Database | null} */
    let db = null;
    const { rows } = await admin.query("select 1 from pg_database where datname = $1", [name]);
    if (rows.length) {
      db = createDatabase({ connectionString: `postgres://${HOST}/${name}`, applicationName: "crm-copy-read-test" });
      const ready = await db.query("select to_regclass('zz_world_ready') as t");
      const users = ready.rows[0].t ? await livingUsers(db) : [];
      if (!ready.rows[0].t || !(await db.query("select 1 from zz_world_ready")).rows.length) {
        if (users.length === 0) {
          await db.close();
          await admin.query(`drop database ${name} with (force)`);
          db = null;
        } /* a half-made world nobody uses */
      }
    }
    if (!db) db = await build(name);
    await db.query("insert into zz_world_users (pid) values ($1) on conflict do nothing", [process.pid]);
    await admin.query("select pg_advisory_unlock($1)", [LOCK]);
    return {
      db,
      name,
      async leave() {
        const a = new pg.Client({ connectionString: adminUrl });
        await a.connect();
        try {
          await a.query("select pg_advisory_lock($1)", [LOCK]);
          await db.query("delete from zz_world_users where pid = $1", [process.pid]);
          const left = await livingUsers(db);
          await db.close();
          if (left.length === 0) await a.query(`drop database if exists ${name} with (force)`);
          await a.query("select pg_advisory_unlock($1)", [LOCK]);
        } finally {
          await a.end();
        }
      }
    };
  } finally {
    await admin.end();
  }
}

export const load = () => os.loadavg()[0];
