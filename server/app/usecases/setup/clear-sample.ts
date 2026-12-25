/* Clears the sample agency (what scripts/seed-sample.ts wrote), so the installation goes on as if it had started empty. From the
   screens' documents: its need, that need's criteria, searches, conversations, sequence and document, its ten people with their
   notes, and its tasks. From the CRM copy: its lines in every table (crm-copy/drop-sample.ts). And its mark (start.ts): from the
   next call on, the sample services refuse. Everything a person of this installation made stays: their needs and what belongs to
   them, the people they found or added, their own tasks; and every line a real CRM brought.

   What is the sample's, and nothing else:
     a need      seed "sample" (the seed marks it)
     a person    id "sample-<n>" (a person a search finds has another id, the same invented name included)
     a criterion one of the document "data", which only the sample writes; one a person added is kept elsewhere (x.spec, _add)
     a task      equal in title and line to a task of sample/state/x.tasks.json (a task has no id)
     a sequence  the seed's id; a conversation with a person of the sample
   The searches run on the sample need go with it. A task, a sequence or a conversation with a person of their own that somebody
   put on it stays, and is of no need from then on.
   A document names a need by its place in x.needs, so the places after a cleared need move up in every document that points at one.
   A document left with nothing is deleted: the pages then start as on an installation that never had a sample.
   One transaction, the rows locked: all of it or none. What the server remembers of the copy is forgotten after it. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../../../settings/load.ts";
import { dropSample } from "../../crm-copy/drop-sample.ts";
import { forgetKept } from "../../crm-copy/read/kept.ts";
import type { Database, Rows } from "../../db/database.ts";
import { forgetIndex } from "../../match/store.ts";
import { MARK } from "./start.ts";

export type Fields = { [field: string]: unknown };
export type Need = Fields & { seed?: unknown; added?: Array<{ id?: unknown }> };
/** an item that names a need by its place */
export type Item = Fields & { need?: unknown };
export type Task = Item & { t?: unknown; s?: unknown };
export type Thread = Item & { who?: unknown };
/** a conversation started by hand: its person is here, and not on its entry */
export type Started = Item & { id?: unknown; who?: unknown };
export type Sequence = Item & { id: string; people?: number };
export type Sequences = {
  list: Sequence[];
  enrolled?: Record<string, string[]>;
  runs?: Record<string, Fields>;
} & Fields;
/** the documents of the screens, by key */
export type Docs = {
  "x.needs"?: Array<Need | null> | null;
  "x.searches"?: Item[] | null;
  "x.tasks"?: Task[] | null;
  "x.inbox"?: ({ c: Record<string, Thread>; made?: Started[] } & Fields) | null;
  "x.sequences"?: Sequences | null;
  "x.spec"?: Fields | null;
  "x.model"?: ({ ids?: unknown[]; so?: unknown[]; w?: Fields } & Fields) | null;
  data?: ({ people?: Array<{ id?: unknown } | null>; criteria?: Array<{ id?: unknown }> } & Fields) | null;
  "ui.person"?: Fields | null;
  "ui.needpage"?: ({ cal?: Fields } & Fields) | null;
  "x.ui"?: ({ open?: unknown } & Fields) | null;
};
/** the documents x.found.<k>, by key: each person found, by id */
export type Found = Record<string, Fields>;
/** A stored document, in its envelope (d) or bare. */
export type Stored = Fields & { d?: Fields };

const SEEDED_BY = "seed-sample";
/** The id of the one sequence the seed writes (sample/state/x.sequences.json). */
const SEEDED_SEQUENCE = "s1";
/** The documents the seed writes that may hold nothing of a person's: a row nobody changed since goes whole. */
const SEEDED = ["ui.person", "x.model", "x.spec"];
const KEYS = ["data", "x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "ui.needpage", "x.ui", ...SEEDED];
export const samplePerson = (id: unknown) => /^(id:)?sample-\d+$/.test(String(id));
const sampleNeed = (n: Need | null) => n?.seed === "sample";
const filled = (o: object) => Object.keys(o).length > 0;
const only = <V>(o: Record<string, V>, keep: (key: string, value: V) => boolean): Record<string, V> =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => keep(k, v)));

const taskKey = (t: Task) => `${t.t}\n${t.s}`;
const seededTasks = () =>
  new Set<string>(JSON.parse(readFileSync(path.join(ROOT, "sample/state/x.tasks.json"), "utf8")).d.map(taskKey));

