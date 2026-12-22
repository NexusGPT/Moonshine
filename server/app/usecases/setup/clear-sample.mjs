/* Clears the sample agency's own records from the screens' documents (what scripts/seed-sample.mjs wrote): its need, that need's
   searches, conversations, sequence and document, its ten people with their notes, and its tasks. Everything a person of
   this installation made stays: their needs and what belongs to them, the people they found or added, their own tasks.

   What is the sample's, and nothing else:
     a need      seed "sample" (the seed marks it)
     a person    id "sample-<n>" (a person a search finds has another id, the same invented name included)
     a task      equal in title and line to a task of sample/state/x.tasks.json (a task has no id)
   A document names a need by its place in x.needs, so the places after a cleared need move up in every document that points at one.
   A document left with nothing is deleted: the pages then start as on an installation that never had a sample.
   The seed's mark stays, so no start writes the sample again. The CRM copy's tables are not touched: the sample CRM's clients
   leave when another CRM's first whole copy is done (crm-copy/contract-copy.mjs).
   One transaction, the rows locked: all of it or none. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../../../settings/load.mjs";

/** @typedef {{ [field: string]: unknown }} Fields */
/** @typedef {Fields & { seed?: unknown, added?: Array<{ id?: unknown }> }} Need */
/** @typedef {Fields & { need?: unknown }} Item an item that names a need by its place */
/** @typedef {Item & { t?: unknown, s?: unknown }} Task */
/** @typedef {Item & { who?: unknown }} Thread */
/** @typedef {Item & { id: string, people?: number }} Sequence */
/** @typedef {{ list: Sequence[], enrolled?: Record<string, string[]>, runs?: Record<string, Fields> } & Fields} Sequences */
/** @typedef {{
 *   "x.needs"?: Array<Need | null> | null,
 *   "x.searches"?: Item[] | null,
 *   "x.tasks"?: Task[] | null,
 *   "x.inbox"?: ({ c: Record<string, Thread> } & Fields) | null,
 *   "x.sequences"?: Sequences | null,
 *   data?: ({ people?: Array<{ id?: unknown } | null> } & Fields) | null,
 *   "ui.person"?: Fields | null,
 *   "ui.needpage"?: ({ cal?: Fields } & Fields) | null,
 *   "x.ui"?: ({ open?: unknown } & Fields) | null
 * }} Docs the documents of the screens, by key */
/** @typedef {Record<string, Fields>} Found the documents x.found.<k>, by key: each person found, by id */
/** A stored document, in its envelope (d) or bare. @typedef {Fields & { d?: Fields }} Stored */
/** @typedef {{ query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<{ key: string, value: Stored }> }> }} Tx */

