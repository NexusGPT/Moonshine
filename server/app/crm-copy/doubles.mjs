/* Doubles: is a person found by a search of Moonshine the same person as a person of the CRM copy?

   One line when the LinkedIn address or a mail is the same (a shared address); that pair also waits on the list for a recruiter, who
   merges it ("same") or keeps two people ("two": the link is dropped). A pair that only looks alike (same name and same current
   employer, no shared address) goes to the same list. Nothing is linked without a shared address or that answer; nothing of the CRM is
   changed or removed by an answer. Only the LinkedIn address, the mails, the name and the current employer are read: never a date of birth,
   a civility, a picture or any other trait of a person.

   Kept in app_state (the table of routes/v3/state.mjs; no new table, no new column), rows whose key starts "@server/crm-doubles." (the
   screens' state never shows a key that starts with "@"): `<type>.<hash of an address, 24 hex>.<candidate|resource>-<CRM number>`.
     l  a link by address         { copy, via: "linkedin" | "mail", at }
     p  a pair, waiting           { copy, ref, keys: [hashes of the searched person], why, linked?, at }   (one row per pair; removed when decided)
          why ["name", "employer"] for a look-alike; ["mail"] or ["linkedin"] with linked true for a link by a shared address
     d  a recruiter's decision    { copy, decision: "same" | "two", outcome: "merged" | "two people", by: the recruiter's name, at }
                                  (one row per hash of the searched person)
   A key holds a hash and a CRM number: never a name, a mail or an address. A row holds no name, mail or address of the person.
   The answer is the copy as it is now: a person of the copy marked removed is never linked and never proposed, whatever a row says.
   Log lines: the route, a code and counts (doublesLog). Statements hold no value: every value travels as a parameter.

   An address is read the same way on both sides by the database itself (LI and MAIL below):
     LinkedIn: http or https or none, any country sub-domain or www, upper case, a path "/in/<name>" with a trailing slash, a locale, a query or a fragment
       -> the lower case <name>. Any other address (a company page, a text) has no key. Not decoded: a name written with %-signs on one side only does not match.
     Mail: trimmed, lower case, one @ with a dot after it. No other change (no plus-tag, no dots of a name are touched). */

import { createHash } from "node:crypto";
import { plain } from "./common.mjs";
import {
  ensureState,
  stateIsMade
} from "./schema.mjs"; /* app_state: made at the server's start, once per database object */
import { positionsOf } from "../../../src/contracts/crm-connector.mjs";
import { z } from "zod";
import { Invalid, namesOf, parseWith } from "./read/common.mjs";
import { personLine, LINE_COLUMNS } from "./read/person-line.mjs";
import {
  withFileLink,
  keptLinksSql
} from "./person-linkedin.mjs"; /* lane person-linkedin: the `copy` line of a pair answers the file link too */

export { Invalid };
export class NotPending extends Error {
  constructor() {
    super("this pair is not waiting for an answer");
    this.name = "NotPending";
  }
}
export class Conflict extends Error {
  constructor(decision) {
    super(`this pair was already answered "${decision}"`);
    this.name = "Conflict";
    this.decision = decision;
  }
}

const PREFIX = "@server/crm-doubles.";
const HEAD = PREFIX.length + 2 + 24; /* the key up to the end of the hash: `<PREFIX><type>.<24 hex>` */
export const MAX_PEOPLE = 200;
const MAX_CANDIDATES = 50; /* the copy's persons read per searched person for a name */
const LEGAL_FORMS = new Set([
  "sa",
  "nv",
  "bv",
  "sas",
  "sarl",
  "srl",
  "gmbh",
  "ag",
  "inc",
  "llc",
  "ltd",
  "plc",
  "corp",
  "co",
  "cv"
]);
const WHY = ["name", "employer"];

/* ---- log: the route, a code and counts ---- */
const CODES = new Set(["ok", "invalid", "not-found", "conflict", "empty"]);
export function doublesLog(route, code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(
    `[crm-doubles] ${["check", "list", "decide"].includes(route) ? route : "?"}: ${CODES.has(code) ? code : "ok"}${extra}`
  );
}
const since = t0 => performance.now() - t0;

