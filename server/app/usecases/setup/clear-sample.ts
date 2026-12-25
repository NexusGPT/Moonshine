/* Clears the sample agency, all of it invented (what scripts/seed-sample.ts wrote, and what its services brought), so the installation goes on as if it had
   started empty. From the screens' documents: its need, that need's criteria, searches, conversations, sequence and document, its
   people with their notes wherever they were put, and its tasks. From the CRM copy: its lines in every table (crm-copy/drop-sample.ts).
   And its mark (start.ts): from the next call on, the sample services refuse. Everything a person of this installation made stays:
   their needs and what belongs to them, the people they found or added, their own tasks; and every line a real CRM brought.

   Two ways lead here: "Clear sample data" on Home, and the first whole copy of a CRM an administrator started after reading that
   the sample leaves (crm-copy/engine.ts).

   What is the sample's, and nothing else:
     a need      seed "sample" (the seed marks it)
     a person    sample-people.ts
     a criterion one of the document "data", which only the sample writes; one a person added is kept elsewhere (x.spec, _add)
     a task      equal in title and line to a task of sample/state/x.tasks.json (a task has no id)
     a sequence  the seed's id; a conversation with a person of the sample
     a run       its own document says that the sample people search answered it. The search a person wrote stays, as one that never ran
   The searches run on the sample need go with it. A task, a sequence or a conversation with a person of their own that somebody
   put on it stays, and is of no need from then on.
   A document names a need by its place in x.needs, so the places after a cleared need move up in every document that points at one.
   A document left with nothing stays, empty: a tab that was open keeps what it read, and saves it whole over a document that is
   gone, while over an empty one it takes away what left (public/app/ui/store.ts mergeIn). An empty one is no record (CLEARED_BY).
   One transaction, the rows locked: all of it or none. What the server remembers of the copy is forgotten after it. */

import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "../../../settings/load.ts";
import { dropSample } from "../../crm-copy/drop-sample.ts";
import { forgetKept } from "../../crm-copy/read/kept.ts";
import { SAMPLE_CONNECTOR } from "../../crm-copy/sources.ts";
import type { Database, Queryable, Rows } from "../../db/database.ts";
import { forgetIndex } from "../../match/store.ts";
import { inventedIds, sampleAmong } from "./sample-people.ts";
import { CLEARED_BY, MARK } from "./start.ts";

export type Fields = { [field: string]: unknown };
/** who is in a need: a person, or an entry that names one */
type Named = string | number | { who?: unknown; id?: unknown } | null;
export type Need = Fields & { seed?: unknown; people?: Named[]; added?: Named[]; gone?: Named[] };
/** an item that names a need by its place */
export type Item = Fields & { need?: unknown };
/** a search, with the people its runs listed */
export type Searched = Item & {
  run?: ({ id?: unknown; people?: unknown[] } & Fields) | null;
  pdlPeople?: Array<{ id?: unknown } | null>;
  blines?: Array<{ id?: unknown } | null>;
  ids?: unknown[];
};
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
  "x.searches"?: Searched[] | null;
  "x.tasks"?: Task[] | null;
  "x.inbox"?: ({ c: Record<string, Thread>; made?: Started[] } & Fields) | null;
  "x.sequences"?: Sequences | null;
  "x.spec"?: Fields | null;
  "x.model"?: ({ ids?: unknown[]; so?: unknown[]; w?: Fields } & Fields) | null;
  data?:
    | ({
        people?: Array<{ id?: unknown; bo?: { id?: unknown } | null } | null>;
        criteria?: Array<{ id?: unknown }>;
      } & Fields)
    | null;
  "ui.person"?: Fields | null;
  /** the people typed by hand */
  "ui.people"?: ({ added?: Array<{ id?: unknown } | null> } & Fields) | null;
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
const KEYS = [
  "data",
  "x.needs",
  "x.searches",
  "x.tasks",
  "x.inbox",
  "x.sequences",
  "x.spec",
  "x.model",
  "x.ui",
  "ui.needpage",
  "ui.person",
  "ui.people"
];
const RUNS = "@server/people-run.";
const sampleNeed = (n: Need | null) => n?.seed === "sample";
const filled = (o: object) => Object.keys(o).length > 0;
const only = <V>(o: Record<string, V>, keep: (key: string, value: V) => boolean): Record<string, V> =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => keep(k, v)));

