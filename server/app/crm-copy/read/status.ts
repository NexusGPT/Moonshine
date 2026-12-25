/* GET /api/v3/copy: what the copy holds; how it stands is copy-state.ts's to say. The counts are those of crm-copy/tests/_helpers.ts `copyCounts`, plus the removed people.
   The counts come from the kept counts (kept.ts): counted once per version of the copy. The version is read in the same statement as the
   running run, so a kept answer costs three small statements and no count. */

import { inUse } from "../in-use.ts";
import { emptied } from "../removed.ts";
import { NOT_OF_A_FILE, NOT_OF_THE_SAMPLE } from "../sources.ts";
import { LINE_FROM } from "./open-requests.ts";
import { OPEN_OPPORTUNITY_STATES } from "../../../../src/contracts/crm-connector.ts";
import { countsOf } from "../schema.ts";
import { VERSION_SQL, copyVersion, keptValue } from "./kept.ts";

import type { CopyState } from "../../../../src/contracts/setup.ts";
import type { Rows } from "../../db/database.ts";
import type { SyncRunRow } from "../schema.ts";

const COUNT_KEYS = [
  "candidate",
  "resource",
  "company",
  "contact",
  "opportunity",
  "positioning",
  "action",
  /* of the people, those of an imported file */
  "file",
  "removedPeople"
];

const counted = (db: import("../schema.ts").Queryable) =>
  countsOf(
    db,
    COUNT_KEYS,
    `select 'company' as object, count(*) as n from crm_company where removed_at is null
      union all select 'contact', count(*) from crm_contact where removed_at is null
      union all select 'opportunity', count(*) from crm_opportunity where removed_at is null
      union all select kind, count(*) from crm_person where removed_at is null group by kind
      union all select 'positioning', count(*) from crm_positioning where removed_at is null
      union all select 'action', count(*) from crm_action where removed_at is null
      union all select 'file', count(*) from crm_person where removed_at is null and not (${NOT_OF_A_FILE})
      union all select 'removedPeople', count(*) from crm_person where removed_at is not null and not ${emptied()} and ${NOT_OF_THE_SAMPLE}`
  );

/** What People, Clients and Home list of one CRM (BUILT_IN: of the built-in copy): its lines alone, not a file's nor the sample's. */
export async function linesOfCrm(
  db: import("../schema.ts").Queryable,
  connector: string
): Promise<NonNullable<CopyState["lines"]>> {
  const of = (raw: string) => `removed_at is null and ${raw} ->> 'connector' is not distinct from $1`;
  return keptValue(db, await copyVersion(db), `crm-lines ${connector}`, async () => {
    const {
      rows: [lines]
    }: Rows<NonNullable<CopyState["lines"]>> = await db.query(
      `select (select count(*)::int from crm_person where ${of("raw_list")}) as people,
         (select count(*)::int from crm_company where ${of("raw")}) as clients,
         (select count(*)::int ${LINE_FROM} where o.${of("o.raw")} and o.state = any($2::int[])) as requests`,
      [connector || null, OPEN_OPPORTUNITY_STATES]
    );
    return lines;
  });
}

/** Who the CRM no longer lists and is still in a need, a conversation or a sequence: the screens mark them. Nobody while it cannot
    be told. */
async function goneInUse(
  db: import("../schema.ts").Queryable,
  version: import("./kept.ts").Version
): Promise<string[]> {
  const gone = await keptValue(db, version, "gone-ids", async () => {
    const { rows }: Rows<{ id: string }> = await db.query(
      `select id from crm_person where removed_at is not null and not ${emptied()} order by id`
    );
    return rows.map(r => r.id);
  });
  if (!gone.length) return [];
  const used = await inUse(db).catch(() => null);
  return used ? gone.filter(id => used.people.has(id)) : [];
}

export async function readStatus(db: import("../schema.ts").Queryable) {
  /* one row always: the copy's version, and the running run's columns (all null when none runs) */
  const runNow: Promise<
    Rows<
      { copyVersion: string | null } & {
        [K in "id" | "kind" | "state" | "startedAt" | "heartbeatAt" | "progress"]: SyncRunRow[K] | null;
      }
    >
  > = db.query(`select ${VERSION_SQL} as copy_version, r.id, r.kind, r.state, r.started_at, r.heartbeat_at, r.progress
      from (select 1) one left join lateral (select id, kind, state, started_at, heartbeat_at, progress from crm_sync_run where state = 'running' limit 1) r on true`);
  const lastEnded: Promise<Rows<{ endedAt: string; state: SyncRunRow["state"] }>> = db.query(
    "select ended_at, state from crm_sync_run where state <> 'running' and ended_at is not null order by ended_at desc limit 1"
  );
  const [
    {
      rows: [run]
    },
    {
      rows: [ended]
    }
  ] = await Promise.all([runNow, lastEnded]);
  const running = run.id !== null && run.id !== undefined;
  const version = { version: run.copyVersion ?? null, running };
  const [kept, stillHere] = await Promise.all([
    keptValue(db, version, "status-counts", () => counted(db)),
    goneInUse(db, version)
  ]);
  const lastFailed = ended?.state === "failed" ? { endedAt: ended.endedAt, state: ended.state } : null;
  return {
    run: running
      ? {
          id: run.id,
          kind: run.kind,
          state: run.state,
          startedAt: run.startedAt,
          heartbeatAt: run.heartbeatAt,
          progress: run.progress
        }
      : null,
    lastFailed,
    counts: { ...kept },
    goneInUse: stillHere
  };
}
