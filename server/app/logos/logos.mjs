/* The logos of the clients of the CRM copy: which client has a logo, kept as one small answer per web domain.

   Source of a logo: the company-logos connector of the settings through routes/v3/icon.mjs `iconOf`, given by the caller as `read(domain)`; this file reaches no
   network and imports nothing but node:crypto. A client's domain goes only to that connector.
   `read` answers a hit (a logo is found), null (none) or throws (failed).

   Kept answers: the app's existing key-value table app_state (routes/v3/state.mjs), one row per domain:
     key    "copy-logo.<domain>"   (a domain that is not a plain host name of at most 69 characters: "copy-logo.h<md5 of the domain>")
     value  { r: "found" | "none" | "failed", at: "YYYY-MM-DD" }
   No client name is in a key, a value or a log line. A found or none answer is asked again only 30 days after its day; a failed one at the
   next run; a failed new reading never replaces a logo already known. Each domain is asked once per run, 4 at a time at most.
   The table is made (create table if not exists, the text of state.mjs) only when a run starts; counts and marks only read, and answer
   "unknown" while the table does not exist. A run lives in memory (one per database object): a restart loses the run, never an answer. */

import { createHash } from "node:crypto";

export const PREFIX = "copy-logo.";
export const KEEP_DAYS = 30;
export const PARALLEL = 4;
const PLAIN = "^[a-z0-9][a-z0-9.-]{0,68}$";
const PLAIN_RE = new RegExp(PLAIN);
const LOG = "[crm-copy-logos]";
const DDL = `create table if not exists app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
)`;
/** The same key as keyOf, in SQL, for the column or value `d`. */
const KEY_SQL = d => `case when ${d} ~ '${PLAIN}' then '${PREFIX}' || ${d} else '${PREFIX}h' || md5(${d}) end`;

/** A line of the log: a code from a fixed list and numbers. Never a name, a domain or a text of a site. */
function log(code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`${LOG} ${code}${extra}`);
}

/** The domain of a client line as it is asked and kept (trimmed, lower case), or null when there is none. */
export function normDomain(v) {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s || null;
}
/** The key of a normalised domain in app_state. */
export const keyOf = domain =>
  PREFIX + (PLAIN_RE.test(domain) ? domain : `h${createHash("md5").update(domain).digest("hex")}`);

const tableExists = async db => (await db.query("select to_regclass('app_state') as t")).rows[0].t !== null;

/** { withDomain, found, none, unknown, noDomain }, counted over the clients not removed: found + none + unknown = withDomain; withDomain + noDomain = all of them. */
export async function readLogoCounts(db) {
  const has = await tableExists(db);
  const {
    rows: [r]
  } = await db.query(`select count(c.d) as with_domain, count(*) - count(c.d) as no_domain,
      ${has ? "count(*) filter (where s.value->>'r' = 'found')" : "0"} as found, ${has ? "count(*) filter (where s.value->>'r' = 'none')" : "0"} as none
    from (select nullif(lower(btrim(domain)), '') as d from crm_company where removed_at is null) c
    ${has ? `left join app_state s on s.key = ${KEY_SQL("c.d")}` : ""}`);
  return {
    withDomain: r.withDomain,
    found: r.found,
    none: r.none,
    unknown: r.withDomain - r.found - r.none,
    noDomain: r.noDomain
  };
}

/** The lines of a client list with `logo` added last: true (found), false (none), null (unknown, failed, never asked, or no domain). */
export async function markLogos(db, lines) {
  const domains = lines.map(l => normDomain(l.domain));
  const keys = [...new Set(domains.filter(Boolean).map(keyOf))];
  const answers = new Map();
  if (keys.length && (await tableExists(db))) {
    const { rows } = await db.query("select key, value->>'r' as r from app_state where key = any($1::text[])", [keys]);
    for (const r of rows) answers.set(r.key, r.r);
  }
  return lines.map((l, i) => {
    const a = domains[i] ? answers.get(keyOf(domains[i])) : null;
    return { ...l, logo: a === "found" ? true : a === "none" ? false : null };
  });
}

const dayOf = date => date.toISOString().slice(0, 10);
const ageDays = (fromDay, toDay) => Math.round((Date.parse(toDay) - Date.parse(fromDay)) / 86400000);

