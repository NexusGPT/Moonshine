/* The states of each member's own accounts, for the Accounts column of the Team screen (public/app/ui/screen-team.js).

   readTeamAccounts(db) -> { people: { "<person id of the team read>": { network, email } },
                             members: { "<member id>": { network, email } } }   (each state a boolean)

   Each person's own document of the Connections screen is the row "own/<user id>/x.connections" (routes/v3/state.ts);
   "own/<user id>/who" beside it holds the e-mail the person signed in with. A member of the team read of the CRM copy
   (crm_person, kind "resource") is that person when one of the member's e-mails is that e-mail (trimmed, case ignored),
   compared inside the statement. The answer holds two states per member and nothing else: no e-mail, no key, no log.
   network: the messaging account (accounts.li) is connected (ok, fresh or fixed) and not paused.
   email: the e-mail account (accounts.ol) is connected for real (real: true) and not paused.
   No copy of the CRM yet (no table crm_person): no person. members: the app's own members (table member, the Team tab of
   Connections and the Team screen's list), from their connection rows, the one record of a member's own accounts that the
   sign-in, its callback and the messaging events write: network, a LinkedIn row connected; email, an Outlook row connected;
   a sample row never counts. A member with no row is not named (not connected). */

import type { Database, Rows } from "../../db/database.ts";
import { OWN } from "../../routes/v3/state.ts";
import { codeOf } from "../../../connectors/errors.ts";
import { ensureState } from "../../crm-copy/schema.ts";

const CONNECTED = new Set(["ok", "fresh", "fixed"]);
const NO_TABLE = "42P01";

export const TEAM_ACCOUNTS_SQL = `select p.id, d.value as doc
  from app_state w
  join app_state d on d.key = left(w.key, length(w.key) - 3) || 'x.connections'
  join crm_person p on p.kind = 'resource' and p.removed_at is null
   and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p.emails) = 'array' then p.emails else '[]'::jsonb end) e
     where lower(btrim(e)) = lower(btrim(w.value->>'email')))
  where left(w.key, ${OWN.length}) = '${OWN}' and right(w.key, 4) = '/who'
  order by p.id`;

/** A member's own screen document: its accounts, as the page stores them ({ v, d } or bare). */
export type Account = { state?: string; paused?: boolean; real?: boolean };
export type Doc = { accounts?: { li?: Account; ol?: Account }; d?: Doc };
const inner = (v: Doc | null | undefined) => (v && typeof v === "object" && v.d && typeof v.d === "object" ? v.d : v);
const on = (a: Account | undefined, real: boolean) =>
  !!a && typeof a === "object" && CONNECTED.has(a.state ?? "") && !a.paused && (!real || a.real === true);

/** One member's two states from the member's own document. */
export function statesOf(value: Doc | null | undefined) {
  const acc = (inner(value) || {}).accounts || {};
  return { network: on(acc.li, false), email: on(acc.ol, true) };
}

export const MEMBER_ROWS_SQL = `select c.member_id,
    bool_or(c.product = 'LinkedIn' and c.state = 'connected') as network, bool_or(c.product = 'Outlook' and c.state = 'connected') as email
  from connection c join member b on b.id = c.member_id where not c.sample group by c.member_id order by c.member_id`;
const noTable = (e: unknown) =>
  (typeof e === "object" && e !== null && "pgCode" in e && e.pgCode === NO_TABLE) || codeOf(e) === NO_TABLE;

export async function readTeamAccounts(db: Database) {
  await ensureState(db);
  let rows: { id: string; doc: Doc }[] = [];
  let mem: { memberId: string; network: boolean | null; email: boolean | null }[] = [];
  try {
    const answer: Rows<{ id: string; doc: Doc }> = await db.query(TEAM_ACCOUNTS_SQL);
    rows = answer.rows;
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  try {
    const answer: Rows<{ memberId: string; network: boolean | null; email: boolean | null }> =
      await db.query(MEMBER_ROWS_SQL);
    mem = answer.rows;
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  const people: { [personId: string]: ReturnType<typeof statesOf> } = {};
  const members: { [memberId: string]: { network: boolean; email: boolean } } = {};
  for (const r of rows) people[r.id] = statesOf(r.doc);
  for (const m of mem) members[m.memberId] = { network: m.network === true, email: m.email === true };
  return { people, members };
}
