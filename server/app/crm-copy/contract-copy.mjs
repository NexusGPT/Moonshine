/* The copy through the CRM contract (server/connectors/contracts/crm.mjs): the people, the clients and the open needs of the CRM
   connector the settings name, read a page at a time, written into the copy's own tables.

   createContractCopy({ db, connector, name, log, sleep }) -> { start, stop, tick, status, runLoop, idle }
     connector  a function answering the connector object (the registry's, with the key typed on Connections), or the object itself
     name       the connector's name in the settings: every line this copy writes carries it in its raw column (raw.connector)

   WHAT A RUN DOES
     order     people (listPeople), clients (listClients), needs (listNeeds with state "open"); each a page at a time, the cursor is the
               connector's own `next`, given back as `after`. Then the end.
     lines     people -> crm_person (kind "candidate", id "candidate:<id>"), clients -> crm_company, needs -> crm_opportunity (state 5,
               the copy's code of an open request), in the shapes the People page and the client page read. Only the fields of the
               contract's shapes are stored: no gender, no birth date, no age, whatever a connector answers.
     one line  `insert ... on conflict do update`: a second copy of the same CRM changes only the times.
     removed   a line of this connector the CRM no longer lists gets removed_at, never deleted, and only when its whole list was read
               in this run with no failed page; a line that comes back gets removed_at emptied. Lines of another connector are never
               marked. The sample the start seeds is the sample connector's own lines (raw.connector "sample", scripts/seed-sample.mjs):
               a copy over the sample connector finds them as its lines; the first whole list of another CRM marks the sample's
               invented lines of that object removed (and, with the clients, the sample contacts of those clients). No line is deleted.
     failed    a page that throws, or answers outside the contract's shape, counts 1 failed for its object and ends that list (its next
               cursor is unknown); a line outside the person, client or need shape counts 1 failed. The run goes on with the next
               object. A run that read nothing and had a failed page ends "failed" with a plain reason; it never loops on a page.
     progress  crm_sync_run.progress = { engine: "connector", connector, objects: { people, clients, needs: { read, written, failed,
               pagesFailed, removed } }, error?, reason? }; cursor = { object, after, pages }.
     steps     one step = one page: its lines, the cursor and the progress are written in ONE transaction, so a stop or a crash never
               loses or repeats a page. start resumes a stopped run at its cursor; tick resumes a run whose heartbeat is old.
     logs      the object, counts and a code (log.mjs). Never a name, an e-mail, a phone or a text of the CRM. */

import { randomUUID } from "node:crypto";
import { person as personShape, client as clientShape, need as needShape } from "../../connectors/contracts/crm.mjs";
import { ensureCrmCopy } from "./schema.mjs";
import { makeLog, consoleLog } from "./log.mjs";
import { plain } from "./common.mjs";
import { searchSql } from "./upsert.mjs";

export const STALE_HEARTBEAT_SECONDS = 60;
export const OPEN_STATE = 5;
export const OBJECTS = ["people", "clients", "needs"];
export const SAMPLE_CONNECTOR = "sample"; /* the sample CRM connector's name in the settings (connectors/crm/sample) */

/** Each object: the connector's function, its input, the table, its key and the raw column that names the connector. */
export const LISTS = {
  people: { fn: "listPeople", args: {}, table: "crm_person", key: "id", raw: "raw_list" },
  clients: { fn: "listClients", args: {}, table: "crm_company", key: "crm_id", raw: "raw" },
  needs: { fn: "listNeeds", args: { state: "open" }, table: "crm_opportunity", key: "crm_id", raw: "raw" }
};