/** The domains of the clients not removed that must be asked now, each once: no kept answer, a failed one, or one of KEEP_DAYS days or more. And the kept answers by domain. */
async function domainsToAsk(db, today) {
  const { rows } = await db.query(
    "select distinct lower(btrim(domain)) as d from crm_company where removed_at is null and nullif(btrim(domain), '') is not null order by 1"
  );
  const have = new Map();
  if (await tableExists(db)) {
    for (const r of (
      await db.query("select key, value from app_state where left(key, $1) = $2", [PREFIX.length, PREFIX])
    ).rows)
      have.set(r.key, r.value);
  }
  const prior = new Map(rows.map(r => [r.d, have.get(keyOf(r.d)) ?? null]));
  const ask = rows
    .map(r => r.d)
    .filter(d => {
      const k = prior.get(d);
      if (!k || k.r === "failed" || typeof k.at !== "string") return true;
      return ageDays(k.at, today) >= KEEP_DAYS;
    });
  return { ask, prior };
}

const runs = new WeakMap(); // database object -> { state, total, asked, found, none, failed, stop, done }
const snapshot = run =>
  run
    ? {
        running: run.state === "running",
        state: run.state,
        total: run.total,
        asked: run.asked,
        found: run.found,
        none: run.none,
        failed: run.failed
      }
    : { running: false, state: null, total: 0, asked: 0, found: 0, none: 0, failed: 0 };

/** The run of this database object: { running, state: "running" | "done" | "stopped" | "failed" | null, total, asked, found, none, failed }. */
export const readingState = db => snapshot(runs.get(db));
/** Resolves when the run of this database object has ended (at once when there is none). Never rejects. */
export const whenDone = db => runs.get(db)?.done ?? Promise.resolve();
/** Asks the run to stop: no new domain is asked, the ones in flight end. */
export function stopReading(db) {
  const run = runs.get(db);
  if (!run || run.state !== "running") return { stopping: false };
  run.stop = true;
  log("stop-asked", { asked: run.asked, total: run.total });
  return { stopping: true };
}

async function put(db, domain, answer, day) {
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'copy-logos')
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [keyOf(domain), JSON.stringify({ r: answer, at: day })]
  );
}

async function work(db, run, queue, prior, read, day, parallel) {
  const worker = async () => {
    while (!run.stop) {
      const domain = queue.shift();
      if (domain === undefined) return;
      let answer;
      try {
        answer = (await read(domain)) ? "found" : "none";
      } catch {
        answer = "failed";
      } /* the reason is not kept: it can hold the site's own text */
      run.asked++;
      run[answer]++;
      const known = prior.get(domain);
      if (answer === "failed" && known && known.r !== "failed") continue; /* a logo already known stays */
      await put(db, domain, answer, day);
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, worker));
}

/** Starts a run in the background: { started, reason, running, total, asked }. reason: null | "no-reader" | "already-running" | "nothing-to-ask".
    `read` is the icon reader (a function of a domain); `now` the clock. */
export async function startReading(db, { read, now = () => new Date(), parallel = PARALLEL } = {}) {
  if (typeof read !== "function") {
    log("no-reader");
    return { started: false, reason: "no-reader", ...snapshot(null) };
  }
  const current = runs.get(db);
  if (current && current.state === "running")
    return { started: false, reason: "already-running", ...snapshot(current) };
  const run = { state: "running", total: 0, asked: 0, found: 0, none: 0, failed: 0, stop: false, done: null };
  runs.set(db, run); /* before the first wait: a second start sees it */
  let queue, prior;
  const day = dayOf(now());
  try {
    await db.query(DDL);
    ({ ask: queue, prior } = await domainsToAsk(db, day));
  } catch (e) {
    run.state = "failed";
    run.done = Promise.resolve();
    console.error(`${LOG} failed: ${e?.message ?? e}`);
    throw e;
  }
  if (!queue.length) {
    run.state = "done";
    run.done = Promise.resolve();
    log("nothing-to-ask");
    return { started: false, reason: "nothing-to-ask", ...snapshot(run) };
  }
  run.total = queue.length;
  log("start", { total: run.total });
  run.done = work(db, run, queue, prior, read, day, Math.max(1, parallel)).then(
    () => {
      run.state = queue.length ? "stopped" : "done";
      log(run.state, { total: run.total, asked: run.asked, found: run.found, none: run.none, failed: run.failed });
    },
    e => {
      run.state = "failed";
      run.stop = true;
      console.error(`${LOG} failed: ${e?.message ?? e}`);
    }
  );
  return { started: true, reason: null, ...snapshot(run) };
}

/** The reader of the app: `iconOf` of routes/v3/icon.mjs for a plain public host name; a name it refuses (a reserved ending, an address) is answered null with no call. */
export function iconReader({ iconOf, cleanHost }) {
  return async domain => {
    const host = cleanHost(domain);
    return host ? iconOf(host) : null;
  };
}

let override;
/** For the tests: a fake reader (a function), or null for "no reader given". Without a call the app's own reader is used. */
export function setLogoReader(read) {
  override = read;
}
/** The reader a route uses: the one set for a test, else `real`. */
export const logoReader = real => (override === undefined ? real : override);
