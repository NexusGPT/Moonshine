/* The similar search: people like one to five seeds, by the similar() of the people-search connector of the settings
   (server/app/found/people-connector.mjs, the one door). A connector without similar() answers available false.

   POST /api/v3/similar/estimate  { seeds, depth?, max, filter? }  (filter: as the run's; more than PLACES_MAX places is refused, as the run refuses it)
        200 { likely, ceiling, unit, available, reason?, label, limits: { seedsMax, maxProfiles } }: before any call. likely and ceiling are
        the connector's credits (found/people-connector.mjs similarCostOf: the ceiling grows with max); all null for a connector with no cost.
   POST /api/v3/similar/run  { need, seeds: [{ id }] (1 to SEEDS_MAX ids of the connector), depth? (DEPTH_MIN to DEPTH_MAX, default 1),
        max (1 to MAX_PROFILES), filter?: { countries?, towns?, languages? } (texts), exclude?: [id] }. Each call of similar() is given
        the people the run has seen (its seeds, its exclude and everyone answered so far) as exclude, the room left as size and the
        filter's places as place (placesOf), so a connector that uses them is never paid for a person the run would drop.
        200 { available: false, reason } when the connector has no similar(): no call, nothing kept.
        200 { runId, need, status: "running", available: true, progress: { calls, answered, credits, kept }, people: [], from: 0 }: the run goes on in this
        server process; the screen reads it with GET.
   GET  /api/v3/similar/run/:id?from=N&count=M
        200 { runId, need, status: running|done|failed, available: true, progress, people (from place N, at most M, default and most 1,000),
        from, total, dropped: { rule, known }, rules: { daysBetweenContacts, contactOwnClientsPeople, from }, notApplied: [{ rule, value, line }],
        error? }. A read makes no call. calls: the similar() calls asked; answered: those the connector answered; credits: answered x the
        connector's cost({ action: "similar" }), plus each call the connector took but could not read (paidUnread, said in note). The run goes level by level: level 1 asks similar() of each seed, level N+1 asks it of
        the people kept at level N, up to depth levels. Each level keeps only the people who pass the filter (place: a country is the
        last part of the person's location, a town its first part; a person with no location is dropped when a place is asked;
        languages: one of the asked languages is spoken, none stated is kept) and the rules of contact (below). The run keeps at most
        max people, asks no one once max is kept, and asks no call that would pass the credit ceiling of similarCostOf; a connector
        that answers not-connected ends the run (failed, its sentence) with no later call asked. dropped: { rule, known, place, language }.
   A refused input: 400 invalid with the field (seeds, depth, max, need, filter, exclude).

   The rules of contact come from the team-rules reader, contactRules({ db }) of server/app/rules/contact-rules.mjs (the team's rules,
   else the settings' first values). A person the connector answers is dropped when (1) the app holds a person with the same profile
   address this app sent a message to in the last daysBetweenContacts days (a message they sent us, or a dry run, is no contact of ours),
   or a sequence sent a step to that address in that time (its run record: the timer's own setup or the service's campaign; a sequence
   asking for its own next step is not held by its own), (2) contactOwnClientsPeople is false and their current employer is a
   client of the app, (3) a rule of contact (firm or team) names an app person with that address or a client of that name, (4) an app
   person with that address closed a conversation as refused in the last SAID_NO_MONTHS months, (5) a CRM person with that address is
   marked do not contact (CRM's own link, else the link kept from their files: crm-copy/person-linkedin.mjs).
   Kept like a people search, under the people search's own prefix (the run is one more run of people found for a need): table
   app_state, run document RUN_PREFIX + runId with kind "similar", the people in documents RUN_PREFIX + runId + ".p<k>" of at most
   DOC_MAX characters each. No route of this file reads a setting of an outside service.
   Who may call: a signed-in person of the app's group. Log: counts, codes and the run id only; never a name or an address. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Door } from "../../found/people-connector.mjs" */
