/* The similar search: people like one to five seeds, by the similar() of the people-search connector of the settings
   (server/app/found/people-connector.mjs, the one door). A connector without similar() answers available false.

   POST /api/v3/similar/estimate  { seeds, max }
        200 { likely, ceiling, available, reason?, label, limits: { seedsMax, maxProfiles } }: before any call.
   POST /api/v3/similar/run  { need, seeds: [{ id }] (1 to SEEDS_MAX ids of the connector), max (1 to MAX_PROFILES), exclude?: [id] }
        200 { available: false, reason } when the connector has no similar(): no call, nothing kept.
        200 { runId, need, status: "running", available: true, progress: { calls, answered, credits, kept }, people: [], from: 0 }: the run goes on in this
        server process; the screen reads it with GET.
   GET  /api/v3/similar/run/:id?from=N&count=M
        200 { runId, need, status: running|done|failed, available: true, progress, people (from place N, at most M, default and most 1,000),
        from, total, dropped: { rule, known }, rules: { daysBetweenContacts, contactOwnClientsPeople, from }, notApplied: [{ rule, value, line }],
        error? }. A read makes no call. calls: the similar() calls asked; answered: those the connector answered; credits: answered x the
        connector's cost({ action: "similar" }). The run keeps at most max people and asks no seed once max is kept; a connector that
        answers not-connected ends the run (failed, its sentence) with no later seed asked.
   A refused input: 400 invalid with the field (seeds, max, need, exclude).

   The rules of contact come from the team-rules reader, contactRules({ db }) of server/app/rules/contact-rules.mjs (the team's rules,
   else the settings' first values). A person the connector answers is dropped when (1) the app holds a person with the same profile
   address who had a message in the last daysBetweenContacts days, (2) contactOwnClientsPeople is false and their current employer is a
   client of the app, (3) a rule of contact (firm or team) names an app person with that address or a client of that name, (4) an app
   person with that address closed a conversation as refused in the last SAID_NO_MONTHS months, (5) a CRM person with that address is
   marked do not contact (CRM's own link, else the link kept from their files: crm-copy/person-linkedin.mjs).
   Kept like a people search: table app_state, run document RUN_PREFIX + runId, the people in documents RUN_PREFIX + runId + ".p<k>" of at
   most DOC_MAX characters each. No route of this file reads a setting of an outside service.
   Who may call: a signed-in person of the app's group. Log: counts, codes and the run id only; never a name or an address. */

import { randomUUID } from "node:crypto";
import { resolveCaller } from "../../identity/caller.mjs";
import { SAID_NO_MONTHS } from "../../usecases/outreach/constants.mjs";
import { contactRules as teamRules } from "../../rules/contact-rules.mjs";
import { chunks } from "./people-run.mjs";
import { connectorOf } from "./people-search.mjs";
import { personOf, failOf, costOf } from "../../found/people-connector.mjs";
import { handleOfValue } from "../../found/identity.mjs";
/* The similar run writes the store in its own background work, after its POST answered: its misses are in the server log only. */
import { afterPage, storeBudget } from "../../found/hooks.mjs";
import { matchLinkSql } from "../../crm-copy/person-linkedin.mjs"; /* the contact rule only (a refusal): a CRM person's link kept from their files */
/* The older tool's switch, for server/app/logos/logo-find.mjs only (no route here calls it). */
export { availability, neverLeft } from "../../similar/live-switch.mjs";

