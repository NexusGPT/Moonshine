/* The sample CRM connector (kind crm, docs/connectors/crm.md): the five functions of the contract, the optional
   views() and viewPeople({ id, after? }) (views.mjs), over invented files (files.mjs). It needs no key and makes no outside call.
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
/** @import { z } from "zod" */
/** @import { Entry } from "./files.mjs" */
import { ConnectorError, messageOf } from "../../../server/connectors/errors.mjs";
import contract from "../../../server/connectors/contracts/crm.mjs";
import { CRM_UNDO_MINUTES, crmUndoAllowed } from "../../../src/contracts/envelopes.mjs";
import { matchesAllWords } from "./lib/fold.mjs";
import { readFiles, historyOf } from "./files.mjs";
import { VIEWS } from "./views.mjs";
import { productName } from "../../../server/settings/load.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const F = contract.functions;
const CANDIDATE = "candidate-";

/** A row of crm_record as the connector selects it (the server's database answers wire fields, camelCase).
    @typedef {{ id: string, name: string, recordedAt?: Date | string | null, recorded_at?: Date | string | null }} CrmRow */
/** The app's database as the sample asks it. @typedef {{ query: (sql: string, values?: unknown[]) => Promise<{ rows: CrmRow[] }> }} SampleDb */
/** A candidate record written by writeCandidate. @typedef {{ id: string, name: string, recordedAt: string }} Written */
/** An interview record kept in memory. @typedef {{ recordId: string, personId: string, needId: string, notes: string, recordedAt: string }} Interview */

/** The input checked against the contract's input shape, or ConnectorError "invalid". */
/** @template {z.ZodType} S @param {string} fn @param {S} schema @param {unknown} value @returns {z.output<S>} */
function input(fn, schema, value) {
  const r = schema.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** One page of `list` from the cursor `after` (the offset, as text). */
/** @template T @param {T[]} list @param {string | undefined} after @param {number} size */
function pageOf(list, after, size) {
  let from = 0;
  if (after !== undefined) {
    if (!/^\d{1,6}$/.test(after)) throw new ConnectorError("invalid", "after: not a cursor of this connector");
    from = Number(after);
  }
  const to = from + size;
  return { items: list.slice(from, to), next: to < list.length ? String(to) : null };
}

/** @param {{ now?: () => Date, pageSize?: number, dataDir?: string, rosterFile?: string, db?: SampleDb | null }} [given] */
export function createSample({
  now = () => new Date(),
  pageSize = 50,
  dataDir = path.join(HERE, "data"),
  rosterFile = path.join(ROOT, "sample/roster.json"),
  db = null
} = {}) {
  /** @type {ReturnType<typeof readFiles> | null} */
  let files = null;
  const data = () => (files ??= readFiles({ dataDir, rosterFile }));
  /** @type {Interview[]} */
  const records = [];
  let serial = 0;
  /** @type {Map<string, Written>} */
  const written = new Map();
  const store = db && typeof db.query === "function" ? db : null;

  /** A candidate record written by writeCandidate, as { id, name, recordedAt }, or null. */
  async function writtenOf(/** @type {string} */ id) {
    if (!id.startsWith(CANDIDATE)) return null;
    if (!store) return written.get(id) ?? null;
    /** @type {CrmRow[]} */
    let rows;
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
  const writtenPerson = (/** @type {Written} */ w) => ({
    id: w.id,
    name: w.name,
    headline: null,
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: [{ at: w.recordedAt, kind: "created", text: `Candidate record created from ${productName()}` }]
  });

  const entry = (/** @type {string} */ id) => {
    const e = data().people.find(p => p.person.id === id);
    if (!e) throw new ConnectorError("not-found", `no person ${id} in the sample CRM`);
    return e;
  };
  const personOf = (/** @type {Entry} */ e) => ({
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
    label: "Sample CRM",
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

    async listNeeds(/** @type {unknown} */ args) {
      const { state = "open", after } = input("listNeeds", F.listNeeds.input, args);
      return pageOf(
        data().needs.filter(n => state === "all" || n.state === "open"),
        after,
        pageSize
      );
    },
    async getNeed(/** @type {unknown} */ args) {
      const { id } = input("getNeed", F.getNeed.input, args);
      const n = data().needs.find(x => x.id === id);
      if (!n) throw new ConnectorError("not-found", `no need ${id} in the sample CRM`);
      return n;
    },
    async listPeople(/** @type {unknown} */ args) {
      const { query, after } = input("listPeople", F.listPeople.input, args);
      const people = data().people.filter(e => !query || matchesAllWords(query, e.person.name));
      return pageOf(people.map(personOf), after, pageSize);
    },
    async getPerson(/** @type {unknown} */ args) {
      const { id } = input("getPerson", F.getPerson.input, args);
      const w = await writtenOf(id);
      return w ? writtenPerson(w) : personOf(entry(id));
    },
    async listClients(/** @type {unknown} */ args) {
      const { after } = input("listClients", F.listClients.input, args);
      return pageOf(data().clients, after, pageSize);
    },
    async views(/** @type {unknown} */ args) {
      input("views", F.views.input, args);
      return VIEWS.map(({ id, label }) => ({ id, label }));
    },
    async writeCandidate(/** @type {unknown} */ args) {
      const { personId, name } = input("writeCandidate", F.writeCandidate.input, args);
      const crmId = CANDIDATE + personId;
      if (crmId.length > 200) throw new ConnectorError("invalid", "writeCandidate(): personId is too long");
      const recordedAt = now().toISOString();
      if (!store) {
        if (written.has(crmId)) return { crmId, created: false };
        written.set(crmId, { id: crmId, name: name.trim(), recordedAt });
        return { crmId, created: true };
      }
      /** @type {{ id: string }[]} */
      let rows;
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

    async viewPeople(/** @type {unknown} */ args) {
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

    async writeInterviewRecord(
      /** @type {{ notes?: unknown, personId?: unknown, needId?: unknown } | null | undefined} */ args
    ) {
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
    async undoRecord(/** @type {string} */ recordId) {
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
/** @param {{ db?: SampleDb | null, settings?: unknown, env?: { [name: string]: string | undefined } }} [given] */
export default function create({ db = null } = {}) {
  return createSample({ db });
}