/** @import { PeopleSearchConnector } from "../../../connectors/contracts/people-search.mjs" */
/** The run's filter, lower case. @typedef {{ countries: string[], towns: string[], languages: string[] }} Filter */
/** The rule of contact this search does not apply. @typedef {{ rule: string, value: number | string[] | null, line: string }} NotApplied */
/** One person kept by a run: the app's person with the seed it came from and its level. @typedef {ReturnType<typeof personOf> & { seed?: string, level?: number }} Person */
/** A similar run's document, as it is saved (the header names its fields).
    @typedef {{ v: number, kind: string, source: string, userId: string | null, need: string, startedAt: string, at: string, seeds: string[],
    depth: number, max: number, filter: Filter, exclude: string[], status: string,
    progress: { calls: number, answered: number, credits: number, kept: number, paidUnread?: number },
    dropped: { rule: number, known: number, place?: number, language?: number }, seedsFailed: number, docs: { k: number, n: number }[],
    error: string | null, rules?: Awaited<ReturnType<typeof contactRules>>["rules"], notApplied?: NotApplied[],
    levels?: { level: number, asked: number, kept: number }[] }} SimilarRun */
/** A door whose connector has similar(). @typedef {Door & { connector: Required<Pick<PeopleSearchConnector, "similar">> }} SimilarDoor */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf, objectOf } from "../_body.mjs";
import { faultOf } from "../../db/database.mjs";
import { SAID_NO_MONTHS } from "../../usecases/outreach/constants.mjs";
import { contactRules as teamRules } from "../../rules/contact-rules.mjs";
import { chunks } from "./people-run.mjs";
import { connectorOf } from "./people-search.mjs";
import { personOf, failOf, costOf, similarCostOf } from "../../found/people-connector.mjs";
import { handleOfValue, handleSql } from "../../found/identity.mjs";
import { DEPTH_MIN, DEPTH_MAX } from "../../similar/levels.mjs";
/* The similar run writes the store in its own background work, after its POST answered: its misses are in the server log only. */
import { afterPage, storeBudget } from "../../found/hooks.mjs";
import { readDoc } from "../../schedule/docs.mjs";
import {
  KEY as SEQUENCES,
  inner,
  went
} from "../../schedule/sequences.mjs"; /* used at call time only: sequences.mjs imports this file */
import { matchLinkSql } from "../../crm-copy/person-linkedin.mjs"; /* the contact rule only (a refusal): a CRM person's link kept from their files */
/* The older tool's switch, for server/app/logos/logo-find.mjs only (no route here calls it). */
export { availability, neverLeft } from "../../similar/live-switch.mjs";

export const RUN_PREFIX = "@server/people-run.";
export const SEEDS_MAX = 5;
export const MAX_PROFILES = 500;
/** A running run's document is written again at most this often while it runs (its heartbeat). */
export const PROGRESS_MS = 2000;
/** A run still "running" with no heartbeat for this long was cut by a server stop: it is answered as failed. */
export const STALE_MS = 10 * 60 * 1000;
export const STOPPED_BY_SERVER = "The similar search stopped when the server stopped, before its end. Start it again.";
export const NO_SIMILAR = "The people search of this app does not offer a similar search.";
/** The rule of contact this search does not apply: it does not know which open needs a found person is already in. */
export const OPEN_NEEDS_NOT_APPLIED =
  "Max open needs per person is not applied here: a person may already be in other open needs.";
const READ_MAX = 1000;
const ID_RE = /^[a-z0-9-]{8,64}$/;
const NEED_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const LOG = "[app:v3-similar]";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}
const holds = (/** @type {string} */ text, /** @type {string} */ word) =>
  new RegExp(`(^|[^\\p{L}])${word.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&")}($|[^\\p{L}])`, "iu").test(text);
/** A language without its script ("Chinese - Simplified" is Chinese): a profile lists the language, never its script, so the script cannot
    be checked (the run names it in notApplied, as the main search names it in notSearched). */
