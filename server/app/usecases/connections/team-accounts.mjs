/* The states of each member's own accounts, for the Accounts column of the Team screen (public/app/ui/screen-team.js).

   readTeamAccounts(db) -> { people: { "<person id of the team read>": { network, email } },
                             members: { "<member id>": { network, email } } }   (each state a boolean)

   Each person's own document of the Connections screen is the row "own/<user id>/x.connections" (routes/v3/state.mjs);
   "own/<user id>/who" beside it holds the e-mail the person signed in with. A member of the team read of the CRM copy
   (crm_person, kind "resource") is that person when one of the member's e-mails is that e-mail (trimmed, case ignored),
   compared inside the statement. The answer holds two states per member and nothing else: no e-mail, no key, no log.
   network: the messaging account (accounts.li) is connected (ok, fresh or fixed) and not paused.
   email: the e-mail account (accounts.ol) is connected for real (real: true) and not paused.
   No copy of the CRM yet (no table crm_person): no person. members: the app's own members (table member, the Team tab of
   Connections and the Team screen's list): a member is the person whose user id is the member's identity. */

import { OWN, ownPrefix } from "../../routes/v3/state.mjs";
import { ensureState } from "../../crm-copy/schema.mjs";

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

const inner = (v) => (v && typeof v === "object" && v.d && typeof v.d === "object" ? v.d : v);
const on = (a, real) => !!a && typeof a === "object" && CONNECTED.has(a.state) && !a.paused && (!real || a.real === true);

/** One member's two states from the member's own document. */
export function statesOf(value) {
  const acc = (inner(value) || {}).accounts || {};
  return { network: on(acc.li, false), email: on(acc.ol, true) };
}

const OWN_DOCS = `select key, value from app_state where left(key, ${OWN.length}) = '${OWN}' and right(key, 14) = '/x.connections'`;
const noTable = (e) => e?.pgCode === NO_TABLE || e?.code === NO_TABLE;

export async function readTeamAccounts(db) {
  await ensureState(db);
  let rows = [], mem = [];
  try { rows = (await db.query(TEAM_ACCOUNTS_SQL)).rows; } catch (e) { if (!noTable(e)) throw e; }
  try { mem = (await db.query("select id, identity as owner from member where identity is not null")).rows; } catch (e) { if (!noTable(e)) throw e; }
  const people = {}, members = {};
  for (const r of rows) people[r.id] = statesOf(r.doc);
  if (mem.length) {
    const own = new Map((await db.query(OWN_DOCS)).rows.map((r) => [r.key, r.value]));
    for (const m of mem) { const d = own.get(ownPrefix(m.owner) + "x.connections"); if (d) members[m.id] = statesOf(d); }
  }
  return { people, members };
}