export const RUN_PREFIX = "@server/similar-run.";
export const SEEDS_MAX = 5;
export const MAX_PROFILES = 500;
/** A running run's document is written again at most this often while it runs (its heartbeat). */
export const PROGRESS_MS = 2000;
/** A run still "running" with no heartbeat for this long was cut by a server stop: it is answered as failed. */
export const STALE_MS = 10 * 60 * 1000;
export const STOPPED_BY_SERVER = "The similar search stopped when the server stopped, before its end. Start it again.";
export const NO_SIMILAR = "The people search of this app does not offer a similar search.";
/** The rule of contact this search does not apply: it does not know which open needs a found person is already in. */
export const OPEN_NEEDS_NOT_APPLIED = "Max open needs per person is not applied here: a person may already be in other open needs.";
const READ_MAX = 1000;
const ID_RE = /^[a-z0-9-]{8,64}$/;
const NEED_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const LOG = "[app:v3-similar]";

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}
const idList = (ctx, v, field, most) => {
  if (!Array.isArray(v) || v.length > most || v.some((x) => typeof x !== "string" || !x.trim() || x.length > 300)) return null;
  return [...new Set(v.map((x) => x.trim()))];
};
function seedsOf(ctx, b) {
  const ids = Array.isArray(b.seeds) ? b.seeds.map((s) => (s && typeof s === "object" ? s.id : null)) : null;
  const out = ids && ids.length ? idList(ctx, ids, "seeds", SEEDS_MAX) : null;
  if (!out) ctx.fail("invalid", `give 1 to ${SEEDS_MAX} seeds, each { id } of a person found by the people search`, "seeds");
  return out;
}
function maxOf(ctx, b) {
  if (!Number.isInteger(b.max) || b.max < 1 || b.max > MAX_PROFILES) ctx.fail("invalid", `max must be a whole number from 1 to ${MAX_PROFILES}`, "max");
  return b.max;
}

/* ---- the rules of contact ---- */
/* The one comparison of a person and an address: their LinkedIn handles, lower case (found/link.mjs cuts the CRM's out of ALLOWED_SQL). */
const HANDLE_SQL = (col) => `lower(substring(${col} from 'linkedin\\.com/in/([^/?#]+)'))`;
/* $1 the person's LinkedIn handle (lower case) or null, $2 their current employers (lower case), $3 the start of the
   said-no window, $4 the start of the days-between-contacts window, $5 true when the people of the app's clients may be contacted. */
export const ALLOWED_SQL = (crm, state = false) => `select exists (select 1 from person p join thread t on t.person_id = p.id join message m on m.thread_id = t.id
           where $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text and m.at >= $4::timestamptz) as recent,
  (not $5::boolean and exists (select 1 from client c where lower(btrim(c.name)) = any($2::text[]))) as ownclient,
  exists (select 1 from rule_of_contact r join person p on p.id = r.target->>'personId'
           where r.target->>'kind' = 'person' and $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text) as personrule,
  exists (select 1 from rule_of_contact r join client c on c.id = r.target->>'clientId'
           where r.target->>'kind' = 'client' and lower(btrim(c.name)) = any($2::text[])) as clientrule,
  exists (select 1 from person p join thread t on t.person_id = p.id
           where $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text and t.status = 'refused'
             and exists (select 1 from message m where m.thread_id = t.id and m.at >= $3::timestamptz)) as saidno,
  ${crm ? `exists (select 1 from crm_person b where $1::text is not null and b.do_not_contact and ${HANDLE_SQL(state ? matchLinkSql("b.linkedin_url", "b.id") : "b.linkedin_url")} = $1::text)` : "false"} as crmdnc`;

/** { allowed(person), rules } for one run: allowed is true when no rule of contact refuses the person. Throws on a database failure. */
export async function contactRules(db, now) {
  const r = await teamRules({ db });
  const { rows } = await db.query("select to_regclass('crm_person') is not null as crm, to_regclass('app_state') is not null as state");
  const sql = ALLOWED_SQL(rows[0] && rows[0].crm === true, rows[0] && rows[0].state === true);
  const saidNo = new Date(now.getTime()); saidNo.setUTCMonth(saidNo.getUTCMonth() - SAID_NO_MONTHS);
  const recent = new Date(now.getTime() - r.daysBetweenContacts * 86400000);
  const rules = { daysBetweenContacts: r.daysBetweenContacts, contactOwnClientsPeople: r.contactOwnClientsPeople, from: r.from };
  const notApplied = [{ rule: "maxOpenNeedsPerPerson", value: r.maxOpenNeedsPerPerson ?? null, line: OPEN_NEEDS_NOT_APPLIED }];
  const allowed = async (person) => {
    const url = handleOfValue(person.url);
    const employers = [...new Set((person.experience || []).filter((e) => e && e.current && typeof e.company === "string" && e.company.trim()).map((e) => e.company.trim().toLowerCase()))];
    const x = (await db.query(sql, [url, employers, saidNo.toISOString(), recent.toISOString(), r.contactOwnClientsPeople === true])).rows[0] || {};
    return !(x.recent || x.ownclient || x.personrule || x.clientrule || x.saidno || x.crmdnc);
  };
  return { allowed, rules, notApplied };
}