const taskKey = (t: Task) => `${t.t}\n${t.s}`;
const seededTasks = () =>
  new Set<string>(JSON.parse(readFileSync(path.join(ROOT, "sample/state/x.tasks.json"), "utf8")).d.map(taskKey));

/** What the database knows of the sample beside the documents. */
export type Known = {
  /** its tasks (taskKey) */
  tasks?: Set<string>;
  /** its people in the CRM copy, by key */
  lines?: Iterable<string>;
  /** the runs its people search answered */
  runs?: Set<string>;
};
/** The people of `list`, however it names them, without the sample's. */
const without = <T extends Named>(list: T[], isSample: (who: unknown) => boolean) =>
  list.filter(p => !isSample(p && typeof p === "object" ? p.who || p.id : p));
/** What a run leaves on its search, as it was before. A field left undefined is not stored. */
const NEVER_RAN = {
  run: undefined,
  runKey: undefined,
  runIn: undefined,
  readAt: undefined,
  last: undefined,
  pdlMiss: undefined,
  found: 0,
  fresh: 0
};
/** A search a person wrote, as if the sample had never answered it. */
function unanswered(s: Searched, isSample: (who: unknown) => boolean, runs: Set<string>): Searched {
  const theirs = {
    ...s,
    ...(s.pdlPeople ? { pdlPeople: without(s.pdlPeople, isSample) } : {}),
    ...(s.blines ? { blines: without(s.blines, isSample) } : {}),
    ...(s.ids ? { ids: s.ids.filter(id => !isSample(id)) } : {})
  };
  if (!runs.has(String(s.run?.id))) return theirs;
  /* a list it also has from a real service is theirs */
  const listed = theirs.pdlPeople?.length;
  return { ...theirs, ...NEVER_RAN, ...(listed ? { found: listed } : { pdlPeople: undefined, pdl: undefined }) };
}

/**
 * The documents without the sample, from the documents: { <key>: the new inner document }, and the keys of those that hold nothing
 * any more. Only the documents given are answered. Pure.
 */