const baseLang = (/** @type {unknown} */ v) => String(v).replace(/\s+-\s+.*$/, "");
export const SCRIPT_NOT_CHECKED = "Asked as the language, not its script";
/** The filter's verdict on one person: null when kept, else "place" or "language". */
export function failsFilter(
  /** @type {{ location?: string | null, languages?: unknown }} */ person,
  /** @type {Filter} */ filter
) {
  if (filter.countries.length || filter.towns.length) {
    const parts = String(person.location || "")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);
    if (!parts.length) return "place";
    if (filter.countries.length && !filter.countries.some(c => parts.length > 1 && holds(parts[parts.length - 1], c)))
      return "place";
    if (filter.towns.length && !filter.towns.some(t => holds(parts[0], t))) return "place";
  }
  const langs = Array.isArray(person.languages) ? person.languages.filter(x => typeof x === "string") : [];
  if (
    filter.languages.length &&
    langs.length &&
    !filter.languages.some(l => langs.some(x => holds(baseLang(x), baseLang(l))))
  )
    return "language";
  return null;
}
/** The filter's places as a connector's similar() is given them (place): each town with each country ("town, country"), else
    the towns, else the countries; none when there is no place. The run still checks each person (failsFilter). */
/** A call whose search could not be read yet (busy) or did not answer is asked again with the same key and body, so the service answers
    the search it started and charges once: at most `tries` asks, `waitMs` apart. Tests shorten the wait. */
export const SIMILAR_RETRY = { tries: 3, waitMs: 3000 };
const AGAIN = new Set(["busy", "unavailable"]);
/** The most places one call asks (a people search's list of places): a run that needs more is refused before anything is asked. */
export const PLACES_MAX = 25;
/** The refusal of a run, and of its cost estimate, whose places come to more than PLACES_MAX: one sentence for both. */
export const TOO_MANY_PLACES = `Narrow the places to ${PLACES_MAX} or fewer: each town counts once with each country.`;
export const placesOf = (/** @type {Filter} */ f) =>
  f.towns.length && f.countries.length
    ? f.towns.flatMap(t => f.countries.map(c => `${t}, ${c}`))
    : [...f.towns, ...f.countries];
/* ---- the bodies of the estimate and the run ---- */

/** A list of ids (each a text of 1 to 300 characters), trimmed and once each. */
const idListOf = (/** @type {number} */ most, /** @type {string} */ error) =>
  z
    .array(
      z
        .string({ error })
        .refine(x => x.trim() !== "", { error })
        .max(300, { error }),
      { error }
    )
    .max(most, { error })
    .transform(v => [...new Set(v.map(x => x.trim()))]);
const idsOk = (/** @type {unknown} */ v, /** @type {number} */ most) =>
  v == null || (Array.isArray(v) && idListOf(most, "").safeParse(v).success);
const SEEDS = `give 1 to ${SEEDS_MAX} seeds, each { id } of a person found by the people search`;
const MAX = `max must be a whole number from 1 to ${MAX_PROFILES}`;
const DEPTH = `depth must be a whole number from ${DEPTH_MIN} to ${DEPTH_MAX}`;
const NO_FILTER = { countries: [], towns: [], languages: [] };
const lowerOnce = (/** @type {unknown} */ v) => [
  ...new Set((Array.isArray(v) ? v : []).map(x => x.trim().toLowerCase()))
];

const bodyFields = {
  seeds: z
    .array(z.unknown(), { error: SEEDS })
    .min(1, { error: SEEDS })
    .transform(seeds => seeds.map(x => (x && typeof x === "object" && "id" in x ? x.id : null)))
    .pipe(idListOf(SEEDS_MAX, SEEDS)),
  max: z.int({ error: MAX }).min(1, { error: MAX }).max(MAX_PROFILES, { error: MAX }),
  depth: z
    .int({ error: DEPTH })
    .min(DEPTH_MIN, { error: DEPTH })
    .max(DEPTH_MAX, { error: DEPTH })
    .nullish()
    .transform(d => d ?? DEPTH_MIN),
  /* the run's filter, lower case: { countries, towns, languages } (each a list, maybe empty); its places at most PLACES_MAX */
  filter: z
    .looseObject({}, { error: "filter must be { countries, towns, languages }" })
    .refine(f => idsOk(f.countries, 50), { error: "filter.countries must be a list of texts" })
    .refine(f => idsOk(f.towns, 50), { error: "filter.towns must be a list of texts" })
    .refine(f => idsOk(f.languages, 50), { error: "filter.languages must be a list of texts" })
    .transform(f => ({
      countries: lowerOnce(f.countries),
      towns: lowerOnce(f.towns),
      languages: lowerOnce(f.languages)
    }))
    .refine(f => placesOf(f).length <= PLACES_MAX, { error: TOO_MANY_PLACES })
    .nullish()
    .transform(f => f ?? NO_FILTER)
};