/* ---- the run documents ---- */
async function loadRun(db, id) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  const { rows } = await db.query("select value from app_state where key = $1", [RUN_PREFIX + id]);
  return rows[0] ? rows[0].value : null;
}
const put = (db, key, value) => db.query(`insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`, [key, JSON.stringify(value), "similar-run"]);
const saveRun = (db, id, run) => put(db, RUN_PREFIX + id, run);
async function savePeople(db, id, run, people) {
  run.docs = [];
  for (const part of chunks(people)) { const k = run.docs.length; await put(db, `${RUN_PREFIX}${id}.p${k}`, { people: part }); run.docs.push({ k, n: part.length }); }
}
async function readPeople(db, id, run, from, count) {
  const out = []; let at = 0;
  for (const d of run.docs || []) {
    if (out.length >= count) break;
    const end = at + d.n;
    if (end > from) {
      const { rows } = await db.query("select value from app_state where key = $1", [`${RUN_PREFIX}${id}.p${d.k}`]);
      const ps = rows[0] && rows[0].value && Array.isArray(rows[0].value.people) ? rows[0].value.people : [];
      out.push(...ps.slice(Math.max(0, from - at), Math.max(0, from - at) + (count - out.length)));
    }
    at = end;
  }
  return out;
}

/** The runs this process is running: runId -> promise (settled when the run's documents are written). */
const pending = new Map();
/** The promise of a run started by this process (settled when its last document is written), or a settled one. */
export const whenDone = (id) => pending.get(id) || Promise.resolve();

/** Asks similar() of each seed, keeps the people the rules of contact allow, up to max. Never throws: a failure is written as "failed". */
async function work(db, id, run, pc) {
  let last = Date.now();
  const beat = async () => { const t = Date.now(); if (t - last < PROGRESS_MS) return; last = t; run.at = new Date(t).toISOString(); await saveRun(db, id, run); };
  try {
    const { allowed, rules, notApplied } = await contactRules(db, new Date());
    run.rules = rules; run.notApplied = notApplied;
    const seen = new Set([...run.seeds, ...run.exclude]), kept = [];
    const price = await costOf(pc, "similar").catch(() => ({ amount: null }));
    for (const seed of run.seeds) {
      if (kept.length >= run.max) break;
      await beat();
      let r;
      try { run.progress.calls++; r = await pc.connector.similar({ id: seed }); } catch (err) {
        run.seedsFailed++; console.error(`${LOG} run=${id} a seed answered ${failOf(err).code}`);
        /* not connected: no later seed can be answered, so none is asked */
        if (err && err.name === "ConnectorError" && err.code === "not-connected") { run.error = failOf(err).message; break; }
        continue;
      }
      /* a credit is counted only for a call the connector answered: a call that failed or never left counts none */
      run.progress.answered++;
      if (Number.isFinite(price.amount)) run.progress.credits += price.amount;
      for (const raw of r.people) {
        if (kept.length >= run.max) break;
        if (seen.has(raw.id)) { if (run.exclude.includes(raw.id)) run.dropped.known++; continue; }
        seen.add(raw.id);
        const p = { ...personOf(raw, pc.name), seed };
        if (!(await allowed(p))) { run.dropped.rule++; continue; }
        kept.push(p); run.progress.kept = kept.length;
      }
    }
    await savePeople(db, id, run, kept);
    await afterPage(db, { runId: id, vendor: pc.name, userId: run.userId ?? null, needId: run.need ?? null, people: kept, budget: storeBudget() });
    Object.assign(run, { status: run.error ? "failed" : "done", at: new Date().toISOString() });
    console.log(`${LOG} run=${id} done kept=${kept.length} calls=${run.progress.calls} dropped=${run.dropped.rule} seedsFailed=${run.seedsFailed}`);
    await saveRun(db, id, run);
  } catch (err) {
    console.error(`${LOG} run=${id} failed code=${typeof err?.code === "string" && /^[a-z0-9_-]{1,32}$/i.test(err.code) ? err.code : "error"}`);
    run.status = "failed"; run.error = "The similar search stopped on a server error. Nothing more was asked; start it again."; run.at = new Date().toISOString();
    try { await saveRun(db, id, run); } catch (e) { console.error(`${LOG} run=${id} failed status not written code=${typeof e?.code === "string" ? e.code : "error"}`); }
  }
}