export function withoutSample(
  docs: Docs,
  found: Found,
  { tasks = new Set(), lines, runs = new Set() }: Known
): { docs: Docs; found: Record<string, Fields>; empty: Set<string> } {
  const isSample = sampleAmong(docs, found, lines);
  const empty = new Set<string>();
  const needs = docs["x.needs"] ?? [];
  /* the need, the criteria and the Home figures of "data" are the seed's own, where the seed was written */
  const seeded =
    needs.some(sampleNeed) || (docs.data?.people ?? []).some(p => /^sample-/.test(String(p?.id)) && isSample(p?.id));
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
  /** `left`: how much the document still holds */
  const put = <K extends keyof Docs>(key: K, d: Docs[K], left: unknown[] | object) => {
    out[key] = d;
    if (!Object.keys(left).length) empty.add(key);
  };
  if (docs["x.needs"]) {
    const kept = needs
      .filter(n => !sampleNeed(n))
      .map(
        (n, i) =>
          n && {
            ...n,
            i,
            ...(n.people ? { people: without(n.people, isSample) } : {}),
            ...(n.added ? { added: without(n.added, isSample) } : {}),
            ...(n.gone ? { gone: without(n.gone, isSample) } : {})
          }
      );
    put("x.needs", kept, kept);
  }
  if (docs["x.searches"]) {
    const kept = docs["x.searches"].filter(s => !ofSample(s)).map(s => unanswered(moved(s), isSample, runs));
    put("x.searches", kept, kept);
  }
  if (docs["x.tasks"]) {
    const kept = docs["x.tasks"].filter(t => !tasks.has(taskKey(t))).map(moved);
    put("x.tasks", kept, kept);
  }
  if (docs["x.inbox"]?.c) {
    const { made } = docs["x.inbox"],
      started = new Map((made ?? []).map(m => [m.id, m.who]));
    const kept = only(docs["x.inbox"].c, (id, t) => {
        const who = t.who ?? started.get(id);
        return !isSample(who) && !(who == null && ofSample(t));
      }),
      c = Object.fromEntries(Object.entries(kept).map(([k, t]) => [k, moved(t)]));
    const mine = made ? { made: made.filter(m => typeof m.id === "string" && m.id in c).map(moved) } : {};
    put("x.inbox", { ...docs["x.inbox"], c, ...mine }, c);
  }
  const S = docs["x.sequences"];
  if (S?.list) {
    const mine = S.list.filter(s => !(ofSample(s) && s.id === SEEDED_SEQUENCE)),
      ids = new Set(mine.map(s => s.id)),
      enrolled = Object.fromEntries(
        Object.entries(S.enrolled ?? {})
          .filter(([id]) => ids.has(id))
          .map(([id, people]) => [id, people.filter(p => !isSample(p))])
      ),
      runs = Object.fromEntries(
        Object.entries(S.runs ?? {})
          .filter(([id]) => ids.has(id))
          .map(([id, r]) => [id, only(r, p => !isSample(p))])
      ),
      list = mine.map(s => ({ ...moved(s), people: enrolled[s.id]?.length ?? s.people }));
    put("x.sequences", { ...S, list, enrolled, runs }, list);
  }
  const criteria = new Set(seeded ? (docs.data?.criteria ?? []).map(c => c.id) : []),
    own = (id: unknown) => !criteria.has(id);
  if (docs["x.spec"]) {
    const kept = only(docs["x.spec"], own);
    put("x.spec", kept, kept);
  }
  const model = docs["x.model"];
  if (model) {
    const ids = (model.ids ?? []).filter(own);
    put("x.model", { ...model, ids, so: (model.so ?? []).filter(own), w: only(model.w ?? {}, own) }, ids);
  }
  if (docs.data) {
    const people = (docs.data.people ?? []).filter(p => !isSample(p?.id));
    put("data", { ...docs.data, people, ...(seeded ? { need: null, criteria: [], home: {} } : {}) }, people);
  }
  if (docs["ui.person"]) {
    const parts = Object.entries(docs["ui.person"]).map(([part, v]): [string, unknown] => [
      part,
      v && typeof v === "object" && !Array.isArray(v) ? only({ ...v }, k => !isSample(k)) : v
    ]);
    put(
      "ui.person",
      Object.fromEntries(parts),
      parts.filter(([, v]) => v && typeof v === "object" && filled(v))
    );
  }
  const typed = docs["ui.people"];
  if (typed?.added) out["ui.people"] = { ...typed, added: without(typed.added, isSample) };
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
  const kept = Object.fromEntries(Object.entries(found).map(([k, people]) => [k, only(people, id => !isSample(id))]));
  for (const [k, people] of Object.entries(kept)) if (!filled(people)) empty.add(k);
  return { docs: out, found: kept, empty };
}

/** Whether these documents still hold a need or a person of the sample. */
export function holdsSample(docs: Docs, found: Found = {}, lines: Iterable<string> = []): boolean {
  const isSample = sampleAmong(docs, found, lines);
  return (
    (docs["x.needs"] ?? []).some(sampleNeed) ||
    (docs.data?.people ?? []).some(p => isSample(p?.id)) ||
    Object.values(found).some(people => Object.keys(people).some(isSample))
  );
}

const inner = (v: Stored) => (v && typeof v === "object" && v.d !== undefined ? v.d : v);
type Row = { key: string; value: Stored };
const isFound = ({ key }: Row) => key.startsWith("x.found.");
const docsOf = (rows: Row[]) => Object.fromEntries(rows.map(r => [r.key, inner(r.value)]));
/** The sample CRM's people in the copy, whether a list still shows them or not. */
async function sampleLines(db: Queryable): Promise<string[]> {
  const { rows: made } = await db.query("select 1 as made where to_regclass('crm_person') is not null");
  if (!made.length) return [];
  const { rows }: Rows<{ id: string }> = await db.query(
    "select id from crm_person where raw_list ->> 'connector' = $1",
    [SAMPLE_CONNECTOR]
  );
  return rows.map(r => r.id);
}