/** The body of the estimate: what the run would be asked, so it refuses what the run refuses, in the same words. */
export const similarEstimateBodySchema = z.preprocess(
  objectOf,
  z.object({ seeds: bodyFields.seeds, max: bodyFields.max, filter: bodyFields.filter, depth: bodyFields.depth })
);
/** @typedef {z.infer<typeof similarEstimateBodySchema>} SimilarEstimateBody */

/** The body of a run: the need it is for, its seeds, its limits, its filter and the people it leaves out. */
export const similarRunBodySchema = z.preprocess(
  objectOf,
  z.object({
    need: z
      .string({ error: "need must be the id of the need this search is for" })
      .regex(NEED_RE, { error: "need must be the id of the need this search is for" }),
    ...bodyFields,
    exclude: idListOf(10000, "exclude must be a list of ids")
      .nullish()
      .transform(e => e ?? [])
  })
);
/** @typedef {z.infer<typeof similarRunBodySchema>} SimilarRunBody */

/* ---- the rules of contact ---- */
/* The one comparison of a person and an address: their LinkedIn handles, lower case (found/link.mjs cuts the CRM's out of ALLOWED_SQL). */
const HANDLE_SQL = handleSql;
/* $1 the person's LinkedIn handle (lower case) or null, $2 their current employers (lower case), $3 the start of the
   said-no window, $4 the start of the days-between-contacts window, $5 true when the people of the app's clients may be contacted,
   $6 an e-mail address of the person or null (a CRM person holding it, trimmed, case ignored, as crm-copy/team.mjs matches one). */
export const ALLOWED_SQL = (
  /** @type {boolean} */ crm,
  state = false
) => `select exists (select 1 from person p join thread t on t.person_id = p.id join message m on m.thread_id = t.id
           where $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text and m.at >= $4::timestamptz
             and m.direction = 'out' and m.send_mode = 'live') as recent,
  (not $5::boolean and exists (select 1 from client c where lower(btrim(c.name)) = any($2::text[]))) as ownclient,
  exists (select 1 from rule_of_contact r join person p on p.id = r.target->>'personId'
           where r.target->>'kind' = 'person' and $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text) as personrule,
  exists (select 1 from rule_of_contact r join client c on c.id = r.target->>'clientId'
           where r.target->>'kind' = 'client' and lower(btrim(c.name)) = any($2::text[])) as clientrule,
  exists (select 1 from person p join thread t on t.person_id = p.id
           where $1::text is not null and ${HANDLE_SQL("p.profile_url")} = $1::text and t.status = 'refused'
             and exists (select 1 from message m where m.thread_id = t.id and m.at >= $3::timestamptz)) as saidno,
  ${crm ? `exists (select 1 from crm_person b where $1::text is not null and b.do_not_contact and ${HANDLE_SQL(state ? matchLinkSql("b.linkedin_url", "b.id") : "b.linkedin_url")} = $1::text)` : "false"} as crmdnc,
  ($6::text is not null and ${
    crm
      ? `exists (select 1 from crm_person b where b.do_not_contact and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(b.emails) = 'array' then b.emails else '[]'::jsonb end) e
           where lower(btrim(e)) = lower(btrim($6::text))))`
      : "false"
  }) as crmdncmail`;

/* Each rule of ALLOWED_SQL in the words of its refusal, for a caller that names the rule (the sequences job). */
/** @type {[rule: string, words: import("../../schedule/stored-docs.ts").Why][]} */
const REFUSALS = [
  ["crmdnc", "marked do not contact in the CRM"],
  ["crmdncmail", "marked do not contact in the CRM"],
  ["personrule", "a rule of contact names this person"],
  ["clientrule", "a rule of contact names their employer"],
  ["saidno", `said no in the last ${SAID_NO_MONTHS} months`],
  ["recent", "contacted within the team's wait between contacts"],
  ["ownclient", "works at a client of the agency"]
];

