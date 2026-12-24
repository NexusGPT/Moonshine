/* The sample CRM connector (kind crm, docs/connectors/crm.md): the five functions of the contract, the optional
   views() and viewPeople({ id, after? }) (views.ts), over invented files (files.ts). It needs no key and makes no outside call.
   Beyond the contract:
     writeInterviewRecord({ personId, needId, notes }) -> { recordId, recordedAt, sample: true }
                                                    an interview record kept in this process's memory only: getPerson
                                                    shows it first in the history (kind "interview"); nothing is written
     undoRecord(recordId) -> { ok: true } | { ok: false, error: { code, message, field } }
                                                    takes it back within CRM_UNDO_MINUTES (src/contracts)
   The contract's optional write, writeCandidate({ personId, name, fields }) -> { crmId, created }: one candidate record
   per person of Moonshine, crmId "candidate-<personId>". With the app's database it is a row of the table crm_record
   (kind "past candidate", the table's word for a candidate the CRM holds; sample true), so it stays across restarts;
   with no database it is kept in this process's memory. getPerson({ id: crmId }) reads it back.
   The default export is the registry's create({ settings, env, db }); createSample({ now, pageSize, dataDir,
   rosterFile, db }) is the same connector with its clock, page size, files and database given (tests). */

import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import type { Entry } from "./files.ts";
import { ConnectorError, messageOf } from "../../../server/connectors/errors.ts";
import contract from "../../../server/connectors/contracts/crm.ts";
import { CRM_UNDO_MINUTES, crmUndoAllowed } from "../../../src/contracts/envelopes.ts";
import { matchesAllWords } from "./lib/fold.ts";
import { readFiles, historyOf } from "./files.ts";
import { VIEWS } from "./views.ts";
import { productName } from "../../../server/settings/load.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const F = contract.functions;
const CANDIDATE = "candidate-";

/** A row of crm_record as the connector selects it (the server's database answers wire fields, camelCase). */
export type CrmRow = {
  id: string;
  name: string;
  recordedAt?: Date | string | null;
  recorded_at?: Date | string | null;
};
/** The app's database as the sample asks it. */
export type SampleDb = { query: (sql: string, values?: unknown[]) => Promise<{ rows: CrmRow[] }> };
/** A candidate record written by writeCandidate. */
export type Written = { id: string; name: string; recordedAt: string };
/** An interview record kept in memory. */
export type Interview = { recordId: string; personId: string; needId: string; notes: string; recordedAt: string };