/** Whether a sample need, person or client is still there, for the sentence that says the sample leaves. */
export async function sampleHere(db: Queryable): Promise<boolean> {
  const { rows: made } = await db.query("select 1 as made where to_regclass('crm_company') is not null");
  if (made.length) {
    /* the clients first, as ensureCrmCopy takes the tables: the other way round, the two can wait for each other */
    const { rows } = await db.query(
      `select 1 as here where exists (select 1 from crm_company where raw ->> 'connector' = $1 and removed_at is null)
         or exists (select 1 from crm_person where raw_list ->> 'connector' = $1 and removed_at is null)`,
      [SAMPLE_CONNECTOR]
    );
    if (rows.length) return true;
  }
  /* of the people found, only the records under an id of the sample: a document of them is large */
  const { rows }: Rows<Row> = await db.query(
    `select key, value from app_state where key in ('x.needs', 'data')
     union all select key, jsonb_build_object('d', (select jsonb_object_agg(id, coalesce(value -> 'd', value) -> id)
         from unnest($1::text[]) id where coalesce(value -> 'd', value) ? id))
       from app_state where key ~ '^x\\.found\\.[0-9]+$' and coalesce(value -> 'd', value) ?| $1::text[]`,
    [inventedIds()]
  );
  return holdsSample(docsOf(rows.filter(r => !isFound(r))), docsOf(rows.filter(isFound)), await sampleLines(db));
}

/** Clears the sample in the caller's transaction; answers how many documents changed. The copy's tables are locked before the
    documents, the order in which erase.ts takes them. */
export async function clearSampleIn(tx: Queryable, by: string | null): Promise<number> {
  const lines = await sampleLines(tx);
  await dropSample(tx);
  await tx.query("delete from app_state where key = $1", [MARK]);
  /* its planted duplicate pair, and the document of its need: rows the seed wrote and nobody has changed since */
  await tx.query("delete from app_state where updated_by = $1 and left(key, 20) = '@server/crm-doubles.'", [SEEDED_BY]);
  const { rowCount: noted } = await tx.query(
    `update app_state set value = jsonb_set(value, '{d}', '{"blocks": [], "notes": [], "files": []}'), updated_at = now(), updated_by = $2
     where updated_by = $1 and left(key, 8) = 'needdoc.'`,
    [SEEDED_BY, CLEARED_BY]
  );
  const { rows: ran }: Rows<{ id: string }> = await tx.query(
    `select substr(key, length($1) + 1) as id from app_state
     where left(key, length($1)) = $1 and key !~ '\\.p[0-9]+$' and value ->> 'source' = $2`,
    [RUNS, SAMPLE_CONNECTOR]
  );
  const runs = new Set(ran.map(r => r.id));
  if (runs.size)
    await tx.query(
      "delete from app_state where left(key, length($1)) = $1 and split_part(substr(key, length($1) + 1), '.', 1) = any($2::text[])",
      [RUNS, [...runs]]
    );
  const { rows }: Rows<Row> = await tx.query(
    `select key, value from app_state where key = any($1::text[]) or key ~ '^x\\.found\\.[0-9]+$' order by key for update`,
    [KEYS]
  );
  const docs = docsOf(rows.filter(r => !isFound(r))),
    found = docsOf(rows.filter(isFound));
  if (!runs.size && !holdsSample(docs, found, lines)) return noted;
  const out = withoutSample(docs, found, { tasks: seededTasks(), lines, runs });
  const next = new Map(Object.entries({ ...out.docs, ...out.found }));
  let changed = noted;
  for (const { key, value: was } of rows) {
    const d = next.get(key);
    if (d === undefined || JSON.stringify(d) === JSON.stringify(inner(was))) continue;
    await tx.query("update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1", [
      key,
      JSON.stringify(was && typeof was === "object" && "d" in was ? { ...was, d } : d),
      out.empty.has(key) ? CLEARED_BY : by
    ]);
    changed++;
  }
  return changed;
}

/** Clears the sample; answers how many documents changed. */
export async function clearSample(db: Pick<Database, "transaction">, by: string): Promise<{ cleared: number }> {
  const cleared = await db.transaction(tx => clearSampleIn(tx, by));
  /* no run of a copy tells these two that its lines changed */
  forgetKept(db);
  forgetIndex();
  return { cleared };
}