/* The sequences' real sends since `since`, which only their run records hold (no message row): [sequence, LinkedIn handle, address
   lower case] of each step sent (sequences.mjs went: never a dry run, a failure or an invitation not needed), the step's own
   address, else the one its person joined the campaign at. The document is written by pages too: any odd value counts for nothing. */
const sequenceSends = (
  /** @type {{ runs?: { [sequence: string]: { [person: string]: { to?: string, steps?: { [step: string]: { on: string, to?: string, dry?: boolean, failed?: string, already?: string } } } } } } | null | undefined} */ D,
  /** @type {Date} */ since
) =>
  Object.entries(D?.runs ?? {}).flatMap(([seq, people]) =>
    Object.values(people ?? {}).flatMap(r =>
      Object.values(r?.steps ?? {})
        .filter(x => went(x) && Date.parse(x.on) >= since.getTime())
        .map(x => {
          const to = String(x.to ?? r.to ?? "");
          return [seq, handleOfValue(to), to.trim().toLowerCase()];
        })
    )
  );

/** { allowed(person), refusal(person, sequence?), rules } for one run: allowed is true when no rule of contact refuses the person;
    refusal names the first rule that does, or null. A sequence asking for its own step names itself: its own sends never hold it.
    Throws on a database failure. */
export async function contactRules(/** @type {Queryable} */ db, /** @type {Date} */ now) {
  const r = await teamRules({ db });
  /** @type {Rows<{ crm: boolean, state: boolean }>} */
  const { rows } = await db.query(
    "select to_regclass('crm_person') is not null as crm, to_regclass('app_state') is not null as state"
  );
  const sql = ALLOWED_SQL(rows[0] && rows[0].crm === true, rows[0] && rows[0].state === true);
  const saidNo = new Date(now.getTime());
  saidNo.setUTCMonth(saidNo.getUTCMonth() - SAID_NO_MONTHS);
  const recent = new Date(now.getTime() - r.daysBetweenContacts * 86400000);
  const rules = {
    daysBetweenContacts: r.daysBetweenContacts,
    contactOwnClientsPeople: r.contactOwnClientsPeople,
    from: r.from
  };
  /** @type {NotApplied[]} */
  const notApplied = [
    { rule: "maxOpenNeedsPerPerson", value: r.maxOpenNeedsPerPerson ?? null, line: OPEN_NEEDS_NOT_APPLIED }
  ];
  const sent =
    rows[0] && rows[0].state === false ? [] : sequenceSends(inner((await readDoc(db, SEQUENCES))?.value), recent);
  const refusal = async (
    /** @type {{ url?: string | null, email?: unknown, experience?: { current?: boolean, company?: unknown }[] }} */ person,
    /** @type {string | null} */ sequence = null
  ) => {
    const url = handleOfValue(person.url);
    const employers = [
      ...new Set(
        (person.experience || [])
          .filter(e => e && e.current && typeof e.company === "string" && e.company.trim())
          .map(e => String(e.company).trim().toLowerCase())
      )
    ];
    const email = typeof person.email === "string" && person.email.trim() ? person.email.trim() : null;
    /** @type {Rows<{ [rule: string]: boolean }>} */
    const asked = await db.query(sql, [
      url,
      employers,
      saidNo.toISOString(),
      recent.toISOString(),
      r.contactOwnClientsPeople === true,
      email
    ]);
    const x = asked.rows[0] || {};
    x.recent ||= sent.some(
      ([seq, handle, to]) => seq !== sequence && ((url && handle === url) || (email && to === email.toLowerCase()))
    );
    return REFUSALS.find(([k]) => x[k])?.[1] ?? null;
  };
  return {
    allowed: async (/** @type {Parameters<typeof refusal>[0]} */ person) => !(await refusal(person)),
    refusal,
    rules,
    notApplied
  };
}

/* ---- the run documents ---- */
async function loadRun(/** @type {Database} */ db, /** @type {string} */ id) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  /** @type {Rows<{ value: SimilarRun }>} */
  const { rows } = await db.query("select value from app_state where key = $1", [RUN_PREFIX + id]);
  return rows[0] ? rows[0].value : null;
}
const put = (/** @type {Database} */ db, /** @type {string} */ key, /** @type {unknown} */ value) =>
  db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [key, JSON.stringify(value), "similar-run"]
  );