const SEEDED_BY = "seed-sample";
const KEYS = ["data", "x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "ui.person", "ui.needpage", "x.ui"];
/** @param {unknown} id */
export const samplePerson = id => /^(id:)?sample-\d+$/.test(String(id));
const sampleNeed = (/** @type {Need | null} */ n) => n?.seed === "sample";
const filled = (/** @type {object} */ o) => Object.keys(o).length > 0;
/** @template V @param {Record<string, V>} o @param {(key: string, value: V) => boolean} keep @returns {Record<string, V>} */
const only = (o, keep) => Object.fromEntries(Object.entries(o).filter(([k, v]) => keep(k, v)));

const taskKey = (/** @type {Task} */ t) => `${t.t}\n${t.s}`;
const seededTasks = () =>
  new Set(JSON.parse(readFileSync(path.join(ROOT, "sample/state/x.tasks.json"), "utf8")).d.map(taskKey));

/** The documents without the sample, from the documents: { <key>: the new inner document, or null when nothing is left }. Only the
    documents given are answered. Pure. @param {Docs} docs @param {Found} found @param {Set<string>} tasks
    @returns {{ docs: Docs, found: Record<string, Fields | null> }} */
export function withoutSample(docs, found, tasks) {
  const needs = docs["x.needs"] ?? [];
  /* the new place of each need, null for a cleared one */
  let next = 0;
  const place = needs.map(n => (sampleNeed(n) ? null : next++));
  /** @param {unknown} v the place an item names: a number, or a number written as text; anything else names no need */
  const at = v => (typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v)) ? Number(v) : null);
  const ofSample = (/** @type {Item} */ x) => {
    const i = at(x.need);
    return i !== null && place[i] === null;
  };
  /** @template {Item} T @param {T} x @returns {T} */
  const moved = x => {
    const i = at(x.need);
    return i === null || place[i] === undefined ? x : { ...x, need: place[i] };
  };
  /** @type {Docs} */
  const out = {};
  if (docs["x.needs"]) {
    const kept = needs
      .filter(n => !sampleNeed(n))
      .map((n, i) => n && { ...n, i, ...(n.added ? { added: n.added.filter(a => !samplePerson(a?.id)) } : {}) });
    out["x.needs"] = kept.length ? kept : null;
  }
  if (docs["x.searches"]) {
    const kept = docs["x.searches"].filter(s => !ofSample(s)).map(moved);
    out["x.searches"] = kept.length ? kept : null;
  }
  if (docs["x.tasks"]) {
    const kept = docs["x.tasks"].filter(t => !ofSample(t) && !tasks.has(taskKey(t))).map(moved);
    out["x.tasks"] = kept.length ? kept : null;
  }
  if (docs["x.inbox"]?.c) {
    const kept = only(docs["x.inbox"].c, (_, t) => !ofSample(t) && !samplePerson(t.who)),
      c = Object.fromEntries(Object.entries(kept).map(([k, t]) => [k, moved(t)]));
    out["x.inbox"] = filled(c) ? { ...docs["x.inbox"], c } : null;
  }
  const S = docs["x.sequences"];
  if (S?.list) {
    const mine = S.list.filter(s => !ofSample(s)),
      ids = new Set(mine.map(s => s.id)),
      enrolled = Object.fromEntries(
        Object.entries(S.enrolled ?? {})
          .filter(([id]) => ids.has(id))
          .map(([id, people]) => [id, people.filter(p => !samplePerson(p))])
      ),
      runs = Object.fromEntries(
        Object.entries(S.runs ?? {})
          .filter(([id]) => ids.has(id))
          .map(([id, r]) => [id, only(r, p => !samplePerson(p))])
      ),
      list = mine.map(s => ({ ...moved(s), people: enrolled[s.id]?.length ?? s.people }));
    out["x.sequences"] = list.length ? { ...S, list, enrolled, runs } : null;
  }
  if (docs.data) {
    const people = (docs.data.people ?? []).filter(p => !samplePerson(p?.id));
    /* the need, its criteria and the Home figures of this document are the sample's own */
    out.data = people.length ? { ...docs.data, people, need: null, criteria: [], home: {} } : null;
  }
  if (docs["ui.person"])
    out["ui.person"] = Object.fromEntries(
      Object.entries(docs["ui.person"]).map(([part, v]) => [
        part,
        v && typeof v === "object" && !Array.isArray(v) ? only({ ...v }, k => !samplePerson(k)) : v
      ])
    );
  const page = docs["ui.needpage"];
  if (page?.cal)
    out["ui.needpage"] = {
      ...page,
      cal: Object.fromEntries(
        Object.entries(page.cal).flatMap(([k, v]) => {
          const i = at(k);
          if (i === null || place[i] === undefined) return [[k, v]];
          return place[i] === null ? [] : [[String(place[i]), v]];
        })
      )
    };
  if (docs["x.ui"]) {
    const i = at(docs["x.ui"].open),
      to = i === null ? null : place[i];
    if (i !== null) out["x.ui"] = { ...docs["x.ui"], open: to ?? 0, ...(to == null ? { openKey: "" } : {}) };
  }
  return {
    docs: out,
    found: Object.fromEntries(
      Object.entries(found).map(([k, people]) => {
        const kept = only(people, id => !samplePerson(id));
        return [k, filled(kept) ? kept : null];
      })
    )
  };
}

/** Whether these documents still hold a need or a person of the sample. @param {Docs} docs */
export const holdsSample = docs =>
  (docs["x.needs"] ?? []).some(sampleNeed) || (docs.data?.people ?? []).some(p => samplePerson(p?.id));

const inner = (/** @type {Stored} */ v) => (v && typeof v === "object" && v.d !== undefined ? v.d : v);

/** Clears the sample; answers how many documents changed. @param {{ transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }} db @param {string} by */
export const clearSample = (db, by) =>
  db.transaction(async (/** @type {Tx} */ tx) => {
    const { rows } = await tx.query(
      `select key, value from app_state where key = any($1::text[]) or key ~ '^x\\.found\\.[0-9]+$' order by key for update`,
      [KEYS]
    );
    const envelopes = new Map(rows.map(r => [r.key, r.value]));
    const split = (/** @type {boolean} */ found) =>
      Object.fromEntries(rows.filter(r => r.key.startsWith("x.found.") === found).map(r => [r.key, inner(r.value)]));
    const docs = split(false);
    if (!holdsSample(docs)) return { cleared: 0 };
    const out = withoutSample(docs, split(true), seededTasks()),
      next = { ...out.docs, ...out.found };
    for (const [key, d] of Object.entries(next)) {
      if (d === null) await tx.query("delete from app_state where key = $1", [key]);
      else {
        const was = envelopes.get(key),
          value = was && typeof was === "object" && "d" in was ? { ...was, d } : d;
        await tx.query("update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1", [
          key,
          JSON.stringify(value),
          by
        ]);
      }
    }
    /* the sample need's own document and its planted duplicate pair: rows the seed wrote and nobody has changed since */
    await tx.query(
      "delete from app_state where updated_by = $1 and (left(key, 8) = 'needdoc.' or left(key, 20) = '@server/crm-doubles.')",
      [SEEDED_BY]
    );
    return { cleared: Object.keys(next).length };
  });