const text = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const hostOf = site => {
  try {
    return site ? new URL(/^[a-z]+:\/\//i.test(site) ? site : `https://${site}`).hostname : null;
  } catch {
    return null;
  }
};

/** A person of the contract as a row of crm_person: only the contract's fields. */
export function personRow(p, connector) {
  const words = p.name.trim().split(/\s+/);
  const first = words.length > 1 ? words.slice(0, -1).join(" ") : words[0],
    last = words.length > 1 ? words[words.length - 1] : null;
  return {
    id: `candidate:${p.id}`,
    kind: "candidate",
    crm_id: p.id,
    first_name: first,
    last_name: last,
    title: text(p.headline),
    town: text(p.location),
    emails: p.email ? [p.email] : [],
    skills: p.skills.length ? p.skills.join(", ") : null,
    tools: [],
    raw_list: { connector, name: p.name, positions: p.positions, history: p.history },
    name_search: plain(p.name)
  };
}
/** A client of the contract as a row of crm_company (state 1: a client). */
export function clientRow(c, connector) {
  const domain = hostOf(text(c.site));
  return {
    crm_id: c.id,
    name: c.name,
    state: 1,
    website: text(c.site),
    domain,
    domain_source: domain ? "website" : null,
    raw: { connector, own: c.own },
    name_search: plain(c.name)
  };
}
/** An open need of the contract as a row of crm_opportunity. */
export function needRow(n, connector) {
  return {
    crm_id: n.id,
    title: n.title,
    state: OPEN_STATE,
    company_id: n.client ? n.client.id : null,
    description: text(n.description),
    crm_created_at: n.openedOn ? `${n.openedOn}T00:00:00Z` : null,
    raw: { connector, owner: n.owner, client: n.client ? n.client.name : null }
  };
}
const ROW = { people: personRow, clients: clientRow, needs: needRow };
/* a field outside the shape (a gender, a birth date, an age) is dropped, never stored */
const LINE = { people: personShape.strip(), clients: clientShape.strip(), needs: needShape.strip() };

/** Every line of one object of a connector, read page after page and checked as a run checks them: the rows a run writes.
    A page that throws ends the read with that error; a line outside the shape is left out. */
export async function linesOf(c, object, name) {
  const L = LISTS[object],
    rows = [];
  let after = null;
  do {
    const page = await c[L.fn]({ ...L.args, ...(after ? { after } : {}) });
    for (const item of page.items) {
      const ok = LINE[object].safeParse(item);
      if (ok.success) rows.push(ROW[object](ok.data, name));
    }
    after = typeof page.next === "string" && page.next ? page.next : null;
  } while (after);
  return rows;
}

/** The columns each object writes (beside its key, synced_at and removed_at). */
const COLS = {
  people: {
    insertOnly: ["id", "kind", "crm_id"],
    cols: ["first_name", "last_name", "title", "town", "emails", "skills", "tools", "raw_list", "name_search"]
  },
  clients: {
    insertOnly: ["crm_id"],
    cols: ["name", "state", "website", "domain", "domain_source", "raw", "name_search"]
  },
  needs: { insertOnly: ["crm_id"], cols: ["title", "state", "company_id", "description", "crm_created_at", "raw"] }
};
const q = c => `"${c}"`;
const personSearch = s =>
  searchSql({
    first: `${s}.first_name`,
    last: `${s}.last_name`,
    title: `${s}.title`,
    skills: `${s}.skills`,
    tools: `${s}.tools`,
    town: `${s}.town`,
    summary: "null"
  });

/** insert ... on conflict (key) do update: one statement a page; the rows travel as one json parameter. */
export function upsertSql(object) {
  const L = LISTS[object],
    { insertOnly, cols } = COLS[object],
    all = [...insertOnly, ...cols],
    search = object === "people";
  const ins = [...all.map(q), "synced_at", ...(search ? ["search"] : [])].join(", ");
  const sel = [...all.map(c => `x.${q(c)}`), "now()", ...(search ? [personSearch("x")] : [])].join(", ");
  const upd = [
    ...cols.map(c => `${q(c)} = excluded.${q(c)}`),
    "synced_at = now()",
    "removed_at = null",
    ...(search ? [`search = ${personSearch("excluded")}`] : [])
  ].join(", ");
  return `insert into ${L.table} (${ins}) select ${sel} from jsonb_populate_recordset(null::${L.table}, $1::jsonb) x on conflict (${q(L.key)}) do update set ${upd}`;
}

const firstCursor = () => ({ object: OBJECTS[0], after: null, pages: 0 });
const firstProgress = connector => ({
  engine: "connector",
  connector,
  objects: Object.fromEntries(OBJECTS.map(o => [o, { read: 0, written: 0, failed: 0, pagesFailed: 0, removed: 0 }]))
});
const codeOfError = e => (e && typeof e.code === "string" && /^[a-z-]{2,30}$/.test(e.code) ? e.code : "internal");
/** The plain reason of a run that read nothing. */
const REASON = {
  "not-found": "the CRM answered that a list is not there",
  refused: "the CRM refused the key",
  unavailable: "the CRM did not answer",
  invalid: "the CRM's answer was not in the contract's shape",
  internal: "the CRM connector failed",
  "not-wired": "no CRM connector is loaded"
};

export function createContractCopy({ db, connector, name, log: sink = consoleLog } = {}) {
  const lg = makeLog(sink);
  const getConnector = typeof connector === "function" ? connector : async () => connector;
  const active = new Map(); /* run id -> { stop, done } of a loop of THIS process */

  async function loadRun(id) {
    const { rows } = await db.query(
      "select id, kind, state, started_at, cursor, progress from crm_sync_run where id = $1",
      [id]
    );
    return rows[0] ?? null;
  }
  async function save(tx, id, cursor, progress) {
    const r = await tx.query(
      "update crm_sync_run set cursor = $2::jsonb, progress = $3::jsonb, heartbeat_at = now() where id = $1 and state = 'running'",
      [id, JSON.stringify(cursor), JSON.stringify(progress)]
    );
    return r.rowCount > 0;
  }
  async function finish(id, state, progress) {
    const r = await db.query(
      "update crm_sync_run set state = $2, ended_at = now(), heartbeat_at = now(), progress = $3::jsonb where id = $1 and state = 'running'",
      [id, state, JSON.stringify(progress)]
    );
    if (r.rowCount)
      lg(
        "run",
        state === "done" ? "run-done" : state === "failed" ? "run-failed" : "run-stopped",
        Object.fromEntries(OBJECTS.map(o => [o, progress.objects[o].read]))
      );
  }

  /** Reads one page of the cursor's object. Answers { items } or { code }. */
  async function readPage(c, object, after) {
    const L = LISTS[object];
    try {
      const answer = await c[L.fn]({ ...L.args, ...(after ? { after } : {}) });
      const page = answer && typeof answer === "object" && Array.isArray(answer.items) ? answer : null;
      if (!page) return { code: "invalid" };
      return { items: page.items, next: typeof page.next === "string" && page.next ? page.next : null };
    } catch (e) {
      return { code: codeOfError(e) };
    }
  }

  /** Marks removed the lines of this connector the list no longer holds (its whole list was read in this run). */
  async function markRemoved(tx, object, runId) {
    const L = LISTS[object];
    const r = await tx.query(
      `update ${L.table} set removed_at = now() where removed_at is null and ${L.raw} ->> 'connector' = $2
      and synced_at < (select started_at from crm_sync_run where id = $1)${object === "people" ? " and kind = 'candidate'" : ""}`,
      [runId, name]
    );
    return r.rowCount;
  }

  /** Marks removed the invented lines of the sample connector the start seeded (raw.connector "sample") once another CRM's whole
      list of the object was read: the lists then show that CRM's lines only. With the clients go the sample contacts of those
      clients. Nothing is deleted: a later copy over the sample connector brings its lines back. */
  async function hideSample(tx, object) {
    const L = LISTS[object];
    if (object === "clients")
      await tx.query(
        `update crm_contact set removed_at = now() where removed_at is null and raw ->> 'sample' = 'true' and company_id in (select crm_id from crm_company where raw ->> 'connector' = $1)`,
        [SAMPLE_CONNECTOR]
      );
    await tx.query(
      `update ${L.table} set removed_at = now() where removed_at is null and ${L.raw} ->> 'connector' = $1`,
      [SAMPLE_CONNECTOR]
    );
  }

  /** One step: one page of the cursor's object, or the end. Answers { ended, state }. */
  async function step(id) {
    const run = await loadRun(id);
    if (!run) throw new Error("no such run");
    if (run.state !== "running") return { ended: true, state: run.state };
    const cursor =
      run.cursor && OBJECTS.includes(run.cursor.object)
        ? run.cursor
        : run.cursor && run.cursor.object === "end"
          ? run.cursor
          : firstCursor();
    const progress = run.progress && run.progress.engine === "connector" ? run.progress : firstProgress(name);
    if (cursor.object === "end") {
      const read = OBJECTS.reduce((n, o) => n + progress.objects[o].read, 0),
        failedPages = OBJECTS.reduce((n, o) => n + progress.objects[o].pagesFailed, 0);
      if (read === 0 && failedPages > 0) {
        const code = progress.lastCode || "internal";
        await finish(id, "failed", { ...progress, error: code, reason: REASON[code] || REASON.internal });
        return { ended: true, state: "failed" };
      }
      await finish(id, "done", progress);
      return { ended: true, state: "done" };
    }
    const object = cursor.object,
      p = progress.objects[object];
    const nextObject = () => ({ object: OBJECTS[OBJECTS.indexOf(object) + 1] ?? "end", after: null, pages: 0 });
    let c;
    try {
      c = await getConnector();
    } catch (e) {
      c = null;
    }
    const got =
      c && typeof c[LISTS[object].fn] === "function" ? await readPage(c, object, cursor.after) : { code: "not-wired" };
    if (got.code) {
      p.failed += 1;
      p.pagesFailed += 1;
      progress.lastCode = got.code;
      lg(object, "page-failed", { page: cursor.pages + 1 });
      lg(object, "list-incomplete", { read: p.read });
      await db.transaction(tx => save(tx, id, nextObject(), progress));
      return { ended: false, state: "running" };
    }
    const rows = [];
    for (const item of got.items) {
      const ok = LINE[object].safeParse(item);
      if (!ok.success) {
        p.failed += 1;
        lg(object, "row-refused", {});
        continue;
      }
      rows.push(ROW[object](ok.data, name));
    }
    p.read += got.items.length;
    const listDone = !got.next;
    let stillRunning = true;
    await db
      .transaction(async tx => {
        if (rows.length) {
          await tx.query(upsertSql(object), [JSON.stringify(rows)]);
          p.written += rows.length;
        }
        if (listDone) {
          if (p.pagesFailed === 0) {
            p.removed += await markRemoved(tx, object, id);
            if (name !== SAMPLE_CONNECTOR) await hideSample(tx, object);
          } else lg(object, "list-incomplete", { read: p.read });
        }
        stillRunning = await save(
          tx,
          id,
          listDone ? nextObject() : { object, after: got.next, pages: cursor.pages + 1 },
          progress
        );
        if (!stillRunning) throw new Superseded();
      })
      .catch(e => {
        if (!(e instanceof Superseded)) throw e;
      });
    if (!stillRunning) return { ended: true, state: "stopped" };
    if (listDone) lg(object, "list-read", { read: p.read, written: p.written, failed: p.failed, removed: p.removed });
    return { ended: false, state: "running" };
  }

  /** Calls the next step until the run ends or is stopped; `maxSteps` leaves a run half-way (a test's way). */
  async function runLoop(id, { maxSteps = Infinity } = {}) {
    if (active.has(id)) return active.get(id).done.then(() => ({ ended: false, state: "running", steps: 0 }));
    const rec = { stop: false };
    rec.done = new Promise(res => {
      rec.finish = res;
    });
    active.set(id, rec);
    let steps = 0;
    try {
      for (;;) {
        if (rec.stop) {
          const run = await loadRun(id);
          await db.query(
            "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now() where id = $1 and state = 'running'",
            [id]
          );
          if (run && run.state === "running") lg("run", "run-stopped");
          return { ended: true, state: "stopped", steps };
        }
        if (steps >= maxSteps) return { ended: false, state: "running", steps };
        let r;
        try {
          r = await step(id);
        } catch (e) {
          lg("run", "step-failed", {});
          const run = await loadRun(id).catch(() => null);
          const progress =
            run && run.progress && run.progress.engine === "connector" ? run.progress : firstProgress(name);
          await finish(id, "failed", {
            ...progress,
            error: "internal",
            reason: "the copy could not write its lines"
          }).catch(() => {});
          return { ended: true, state: "failed", steps };
        }
        steps++;
        if (r.ended) return { ended: true, state: r.state, steps };
      }
    } finally {
      active.delete(id);
      rec.finish();
    }
  }

  let lastLaunch = Promise.resolve();
  const launch = id => runLoop(id).catch(() => {});

  async function start({ kind = "manual", by = null, autorun = true } = {}) {
    if (!["first", "manual", "nightly"].includes(kind)) return { started: false, reason: "invalid" };
    await ensureCrmCopy(db);
    let id = null;
    try {
      const {
        rows: [live]
      } = await db.query("select id from crm_sync_run where state = 'running' limit 1");
      if (live) return { started: false, reason: "already-running" };
      const {
        rows: [last]
      } = await db.query("select id, state, progress from crm_sync_run order by started_at desc limit 1");
      if (
        last &&
        last.state === "stopped" &&
        last.progress &&
        last.progress.engine === "connector" &&
        last.progress.connector === name
      ) {
        const r = await db.query(
          "update crm_sync_run set state = 'running', ended_at = null, heartbeat_at = now() where id = $1 and state = 'stopped'",
          [last.id]
        );
        if (r.rowCount) {
          id = last.id;
          lg("run", "run-resumed");
        }
      }
      if (!id) {
        id = randomUUID();
        await db.query(
          "insert into crm_sync_run (id, kind, started_by, state, cursor, progress) values ($1, $2, $3, 'running', $4::jsonb, $5::jsonb)",
          [id, kind, by, JSON.stringify(firstCursor()), JSON.stringify(firstProgress(name))]
        );
        lg("run", "run-started");
      }
    } catch (e) {
      if (e && e.pgCode === "23505") return { started: false, reason: "already-running" };
      throw e;
    }
    if (autorun) lastLaunch = launch(id);
    return { started: true, id };
  }

  async function stop() {
    await ensureCrmCopy(db);
    const {
      rows: [run]
    } = await db.query("select id from crm_sync_run where state = 'running' limit 1");
    if (!run) return { stopped: false, reason: "not-running" };
    const rec = active.get(run.id);
    if (rec) {
      rec.stop = true;
      await rec.done;
    } else {
      await db.query(
        "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now() where id = $1 and state = 'running'",
        [run.id]
      );
      lg("run", "run-stopped");
    }
    return { stopped: true };
  }

  async function tick({ autorun = true } = {}) {
    await ensureCrmCopy(db);
    const {
      rows: [run]
    } = await db.query(
      `select id, heartbeat_at < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS}) as stale from crm_sync_run where state = 'running' limit 1`
    );
    if (!run || !run.stale || active.has(run.id)) return { resumed: null, started: null };
    await db.query("update crm_sync_run set heartbeat_at = now() where id = $1 and state = 'running'", [run.id]);
    lg("run", "stalled");
    lg("run", "run-resumed");
    if (autorun) lastLaunch = launch(run.id);
    return { resumed: run.id, started: null };
  }

  /** The running run, the last run that ended, and the lines of the copy not marked removed, per object. */
  async function status() {
    const cols = "id, kind, state, started_at, ended_at, heartbeat_at, progress";
    const [
      {
        rows: [run]
      },
      {
        rows: [last]
      },
      { rows: counted }
    ] = await Promise.all([
      db.query(`select ${cols} from crm_sync_run where state = 'running' limit 1`),
      db.query(`select ${cols} from crm_sync_run where state <> 'running' order by ended_at desc nulls last limit 1`),
      db.query(`select 'people' as object, count(*) as n from crm_person where removed_at is null
        union all select 'clients', count(*) from crm_company where removed_at is null
        union all select 'needs', count(*) from crm_opportunity where removed_at is null and state = ${OPEN_STATE}`)
    ]);
    const counts = Object.fromEntries(OBJECTS.map(o => [o, 0]));
    for (const r of counted) counts[r.object] = Number(r.n);
    return { run: run ?? null, last: last ?? null, counts };
  }

  const idle = () => lastLaunch;
  return { start, stop, tick, status, runLoop, step, idle };
}

class Superseded extends Error {}