const answerOf = (id, run, people, from) => ({
  runId: id, need: run.need, status: run.status, available: true, progress: { ...run.progress }, people, from,
  total: (run.docs || []).reduce((n, d) => n + d.n, 0), dropped: { ...run.dropped }, seedsFailed: run.seedsFailed,
  ...(run.rules ? { rules: run.rules } : {}), ...(run.notApplied ? { notApplied: run.notApplied } : {}), ...(run.error ? { error: run.error } : {}),
});

export const routes = [
  {
    method: "POST",
    path: "/api/v3/similar/estimate",
    handler: async (ctx) => {
      await caller(ctx);
      const b = (await ctx.readJson()) || {};
      const seeds = seedsOf(ctx, b), max = maxOf(ctx, b);
      const pc = await connectorOf(ctx), on = typeof pc.connector.similar === "function";
      return { likely: Math.min(max, seeds.length * 20), ceiling: seeds.length, available: on, ...(on ? {} : { reason: NO_SIMILAR }), label: pc.label,
        limits: { seedsMax: SEEDS_MAX, maxProfiles: MAX_PROFILES } };
    },
  },
  {
    method: "POST",
    path: "/api/v3/similar/run",
    handler: async (ctx) => {
      const who = await caller(ctx);
      const b = (await ctx.readJson()) || {};
      if (typeof b.need !== "string" || !NEED_RE.test(b.need)) ctx.fail("invalid", "need must be the id of the need this search is for", "need");
      const seeds = seedsOf(ctx, b), max = maxOf(ctx, b);
      const exclude = b.exclude == null ? [] : idList(ctx, b.exclude, "exclude", 10000);
      if (!exclude) ctx.fail("invalid", "exclude must be a list of ids", "exclude");
      const pc = await connectorOf(ctx);
      if (typeof pc.connector.similar !== "function") return { available: false, reason: NO_SIMILAR };
      const id = randomUUID(), at = new Date().toISOString();
      const run = { v: 2, source: pc.name, userId: who.userId ?? null, need: b.need, startedAt: at, at, seeds, max, exclude,
        status: "running", progress: { calls: 0, answered: 0, credits: 0, kept: 0 }, dropped: { rule: 0, known: 0 }, seedsFailed: 0, docs: [], error: null };
      await saveRun(ctx.db, id, run);
      console.log(`${LOG} run=${id} started seeds=${seeds.length} max=${max} exclude=${exclude.length}`);
      const job = work(ctx.db, id, run, pc).finally(() => pending.delete(id));
      pending.set(id, job);
      return answerOf(id, run, [], 0);
    },
  },
  {
    method: "GET",
    path: "/api/v3/similar/run/:id",
    handler: async (ctx) => {
      await caller(ctx);
      const id = String(ctx.params?.id || "");
      if (!ID_RE.test(id)) ctx.fail("invalid", "runId is not a run of this server", "id");
      const run = await loadRun(ctx.db, id);
      if (!run) ctx.fail("not-found", "this run is not known on this server");
      /* A write on a GET, kept as housekeeping: a run left "running" by a stopped server is marked failed (no outside call, no cost). */
      if (run.status === "running" && !pending.has(id) && Date.now() - Date.parse(run.at) > STALE_MS) {
        run.status = "failed"; run.error = STOPPED_BY_SERVER; await saveRun(ctx.db, id, run);
      }
      const total = (run.docs || []).reduce((n, d) => n + d.n, 0);
      const from = Math.max(0, Math.min(total, Number(ctx.query?.get?.("from")) || 0)), cq = Number(ctx.query?.get?.("count"));
      const count = Number.isInteger(cq) && cq > 0 ? Math.min(cq, READ_MAX) : READ_MAX;
      return answerOf(id, run, await readPeople(ctx.db, id, run, from, count), from);
    },
  },
];