const saveRun = (/** @type {Database} */ db, /** @type {string} */ id, /** @type {SimilarRun} */ run) =>
  put(db, RUN_PREFIX + id, run);
async function savePeople(
  /** @type {Database} */ db,
  /** @type {string} */ id,
  /** @type {SimilarRun} */ run,
  /** @type {Person[]} */ people
) {
  run.docs = [];
  for (const part of chunks(people)) {
    const k = run.docs.length;
    await put(db, `${RUN_PREFIX}${id}.p${k}`, { people: part });
    run.docs.push({ k, n: part.length });
  }
}
async function readPeople(
  /** @type {Database} */ db,
  /** @type {string} */ id,
  /** @type {SimilarRun} */ run,
  /** @type {number} */ from,
  /** @type {number} */ count
) {
  /** @type {Person[]} */
  const out = [];
  let at = 0;
  for (const d of run.docs || []) {
    if (out.length >= count) break;
    const end = at + d.n;
    if (end > from) {
      /** @type {Rows<{ value: { people?: Person[] } | null }>} */
      const { rows } = await db.query("select value from app_state where key = $1", [`${RUN_PREFIX}${id}.p${d.k}`]);
      const ps = rows[0] && rows[0].value && Array.isArray(rows[0].value.people) ? rows[0].value.people : [];
      out.push(...ps.slice(Math.max(0, from - at), Math.max(0, from - at) + (count - out.length)));
    }
    at = end;
  }
  return out;
}

/** @param {Door} c @returns {c is SimilarDoor} */
const canSimilar = c => typeof c.connector.similar === "function";
/** The runs this process is running: runId -> promise (settled when the run's documents are written). */
const pending = new Map();
/** The promise of a run started by this process (settled when its last document is written), or a settled one. */
export const whenDone = (/** @type {string} */ id) => pending.get(id) || Promise.resolve();

/** Asks similar() level by level from the seeds, keeps the people the filter and the rules of contact allow, up to max, within the
    credit ceiling. Never throws: a failure is written as "failed". */