/* ---- the requests, checked ---- */
/** A text field of a request: trimmed, null when empty; a required one refuses none and an empty text. */
const text = (field, max, required = false) => {
  const range = `${field} is a text of 1 to ${max} characters`;
  const most = `${field} is a text of at most ${max} characters`;
  const trimmed = z
    .string({ error: most })
    .max(max, { error: most })
    .transform(t => t.trim() || null);
  if (!required) return trimmed.nullish().transform(t => t ?? null);
  return z
    .unknown()
    .optional()
    .refine(v => v !== undefined && v !== null, { error: range, abort: true })
    .pipe(trimmed)
    .refine(t => t !== null, { error: range });
};
const whole = (field, min, max, dflt) => {
  const error = `${field} is a whole number from ${min} to ${max}`;
  return z
    .int({ error })
    .min(min, { error })
    .max(max, { error })
    .nullish()
    .transform(v => v ?? dflt);
};
const bodyWith = shape => z.preprocess(b => b ?? {}, z.object(shape, { error: "the body is an object" }));
const MAILS = "mails is a list of at most 10 texts of at most 200 characters";
const REFS = `refs is a list of at most ${MAX_PEOPLE} texts of 1 to 80 characters`;
const PEOPLE = `people is a list of 1 to ${MAX_PEOPLE} searched people`;

/** The body of the check route: { people: [{ ref, name?, linkedin?, mails?, employer? }] }. Any other key is dropped. */
export const checkBodySchema = bodyWith({
  people: z
    .array(
      z.object(
        {
          ref: text("ref", 80, true),
          mails: z
            .array(z.string({ error: MAILS }).max(200, { error: MAILS }), { error: MAILS })
            .max(10, { error: MAILS })
            .nullish()
            .transform(m => (m ?? []).map(x => x.trim()).filter(Boolean)),
          name: text("name", 200),
          linkedin: text("linkedin", 500),
          employer: text("employer", 200)
        },
        { error: "each searched person is an object" }
      ),
      { error: PEOPLE }
    )
    .min(1, { error: PEOPLE })
    .max(MAX_PEOPLE, { error: PEOPLE })
    .refine(p => new Set(p.map(x => x.ref)).size === p.length, { error: "each ref is used once", path: ["ref"] })
});
/** @typedef {z.infer<typeof checkBodySchema>} CheckBody */
/** The body of the check route, read (Invalid on a fault). */
export const parseCheck = body => parseWith(checkBodySchema, body);

/** The body of the list route: { offset?, limit?, refs? } -> { offset, limit, refs: [..] | null }. */
export const listBodySchema = bodyWith({
  refs: z
    .array(z.string({ error: REFS }).min(1, { error: REFS }).max(80, { error: REFS }), { error: REFS })
    .max(MAX_PEOPLE, { error: REFS })
    .nullish()
    .transform(r => r ?? null),
  offset: whole("offset", 0, 1000000, 0),
  limit: whole("limit", 1, 200, 50)
});
/** @typedef {z.infer<typeof listBodySchema>} ListBody */
/** The body of the list route, read (Invalid on a fault). */
export const parseList = body => parseWith(listBodySchema, body);

const PAIR = /^((?:candidate|resource):[0-9]{1,18})~([0-9a-f]{24})$/;
/** The body of the decide route: { pair, decision: "same" | "two" } -> { pair, copyId, hash, decision }. */
export const decideBodySchema = bodyWith({
  pair: z
    .string({ error: "pair is the text of a pair of the list" })
    .regex(PAIR, { error: "pair is the text of a pair of the list" }),
  decision: z.enum(["same", "two"], { error: 'decision is "same" or "two"' })
}).transform(b => {
  const [, copyId, hash] = PAIR.exec(b.pair);
  return { pair: b.pair, copyId, hash, decision: b.decision };
});
/** @typedef {z.infer<typeof decideBodySchema>} DecideBody */
/** The body of the decide route, read (Invalid on a fault). */
export const parseDecide = body => parseWith(decideBodySchema, body);

/* ---- the address keys: one reading, written once, used on both sides ---- */
const LI = x =>
  `substring(lower(btrim(${x})) from '^(?:[a-z][a-z0-9+.-]*://)?(?:[a-z0-9-]+\\.)*linkedin\\.com/in/([^/?#[:space:]]+)')`;
const MAIL = x =>
  `(case when lower(btrim(${x})) ~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' then lower(btrim(${x})) end)`;

