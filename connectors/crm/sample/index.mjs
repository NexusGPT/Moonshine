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
import { ConnectorError } from "../../../server/connectors/errors.mjs";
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

/** The input checked against the contract's input shape, or ConnectorError "invalid". */
function input(fn, value) {
  const r = F[fn].input.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** One page of `list` from the cursor `after` (the offset, as text). */
function pageOf(list, after, size) {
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
} = {}) {
  let files = null;
  const data = () => (files ??= readFiles({ dataDir, rosterFile }));
  const records = [];
  let serial = 0;
  const written = new Map();
  const store = db && typeof db.query === "function" ? db : null;

  /** A candidate record written by writeCandidate, as { id, name, recordedAt }, or null. */
  async function writtenOf(id) {
    if (!id.startsWith(CANDIDATE)) return null;
    if (!store) return written.get(id) ?? null;
    let rows;
    try {
      ({ rows } = await store.query("select id, name, recorded_at from crm_record where id = $1", [id]));
    } catch (e) {
      throw new ConnectorError("unavailable", `the sample CRM's table could not be read: ${e?.message ?? e}`);
    }
    const r = rows[0];
    if (!r) return null;
    const at = r.recordedAt ?? r.recorded_at;
    return { id: r.id, name: r.name, recordedAt: at ? new Date(at).toISOString() : now().toISOString() };
  }
  const writtenPerson = w => ({
    id: w.id,
    name: w.name,
    headline: null,
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: [{ at: w.recordedAt, kind: "created", text: `Candidate record created from ${productName()}` }]
  });

  const entry = id => {
    const e = data().people.find(p => p.person.id === id);
    if (!e) throw new ConnectorError("not-found", `no person ${id} in the sample CRM`);
    return e;
  };
  const personOf = e => ({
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
          return { state: "failed", reason: e.message };
        }
      }
    },

    async listNeeds(args) {
      const { state = "open", after } = input("listNeeds", args);
      return pageOf(
        data().needs.filter(n => state === "all" || n.state === "open"),
        after,
        pageSize
      );
    },
    async getNeed(args) {
      const { id } = input("getNeed", args);
      const n = data().needs.find(x => x.id === id);
      if (!n) throw new ConnectorError("not-found", `no need ${id} in the sample CRM`);
      return n;
    },
    async listPeople(args) {
      const { query, after } = input("listPeople", args);
      const people = data().people.filter(e => !query || matchesAllWords(query, e.person.name));
      return pageOf(people.map(personOf), after, pageSize);
    },
    async getPerson(args) {
      const { id } = input("getPerson", args);
      const w = await writtenOf(id);
      return w ? writtenPerson(w) : personOf(entry(id));
    },
    async listClients(args) {
      const { after } = input("listClients", args);
      return pageOf(data().clients, after, pageSize);
    },
    async views(args) {
      input("views", args);
      return VIEWS.map(({ id, label }) => ({ id, label }));
    },
    async writeCandidate(args) {
      const { personId, name } = input("writeCandidate", args);
      const crmId = CANDIDATE + personId;
      if (crmId.length > 200) throw new ConnectorError("invalid", "writeCandidate(): personId is too long");
      const recordedAt = now().toISOString();
      if (!store) {
        if (written.has(crmId)) return { crmId, created: false };
        written.set(crmId, { id: crmId, name: name.trim(), recordedAt });
        return { crmId, created: true };
      }
      let rows;
      try {
        ({ rows } = await store.query(
          "insert into crm_record (id, kind, name, recorded_at, sample) values ($1, 'past candidate', $2, $3, true) on conflict (id) do nothing returning id",
          [crmId, name.trim(), recordedAt]
        ));
      } catch (e) {
        throw new ConnectorError("unavailable", `the sample CRM's table could not be written: ${e?.message ?? e}`);
      }
      return { crmId, created: rows.length === 1 };
    },

    async viewPeople(args) {
      const { id, after } = input("viewPeople", args);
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

    async writeInterviewRecord(args) {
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
    async undoRecord(recordId) {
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
export default function create({ db = null } = {}) {
  return createSample({ db });
}