async function work(
  /** @type {Database} */ db,
  /** @type {string} */ id,
  /** @type {SimilarRun} */ run,
  /** @type {SimilarDoor} */ pc
) {
  let last = Date.now();
  const beat = async () => {
    const t = Date.now();
    if (t - last < PROGRESS_MS) return;
    last = t;
    run.at = new Date(t).toISOString();
    await saveRun(db, id, run);
  };
  try {
    const { allowed, rules, notApplied } = await contactRules(db, new Date());
    const scripts = (run.filter?.languages || []).filter(l => baseLang(l) !== l);
    run.rules = rules;
    run.notApplied = [
      ...notApplied,
      ...(scripts.length
        ? [
            {
              rule: "languageScript",
              value: scripts,
              line: `${SCRIPT_NOT_CHECKED}: ${scripts.map(baseLang).join(", ")}`
            }
          ]
        : [])
    ];
    const seen = new Set([...run.seeds, ...run.exclude]);
    /** @type {Person[]} */
    const kept = [];
    const price = await costOf(pc, "similar").catch(() => ({ amount: null }));
    const cost = await similarCostOf(pc, {
      seeds: run.seeds.map(s => ({ id: s })),
      depth: run.depth,
      max: run.max
    }).catch(() => ({ ceiling: null }));
    const filter = run.filter || { countries: [], towns: [], languages: [] },
      place = placesOf(filter);
    run.levels = [];
    let frontier = run.seeds.map(s => ({ id: s, seed: s })),
      stop = false;
    for (let level = 1; level <= run.depth && frontier.length && !stop; level++) {
      const L = { level, asked: 0, kept: 0 };
      /** @type {{ id: string, seed: string }[]} */
      const next = [];
      run.levels.push(L);
      for (const parent of frontier) {
        if (kept.length >= run.max) {
          stop = true;
          break;
        }
        /* never one credit over the ceiling: a call that would pass it is not asked */
        if (
          typeof cost.ceiling === "number" &&
          Number.isFinite(cost.ceiling) &&
          typeof price.amount === "number" &&
          Number.isFinite(price.amount) &&
          run.progress.credits + price.amount > cost.ceiling
        ) {
          stop = true;
          break;
        }
        await beat();
        let r;
        /* one key and one body a call, kept for its retries: the service answers the same search, paid once */
        const ask = {
          id: parent.id,
          exclude: [...seen],
          size: run.max - kept.length,
          ...(place.length ? { place } : {}),
          ...(filter.languages.length ? { languages: filter.languages } : {}),
          key: `similar-${id}-${level}-${parent.id}`
        };
        try {
          run.progress.calls++;
          L.asked++;
          for (let n = 1; ; n++) {
            try {
              r = await pc.connector.similar(ask);
              break;
            } catch (err) {
              const e = faultOf(err);
              if (!(e.name === "ConnectorError" && AGAIN.has(e.code ?? "")) || n >= SIMILAR_RETRY.tries) throw err;
              console.error(`${LOG} run=${id} level=${level} a call answered ${e.code}: asked again with its key`);
              await new Promise(ok => setTimeout(ok, SIMILAR_RETRY.waitMs));
            }
          }
        } catch (err) {
          /* the service took the call (it answered with its search) but it could not be read: its price counts toward the ceiling */
          if (
            typeof err === "object" &&
            err !== null &&
            "accepted" in err &&
            err.accepted === true &&
            typeof price.amount === "number" &&
            Number.isFinite(price.amount)
          ) {
            run.progress.credits += price.amount;
            run.progress.paidUnread = (run.progress.paidUnread || 0) + 1;
          }
          if (level === 1) run.seedsFailed++;
          console.error(`${LOG} run=${id} level=${level} a call answered ${failOf(err).code}`);
          /* not connected: no later call can be answered, so none is asked */
          if (faultOf(err).name === "ConnectorError" && faultOf(err).code === "not-connected") {
            run.error = failOf(err).message;
            stop = true;
            break;
          }
          continue;
        }
        /* a credit is counted only for a call the connector answered: a call that failed or never left counts none */
        run.progress.answered++;
        if (typeof price.amount === "number" && Number.isFinite(price.amount)) run.progress.credits += price.amount;
        for (const raw of r.people) {
          if (kept.length >= run.max) break;
          if (seen.has(raw.id)) {
            if (run.exclude.includes(raw.id)) run.dropped.known++;
            continue;
          }
          seen.add(raw.id);
          const p = { ...personOf(raw, pc.name), seed: parent.seed, level };
          const why = failsFilter(p, filter);
          if (why) {
            run.dropped[why] = (run.dropped[why] || 0) + 1;
            continue;
          }
          if (!(await allowed(p))) {
            run.dropped.rule++;
            continue;
          }
          kept.push(p);
          next.push({ id: raw.id, seed: parent.seed });
          L.kept++;
          run.progress.kept = kept.length;
        }
      }
      frontier = next;
    }
    await savePeople(db, id, run, kept);
    await afterPage(db, {
      runId: id,
      vendor: pc.name,
      userId: run.userId ?? null,
      needId: run.need ?? null,
      people: kept,
      budget: storeBudget()
    });
    Object.assign(run, { status: run.error ? "failed" : "done", at: new Date().toISOString() });
    console.log(
      `${LOG} run=${id} done kept=${kept.length} calls=${run.progress.calls} dropped=${run.dropped.rule} seedsFailed=${run.seedsFailed}`
    );
    await saveRun(db, id, run);
  } catch (err) {
    console.error(
      `${LOG} run=${id} failed code=${typeof faultOf(err).code === "string" && /^[a-z0-9_-]{1,32}$/i.test(faultOf(err).code ?? "") ? faultOf(err).code : "error"}`
    );
    run.status = "failed";
    run.error = "The similar search stopped on a server error. Nothing more was asked; start it again.";
    run.at = new Date().toISOString();
    try {
      await saveRun(db, id, run);
    } catch (e) {
      console.error(
        `${LOG} run=${id} failed status not written code=${typeof faultOf(e).code === "string" ? faultOf(e).code : "error"}`
      );
    }
  }
}