/** The key of each text: { linkedins: [key | null], mails: [key | null] }, the same order as given. */
export async function addressKeys(db, { linkedins, mails }) {
  const {
    rows: [r]
  } = await db.query(
    `select
    array(select ${LI("x")} from unnest($1::text[]) with ordinality t(x, i) order by i) as linkedins,
    array(select ${MAIL("x")} from unnest($2::text[]) with ordinality t(x, i) order by i) as mails`,
    [linkedins, mails]
  );
  return { linkedins: r.linkedins, mails: r.mails };
}

/* ---- names and employers ---- */
const nameWords = s =>
  plain(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
/** The words of a name, in order, or null when there are fewer than two. */
const nameOf = s => {
  const w = nameWords(s);
  return w.length >= 2 ? w : null;
};
const nameKey = w => [...w].sort().join(" ");
/** An employer with no case, no accent, no dot and no legal form at its end, or null. */
function employerKey(s) {
  const w = plain(s)
    .replace(/\./g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  while (w.length > 1 && LEGAL_FORMS.has(w[w.length - 1])) w.pop();
  return w.length ? w.join(" ") : null;
}
/** The employer of a person of the copy today: the newest job with no end. */
const currentEmployer = refs =>
  positionsOf({ references: Array.isArray(refs) ? refs : [] }).find(p => p.to === null && p.company)?.company ?? null;

/* ---- the state rows ---- */
const hash = k => createHash("sha256").update(`crm-doubles|${k}`).digest("hex").slice(0, 24);
const rowKey = (type, h, copyId) => `${PREFIX}${type}.${h}.${copyId.replace(":", "-")}`;
const prefixOf = (type, h) => `${PREFIX}${type}.${h}`;
const linkOf = (r, via) => ({
  id: r.id,
  kind: r.kind === "resource" ? "consultant" : "candidate",
  crmNumber: r.crmId,
  via
});

const rowsOf = async (db, prefixes) =>
  prefixes.length
    ? (await db.query("select key, value from app_state where left(key, $2) = any($1::text[])", [prefixes, HEAD])).rows
    : [];
const insertRows = (db, rows, by, replace) =>
  rows.length
    ? db.query(
        `insert into app_state (key, value, updated_by) select k, v::jsonb, $3 from unnest($1::text[], $2::text[]) t(k, v)
      on conflict (key) do ${replace ? "update set value = excluded.value || jsonb_build_object('at', app_state.value->'at'), updated_at = now(), updated_by = excluded.updated_by where (app_state.value - 'at') is distinct from (excluded.value - 'at')" : "nothing"}`,
        [rows.map(r => r[0]), rows.map(r => JSON.stringify(r[1])), by ?? null]
      )
    : null;

/* ---- check: which searched people are the same as people of the copy ---- */

/** The keys of each searched person: { li, mails: [..sorted], hashes: [..] }; hashes lead with the LinkedIn address, then the mails, then the page's own ref. */
async function keysOf(db, people) {
  const flat = people.flatMap((p, i) => p.mails.map(m => [i, m]));
  const k = await addressKeys(db, { linkedins: people.map(p => p.linkedin), mails: flat.map(f => f[1]) });
  const mails = people.map(() => new Set());
  flat.forEach(([i], j) => {
    if (k.mails[j]) mails[i].add(k.mails[j]);
  });
  return people.map((p, i) => {
    const li = k.linkedins[i],
      ms = [...mails[i]].sort();
    return {
      li,
      mails: ms,
      hashes: [...(li ? [hash(`li:${li}`)] : []), ...ms.map(m => hash(`ma:${m}`)), hash(`id:${p.ref}`)]
    };
  });
}

/** The persons of the copy, not removed, that share a LinkedIn address or a mail with a searched person: rows { i, via, id, kind, crmId, key }. CRM's link wins when both exist. */
async function sharedAddress(db, keys) {
  const ix = [],
    via = [],
    key = [];
  keys.forEach((k, i) => {
    if (k.li) {
      ix.push(i);
      via.push("linkedin");
      key.push(k.li);
    }
    k.mails.forEach(m => {
      ix.push(i);
      via.push("mail");
      key.push(m);
    });
  });
  if (!ix.length) return [];
  const { rows } = await db.query(
    `select s.i, s.via, s.key, p.id, p.kind, p.crm_id
    from unnest($1::int[], $2::text[], $3::text[]) as s(i, via, key)
    join (select id, kind, crm_id, 'linkedin' as via, ${LI("linkedin_url")} as key from crm_person where removed_at is null and nullif(btrim(linkedin_url), '') is not null
      union all select b.id, b.kind, b.crm_id, 'linkedin', k.key from (select k0.id, ${LI("k0.url")} as key from (${keptLinksSql()}) k0) k
        join crm_person b on b.id = k.id where k.key = any($3::text[]) and b.removed_at is null and nullif(btrim(b.linkedin_url), '') is null
      union all select p.id, p.kind, p.crm_id, 'mail', ${MAIL("e")} from crm_person p,
        jsonb_array_elements_text(case when jsonb_typeof(p.emails) = 'array' then p.emails else '[]'::jsonb end) e where p.removed_at is null) p
      on p.via = s.via and p.key = s.key
    order by s.i, s.via, p.id`,
    [ix, via, key]
  );
  return rows;
}

/** The persons of the copy, not removed, with the same name words as a searched person (read again in JS): rows { i, id, kind, crmId, name, refs }. */
async function sameName(db, wanted) {
  if (!wanted.length) return [];
  const { rows } = await db.query(
    `select c.i, p.id, p.kind, p.crm_id, p.name_search, p.raw_technical #> '{attributes,references}' as refs
    from unnest($1::int[], $2::text[], $3::text[]) as c(i, a, b)
    cross join lateral (select * from crm_person p where p.removed_at is null and p.name_search like '%' || c.a || '%' and p.name_search like '%' || c.b || '%' limit ${MAX_CANDIDATES}) p`,
    [wanted.map(w => w.i), wanted.map(w => w.a), wanted.map(w => w.b)]
  );
  return rows;
}
const longest = words => [...new Set(words)].sort((x, y) => y.length - x.length || (x < y ? -1 : 1));

/**
 * Which of these searched people are the same as a person of the copy. `people`: [{ ref, name, linkedin, mails, employer }] (parseCheck).
 * -> { checked, linked, doubtful, results: [{ ref, links: [{ id, kind, crmNumber, via }], doubtful: [{ pair, id, kind, crmNumber, why }] }] }
 * Writes link rows and waiting-pair rows; a second call with the same people writes nothing new.
 */
export async function checkPeople(db, people, by) {
  const t0 = performance.now();
  await ensureState(db);
  const keys = await keysOf(db, people);
  const [shared, stored] = await Promise.all([
    sharedAddress(db, keys),
    rowsOf(
      db,
      keys.flatMap(k => k.hashes.flatMap(h => ["l", "d", "p"].map(t => prefixOf(t, h))))
    )
  ]);
  const rowsOfPerson = (i, type) =>
    stored.filter(r => keys[i].hashes.some(h => r.key.startsWith(`${prefixOf(type, h)}.`)));
  const live = shared.map(r => linkOf(r, r.via));
  const known = [...new Set([...shared.map(r => r.id), ...stored.filter(r => r.value.copy).map(r => r.value.copy)])];
  const present = new Map(
    (known.length
      ? (
          await db.query("select id, kind, crm_id from crm_person where id = any($1::text[]) and removed_at is null", [
            known
          ])
        ).rows
      : []
    ).map(r => [r.id, r])
  );

  /* a recruiter's answer on this person and this person of the copy, or undefined */
  const answerOf = (i, copy) => rowsOfPerson(i, "d").find(r => r.value.copy === copy)?.value.decision;
  const linksOf = people.map((_, i) => {
    const out = new Map();
    shared.forEach((r, j) => {
      if (r.i === i && !out.has(r.id) && answerOf(i, r.id) !== "two") out.set(r.id, live[j]);
    });
    for (const r of rowsOfPerson(i, "d"))
      if (r.value.decision === "same" && present.has(r.value.copy) && !out.has(r.value.copy))
        out.set(r.value.copy, linkOf(present.get(r.value.copy), "decision"));
    for (const r of rowsOfPerson(i, "l"))
      if (present.has(r.value.copy) && !out.has(r.value.copy) && answerOf(i, r.value.copy) !== "two")
        out.set(r.value.copy, linkOf(present.get(r.value.copy), r.value.via));
    return [...out.values()];
  });

  const wanted = [];
  people.forEach((p, i) => {
    const w = p.name ? nameOf(p.name) : null;
    if (!linksOf[i].length && w && p.employer && employerKey(p.employer)) {
      const [a, b = a] = longest(w);
      wanted.push({ i, a, b });
    }
  });
  const doubtfulOf = people.map(() => []);
  for (const r of await sameName(db, wanted)) {
    const p = people[r.i],
      w = nameOf(p.name),
      theirs = nameWords(r.nameSearch);
    const employer = currentEmployer(r.refs);
    if (!employer || nameKey(theirs) !== nameKey(w) || employerKey(employer) !== employerKey(p.employer)) continue;
    if (rowsOfPerson(r.i, "d").some(d => d.value.copy === r.id && d.value.decision === "two")) continue;
    doubtfulOf[r.i].push(r);
  }

  const now = new Date().toISOString();
  const linkRows = shared.map(r => [
    rowKey("l", hash(`${r.via === "linkedin" ? "li" : "ma"}:${r.key}`), r.id),
    { copy: r.id, via: r.via, at: now }
  ]);
  const pairRows = [],
    doubtful = [];
  doubtfulOf.forEach((list, i) =>
    list.forEach(r => {
      const waiting = rowsOfPerson(i, "p").find(x => x.value.copy === r.id);
      const key = waiting ? waiting.key : rowKey("p", keys[i].hashes[0], r.id);
      pairRows.push([key, { copy: r.id, ref: people[i].ref, keys: keys[i].hashes, why: WHY, at: now }]);
      doubtful.push({
        i,
        id: r.id,
        pair: `${r.id}~${key.slice(PREFIX.length + 2, HEAD)}`,
        kind: r.kind,
        crmId: r.crmId
      });
    })
  );
  /* a link by a shared address draws one line at once, and waits for a recruiter as a pair to merge: why "mail" or "linkedin", linked true */
  linksOf.forEach((list, i) =>
    list.forEach(l => {
      if (l.via === "decision" || answerOf(i, l.id)) return;
      const waiting = rowsOfPerson(i, "p").find(x => x.value.copy === l.id);
      pairRows.push([
        waiting ? waiting.key : rowKey("p", keys[i].hashes[0], l.id),
        { copy: l.id, ref: people[i].ref, keys: keys[i].hashes, why: [l.via], linked: true, at: now }
      ]);
    })
  );
  /* a linked person's look-alike pairs with another person of the copy leave the list */
  const stale = people.flatMap((_, i) =>
    rowsOfPerson(i, "p")
      .filter(r => linksOf[i].length && !linksOf[i].some(l => l.id === r.value.copy))
      .map(r => r.key)
  );
  await Promise.all([
    insertRows(db, linkRows, by, false),
    insertRows(db, pairRows, by, true),
    stale.length ? db.query("delete from app_state where key = any($1::text[])", [stale]) : null
  ]);

  const results = people.map((p, i) => ({
    ref: p.ref,
    links: linksOf[i],
    doubtful: doubtful
      .filter(d => d.i === i)
      .map(d => ({
        pair: d.pair,
        id: d.id,
        kind: d.kind === "resource" ? "consultant" : "candidate",
        crmNumber: d.crmId,
        why: WHY
      }))
  }));
  const out = {
    checked: people.length,
    linked: results.filter(r => r.links.length).length,
    doubtful: results.reduce((n, r) => n + r.doubtful.length, 0),
    results
  };
  doublesLog("check", "ok", { ms: since(t0), people: out.checked, linked: out.linked, doubtful: out.doubtful });
  return out;
}

/* ---- list: the pairs waiting for a recruiter ---- */

/** True when app_state exists (a read never makes it). */
const stateExists = async db =>
  stateIsMade(db) || (await db.query("select to_regclass('app_state') as t")).rows[0].t !== null;

/** The pairs waiting, oldest first, paged and counted: { total, offset, limit, pairs: [{ pair, ref, copy: PersonLine, employer, why, at }] }. `refs` keeps the pairs of those searched people. */
export async function listPairs(db, { offset, limit, refs }) {
  const t0 = performance.now();
  if (!(await stateExists(db))) {
    doublesLog("list", "empty", { ms: since(t0) });
    return { total: 0, offset, limit, pairs: [] };
  }
  const where = `left(s.key, ${PREFIX.length + 2}) = '${PREFIX}p.' and ($1::text[] is null or s.value->>'ref' = any($1::text[]))`;
  const from = `from app_state s join crm_person p on p.id = s.value->>'copy' and p.removed_at is null where ${where}`;
  const [
    {
      rows: [c]
    },
    { rows }
  ] = await Promise.all([
    db.query(`select count(*) as n ${from}`, [refs]),
    db.query(
      withFileLink(
        `select s.key, s.value, ${LINE_COLUMNS}, p.raw_technical #> '{attributes,references}' as refs ${from} order by array_position($1::text[], s.value->>'ref'), s.value->>'at', s.key offset $2 limit $3`,
        true
      ),
      [refs, offset, limit]
    ) /* lane person-linkedin: + the file link of the lines answered (app_state is in this FROM) */
  ]);
  const names = await namesOf(
    db,
    rows.map(r => r.mainManagerId)
  );
  const pairs = rows.map(r => ({
    pair: `${r.value.copy}~${r.key.slice(PREFIX.length + 2, HEAD)}`,
    ref: r.value.ref,
    copy: personLine(r, names),
    employer: currentEmployer(r.refs),
    why: r.value.why,
    linked: r.value.linked === true,
    at: r.value.at
  }));
  doublesLog("list", "ok", { ms: since(t0), total: c.n, returned: pairs.length });
  return { total: c.n, offset, limit, pairs };
}

/* ---- decide: a recruiter's answer on one pair ---- */

/** The name of the team member signed in as this account (member.identity), or null when there is none. */
async function nameOfMember(db, by) {
  if (!by || (await db.query("select to_regclass('member') as t")).rows[0].t === null) return null;
  return (
    (
      await db.query(
        "select name from member where identity = $1 and identity_kind <> 'local-removed' order by id limit 1",
        [String(by)]
      )
    ).rows[0]?.name ?? null
  );
}

/** Records "same" or "two" for a pair that was proposed. -> { ok, pair, decision, already?, link? }. Throws NotPending (nobody proposed it, or the person is removed) or Conflict (answered the other way). */
export async function decidePair(db, pair, decision, by) {
  const t0 = performance.now();
  await ensureState(db);
  const m = PAIR.exec(pair);
  if (!m) throw new Invalid("pair", "pair is the text of a pair of the list");
  const [, copyId, h] = m;
  const [waiting, answered] = await Promise.all([rowsOf(db, [prefixOf("p", h)]), rowsOf(db, [prefixOf("d", h)])]);
  const mine = (rows, type) => rows.find(r => r.key === rowKey(type, h, copyId));
  const fail = (code, err) => {
    doublesLog("decide", code, { ms: since(t0) });
    return err;
  };
  const person = (
    await db.query("select id, kind, crm_id from crm_person where id = $1 and removed_at is null", [copyId])
  ).rows[0];
  const link = decision === "same" && person ? linkOf(person, "decision") : undefined;
  const prior = mine(answered, "d");
  if (prior) {
    if (prior.value.decision !== decision) throw fail("conflict", new Conflict(prior.value.decision));
    doublesLog("decide", "ok", { ms: since(t0), already: 1 });
    return { ok: true, pair, decision, already: true, ...(link ? { link } : {}) };
  }
  const row = mine(waiting, "p");
  if (!row || !person) throw fail("not-found", new NotPending());
  const now = new Date().toISOString(),
    hashes = [...new Set([h, ...(row.value.keys ?? [])])],
    who = await nameOfMember(db, by);
  await db.transaction(async tx => {
    await tx.query(
      `insert into app_state (key, value, updated_by) select k, $2::jsonb, $3 from unnest($1::text[]) k on conflict (key) do nothing`,
      [
        hashes.map(x => rowKey("d", x, copyId)),
        JSON.stringify({
          copy: copyId,
          decision,
          outcome: decision === "same" ? "merged" : "two people",
          by: who,
          at: now
        }),
        by ?? null
      ]
    );
    /* this pair leaves the list; on "same" every other pair of this person leaves it too (the person is known now) */
    await tx.query("delete from app_state where key = any($1::text[]) or left(key, $3) = any($2::text[])", [
      hashes.map(x => rowKey("p", x, copyId)),
      decision === "same" ? hashes.map(x => prefixOf("p", x)) : [],
      HEAD
    ]);
  });
  doublesLog("decide", "ok", { ms: since(t0) });
  return { ok: true, pair, decision, ...(link ? { link } : {}) };
}