/**
 * The documents without the sample, from the documents: { <key>: the new inner document, or null when nothing is left }. Only the
 * documents given are answered. Pure.
 */
export function withoutSample(
  docs: Docs,
  found: Found,
  tasks: Set<string>
): { docs: Docs; found: Record<string, Fields | null> } {
  const needs = docs["x.needs"] ?? [];
  /* the new place of each need, null for a cleared one */
  let next = 0;
  const place = needs.map(n => (sampleNeed(n) ? null : next++));
  /** @param v the place an item names: a number, or a number written as text; anything else names no need */
  const at = (v: unknown) => (typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v)) ? Number(v) : null);
  const ofSample = (x: Item) => {
    const i = at(x.need);
    return i !== null && place[i] === null;
  };
  const moved = <T extends Item>(x: T): T => {
    const i = at(x.need);
    return i === null || place[i] === undefined ? x : { ...x, need: place[i] }; /* null on the cleared need */
  };
  const out: Docs = {};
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
    const kept = docs["x.tasks"].filter(t => !tasks.has(taskKey(t))).map(moved);
    out["x.tasks"] = kept.length ? kept : null;
  }
  if (docs["x.inbox"]?.c) {
    const { made } = docs["x.inbox"],
      started = new Map((made ?? []).map(m => [m.id, m.who]));
    const kept = only(docs["x.inbox"].c, (id, t) => {
        const who = t.who ?? started.get(id);
        return !samplePerson(who) && !(who == null && ofSample(t));
      }),
      c = Object.fromEntries(Object.entries(kept).map(([k, t]) => [k, moved(t)]));
    out["x.inbox"] = filled(c)
      ? {
          ...docs["x.inbox"],
          c,
          ...(made ? { made: made.filter(m => typeof m.id === "string" && m.id in c).map(moved) } : {})
        }
      : null;
  }
  const S = docs["x.sequences"];
  if (S?.list) {
    const mine = S.list.filter(s => !(ofSample(s) && s.id === SEEDED_SEQUENCE)),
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
  const criteria = new Set((docs.data?.criteria ?? []).map(c => c.id)),
    own = (id: unknown) => !criteria.has(id);
  if (docs["x.spec"]) {
    const kept = only(docs["x.spec"], own);
    out["x.spec"] = filled(kept) ? kept : null;
  }
  const model = docs["x.model"];
  if (model) {
    const ids = (model.ids ?? []).filter(own);
    out["x.model"] = ids.length
      ? { ...model, ids, so: (model.so ?? []).filter(own), w: only(model.w ?? {}, own) }
      : null;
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

/** Whether these documents still hold a need or a person of the sample. */
export const holdsSample = (docs: Docs) =>
  (docs["x.needs"] ?? []).some(sampleNeed) || (docs.data?.people ?? []).some(p => samplePerson(p?.id));

const inner = (v: Stored) => (v && typeof v === "object" && v.d !== undefined ? v.d : v);

/** Clears the sample; answers how many documents changed. */
export async function clearSample(db: Pick<Database, "transaction">, by: string): Promise<{ cleared: number }> {
  const cleared = await db.transaction(async tx => {
    /* the sample need's own document and its planted duplicate pair too: rows the seed wrote and nobody has changed since */
    await tx.query(
      `delete from app_state where key = $1
         or (updated_by = $2 and (key = any($3::text[]) or left(key, 8) = 'needdoc.' or left(key, 20) = '@server/crm-doubles.'))`,
      [MARK, SEEDED_BY, SEEDED]
    );
    await dropSample(tx);
    const { rows }: Rows<{ key: string; value: Stored }> = await tx.query(
      `select key, value from app_state where key = any($1::text[]) or key ~ '^x\\.found\\.[0-9]+$' order by key for update`,
      [KEYS]
    );
    const envelopes = new Map(rows.map(r => [r.key, r.value]));
    const split = (found: boolean) =>
      Object.fromEntries(rows.filter(r => r.key.startsWith("x.found.") === found).map(r => [r.key, inner(r.value)]));
    const docs = split(false);
    if (!holdsSample(docs)) return 0;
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
    return Object.keys(next).length;
  });
  /* no run of a copy tells these two that its lines changed */
  forgetKept(db);
  forgetIndex();
  return { cleared };
}