/** The input checked against the contract's input shape, or ConnectorError "invalid". */
function input<S extends z.ZodType>(fn: string, schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** One page of `list` from the cursor `after` (the offset, as text). */
function pageOf<T>(list: T[], after: string | undefined, size: number) {
  let from = 0;
  if (after !== undefined) {
    if (!/^\d{1,6}$/.test(after)) throw new ConnectorError("invalid", "after: not a cursor of this connector");
    from = Number(after);
  }
  const to = from + size;
  return { items: list.slice(from, to), next: to < list.length ? String(to) : null };
}

export function createSample({
  now = () => new Date(),
  pageSize = 50,
  dataDir = path.join(HERE, "data"),
  rosterFile = path.join(ROOT, "sample/roster.json"),
  db = null
}: {
  now?: () => Date;
  pageSize?: number;
  dataDir?: string;
  rosterFile?: string;
  db?: SampleDb | null;
} = {}) {
  let files: ReturnType<typeof readFiles> | null = null;
  const data = () => (files ??= readFiles({ dataDir, rosterFile }));
  const records: Interview[] = [];
  let serial = 0;
  const written: Map<string, Written> = new Map();
  const store = db && typeof db.query === "function" ? db : null;

  /** A candidate record written by writeCandidate, as { id, name, recordedAt }, or null. */
  async function writtenOf(id: string) {
    if (!id.startsWith(CANDIDATE)) return null;
    if (!store) return written.get(id) ?? null;
    let rows: CrmRow[];
    try {
      ({ rows } = await store.query("select id, name, recorded_at from crm_record where id = $1", [id]));
    } catch (e) {
      throw new ConnectorError("unavailable", `the sample CRM's table could not be read: ${messageOf(e)}`);
    }
    const r = rows[0];
    if (!r) return null;
    const at = r.recordedAt ?? r.recorded_at;
    return { id: r.id, name: r.name, recordedAt: at ? new Date(at).toISOString() : now().toISOString() };
  }
  const writtenPerson = (w: Written) => ({
    id: w.id,
    name: w.name,
    headline: null,
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: [{ at: w.recordedAt, kind: "created", text: `Candidate record created from ${productName()}` }]
  });

  const entry = (id: string) => {
    const e = data().people.find(p => p.person.id === id);
    if (!e) throw new ConnectorError("not-found", `no person ${id} in the sample CRM`);
    return e;
  };
  const personOf = (e: Entry) => ({
    ...e.person,
    history: [
      ...records
        .filter(r => r.personId === e.person.id)
        .reverse()
        .map(r => ({ at: r.recordedAt, kind: "interview", text: r.notes })),
      ...historyOf(e)
    ]
  });
  const today = () => now().toISOString().slice(0, 10);

  return {
    label: "Sample clients",
    sample: true,
    connect: {
      async test() {
        try {
          data();
          return { state: "connected" };
        } catch (e) {
          files = null;
          return { state: "failed", reason: messageOf(e) };
        }
      }
    },

    async listNeeds(args: unknown) {
      const { state = "open", after } = input("listNeeds", F.listNeeds.input, args);
      return pageOf(
        data().needs.filter(n => state === "all" || n.state === "open"),
        after,
        pageSize
      );
    },
    async getNeed(args: unknown) {
      const { id } = input("getNeed", F.getNeed.input, args);
      const n = data().needs.find(x => x.id === id);
      if (!n) throw new ConnectorError("not-found", `no need ${id} in the sample CRM`);
      return n;
    },
    async listPeople(args: unknown) {
      const { query, after } = input("listPeople", F.listPeople.input, args);
      const people = data().people.filter(e => !query || matchesAllWords(query, e.person.name));
      return pageOf(people.map(personOf), after, pageSize);
    },
    async getPerson(args: unknown) {
      const { id } = input("getPerson", F.getPerson.input, args);
      const w = await writtenOf(id);
      return w ? writtenPerson(w) : personOf(entry(id));
    },
    async listClients(args: unknown) {
      const { after } = input("listClients", F.listClients.input, args);
      return pageOf(data().clients, after, pageSize);
    },
    async views(args: unknown) {
      input("views", F.views.input, args);
      return VIEWS.map(({ id, label }) => ({ id, label }));
    },
    async writeCandidate(args: unknown) {
      const { personId, name } = input("writeCandidate", F.writeCandidate.input, args);
      const crmId = CANDIDATE + personId;
      if (crmId.length > 200) throw new ConnectorError("invalid", "writeCandidate(): personId is too long");
      const recordedAt = now().toISOString();
      if (!store) {
        if (written.has(crmId)) return { crmId, created: false };
        written.set(crmId, { id: crmId, name: name.trim(), recordedAt });
        return { crmId, created: true };
      }
      let rows: { id: string }[];
      try {
        ({ rows } = await store.query(
          "insert into crm_record (id, kind, name, recorded_at, sample) values ($1, 'past candidate', $2, $3, true) on conflict (id) do nothing returning id",
          [crmId, name.trim(), recordedAt]
        ));
      } catch (e) {
        throw new ConnectorError("unavailable", `the sample CRM's table could not be written: ${messageOf(e)}`);
      }
      return { crmId, created: rows.length === 1 };
    },

    async viewPeople(args: unknown) {
      const { id, after } = input("viewPeople", F.viewPeople.input, args);
      const view = VIEWS.find(v => v.id === id);
      if (!view) throw new ConnectorError("not-found", `no view ${id} in the sample CRM`);
      const day = today();
      return pageOf(
        data()
          .people.filter(e => view.test(e, day))
          .map(personOf),
        after,
        pageSize
      );
    },

    async writeInterviewRecord(args: { notes?: unknown; personId?: unknown; needId?: unknown } | null | undefined) {
      const notes = typeof args?.notes === "string" ? args.notes.trim() : "";
      if (!notes) throw new ConnectorError("invalid", "notes: the notes of the interview are empty");
      if (typeof args?.personId !== "string" || typeof args?.needId !== "string")
        throw new ConnectorError("invalid", "personId and needId are texts");
      entry(args.personId);
      if (!data().needs.some(n => n.id === args.needId))
        throw new ConnectorError("not-found", `no need ${args.needId} in the sample CRM`);
      const recordedAt = now().toISOString();
      serial += 1;
      const r = { recordId: `interview-${serial}`, personId: args.personId, needId: args.needId, notes, recordedAt };
      records.push(r);
      return { recordId: r.recordId, recordedAt, sample: true };
    },
    async undoRecord(recordId: string) {
      const i = records.findIndex(r => r.recordId === recordId);
      if (i < 0)
        return {
          ok: false,
          error: { code: "not-found", message: "This interview record no longer exists.", field: "recordId" }
        };
      if (!crmUndoAllowed(records[i].recordedAt, now().toISOString())) {
        return {
          ok: false,
          error: {
            code: "refused",
            message: `An interview record can be undone for ${CRM_UNDO_MINUTES} minutes only.`,
            field: null
          }
        };
      }
      records.splice(i, 1);
      return { ok: true };
    }
  };
}

/* The registry's create({ settings, env, db }): the sample needs only the database, where writeCandidate keeps its rows. */
export default function create({
  db = null
}: {
  db?: SampleDb | null;
  settings?: unknown;
  env?: { [name: string]: string | undefined };
} = {}) {
  return createSample({ db });
}
