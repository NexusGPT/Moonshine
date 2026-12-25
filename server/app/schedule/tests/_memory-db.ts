/* An in-memory app_state for the tests of the sequences job (../sequences.test.ts). */
import assert from "node:assert/strict";
import type { Rows } from "../../db/database.ts";
import type { JobPerson, SequencesDoc } from "../stored-docs.ts";

/** A connection row of a member, as the job reads it. */
type Account = {
  id: string;
  memberId: string;
  provider: string;
  product: string;
  messagingAccountId: string;
  state: string;
  sample: boolean;
};
/** The account rows and the name of a member. */
export type MemberRow = { id: string; name: string; accounts: Account[] };

/* "@members": the members by user id, { <user id>: { id, name, accounts: [connection rows] } }: the job's two reads of them;
   "@sectors": the copy of the CRM, { <request number>: the sector of its client } */
/** A stored document, as the tests read it: the sequences, the people, the installation's id. */
type Doc = { id: string; v: number; d: SequencesDoc & { people: JobPerson[] } };
const isDoc = (x: unknown): x is Doc => typeof x === "object" && x !== null;
type Docs = {
  "@members"?: { [userId: string]: MemberRow };
  "@sectors"?: { [request: string]: string };
  [doc: string]: unknown;
};
export function memoryDb({ "@members": members = {}, "@sectors": sectors = {}, ...docs }: Docs) {
  const rows = new Map(Object.entries(docs).map(([key, value]) => [key, { value, at: "0" }]));
  const byId = new Map(Object.values(members).map(m => [m.id, m]));
  let n = 0;
  async function answer(sql: string, params: unknown[]): Promise<{ rows: object[]; rowCount?: number }> {
    const [first, second, , at] = params;
    const key = String(first),
      value = String(second);
    const row = rows.get(key);
    if (/^select value, updated_at/.test(sql)) return { rows: row ? [structuredClone(row)] : [] };
    if (/^update app_state/.test(sql)) {
      if (params.length > 3 && row?.at !== at) return { rowCount: 0, rows: [] };
      rows.set(key, { value: JSON.parse(value), at: String(++n) });
      return { rowCount: 1, rows: [{ at: String(n) }] };
    }
    /* the state route's read of the stored version and its save without base (a page) */
    if (/^select value from app_state where key/.test(sql))
      return { rows: row ? [{ value: structuredClone(row.value) }] : [] };
    if (/^\s*insert into app_state .* do (update|nothing)/s.test(sql)) {
      if (/do nothing/.test(sql) && rows.has(key)) return { rows: [] };
      rows.set(key, { value: JSON.parse(value), at: String(++n) });
      return { rows: [{ at: String(n) }] };
    }
    if (/from member b/.test(sql)) {
      const m = members[key];
      return {
        rows: m
          ? [
              {
                id: m.id,
                nexusIdentity: key,
                name: m.name,
                unit: null,
                sample: false,
                membershipRole: null,
                teamId: null
              }
            ]
          : []
      };
    }
    if (/from connection where member_id/.test(sql)) return { rows: byId.get(key)?.accounts ?? [] };
    if (/from crm_opportunity o join crm_company c/.test(sql))
      return { rows: Object.hasOwn(sectors, key) ? [{ sector: sectors[key] }] : [] };
    /* the contact rules' one read per person (routes/v3/similar.ts ALLOWED_SQL): "dnc" in their handle ($1) or their e-mail address ($6)
         reads as do not contact in the CRM, and an id of the app ($9) in saidNo as a no */
    if (/as crmdnc/.test(sql))
      return {
        rows: [
          {
            crmdnc: String(key).includes("dnc") || db.dnc.has(key),
            crmdncmail: String(params[5]).includes("dnc"),
            saidno: db.saidNo.has(String(params[8]))
          }
        ]
      };
    return { rows: [] };
  }
  const db = {
    doc: (key: string) => {
      const value = rows.get(key)?.value;
      assert.ok(isDoc(value));
      return value;
    },
    dnc: new Set<string>() /* handles the CRM marks do not contact from now on */,
    saidNo: new Set<string>() /* people, by their id in the app, who said no in a conversation */,
    transaction: async fn => fn({ query: (sql, params) => db.query(sql, params) }),
    /* answers as plain JSON, as a real client gives them */
    query: async <R>(sql: string, params: unknown[] = []): Promise<Rows<R>> =>
      JSON.parse(JSON.stringify(await answer(sql, params)))
  };
  return db;
}