const answerOf = (
  /** @type {string} */ id,
  /** @type {SimilarRun} */ run,
  /** @type {Person[]} */ people,
  /** @type {number} */ from
) => ({
  runId: id,
  need: run.need,
  status: run.status,
  available: true,
  progress: { ...run.progress },
  people,
  from,
  total: (run.docs || []).reduce((n, d) => n + d.n, 0),
  dropped: { ...run.dropped },
  seedsFailed: run.seedsFailed,
  ...(run.rules ? { rules: run.rules } : {}),
  ...(run.notApplied ? { notApplied: run.notApplied } : {}),
  ...(run.error ? { error: run.error } : {}),
  ...(run.progress.paidUnread ? { note: paidUnreadNote(run.progress.paidUnread) } : {})
});
/** The run's note when calls were paid but their people never read. */
export const paidUnreadNote = (/** @type {number} */ n) =>
  `${n} ${n === 1 ? "call was" : "calls were"} paid but ${n === 1 ? "its" : "their"} people could not be read: ${n === 1 ? "it counts" : "they count"} toward the credit ceiling.`;

export const routes = [
  {
    method: "POST",
    path: "/api/v3/similar/estimate",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const { seeds, max, depth } = await bodyOf(ctx, similarEstimateBodySchema);
      const pc = await connectorOf(ctx),
        on = typeof pc.connector.similar === "function";
      const c = await similarCostOf(pc, { seeds: seeds.map(id => ({ id })), depth, max });
      return {
        likely: c.likely,
        ceiling: c.ceiling,
        unit: c.unit,
        available: on,
        ...(on ? {} : { reason: NO_SIMILAR }),
        label: pc.label,
        limits: { seedsMax: SEEDS_MAX, maxProfiles: MAX_PROFILES }
      };
    }
  },
  {
    method: "POST",
    path: "/api/v3/similar/run",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, similarRunBodySchema);
      const { seeds, max, depth, filter, exclude } = b;
      const pc = await connectorOf(ctx);
      if (!canSimilar(pc)) return { available: false, reason: NO_SIMILAR };
      const id = randomUUID(),
        at = new Date().toISOString();
      /** @type {SimilarRun} */
      const run = {
        v: 2,
        kind: "similar",
        source: pc.name,
        userId: who.userId ?? null,
        need: b.need,
        startedAt: at,
        at,
        seeds,
        depth,
        max,
        filter,
        exclude,
        status: "running",
        progress: { calls: 0, answered: 0, credits: 0, kept: 0 },
        dropped: { rule: 0, known: 0 },
        seedsFailed: 0,
        docs: [],
        error: null
      };
      await saveRun(ctx.db, id, run);
      console.log(`${LOG} run=${id} started seeds=${seeds.length} depth=${depth} max=${max} exclude=${exclude.length}`);
      const job = work(ctx.db, id, run, pc).finally(() => pending.delete(id));
      pending.set(id, job);
      return answerOf(id, run, [], 0);
    }
  },
  {
    method: "GET",
    path: "/api/v3/similar/run/:id",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const id = String(ctx.params?.id || "");
      if (!ID_RE.test(id)) ctx.fail("invalid", "runId is not a run of this server", "id");
      const run = await loadRun(ctx.db, id);
      if (!run) ctx.fail("not-found", "this run is not known on this server");
      /* A write on a GET, kept as housekeeping: a run left "running" by a stopped server is marked failed (no outside call, no cost). */
      if (run.status === "running" && !pending.has(id) && Date.now() - Date.parse(run.at) > STALE_MS) {
        run.status = "failed";
        run.error = STOPPED_BY_SERVER;
        await saveRun(ctx.db, id, run);
      }
      const total = (run.docs || []).reduce((n, d) => n + d.n, 0);
      const from = Math.max(0, Math.min(total, Number(ctx.query?.get?.("from")) || 0)),
        cq = Number(ctx.query?.get?.("count"));
      const count = Number.isInteger(cq) && cq > 0 ? Math.min(cq, READ_MAX) : READ_MAX;
      return answerOf(id, run, await readPeople(ctx.db, id, run, from, count), from);
    }
  }
];
