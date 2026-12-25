/* The states of each member's own accounts and what went from them, for the Team screen (public/app/ui/screen-team.ts).

   readTeamAccounts(db, now?) -> { people: { "<person id of the team read>": { network, email } },
                             members: { "<member id>": { network, email, week, today } } }   (each state a boolean)

   Each person's own document of the Connections screen is the row "own/<user id>/x.connections" (routes/v3/state.ts);
   "own/<user id>/who" beside it holds the e-mail the person signed in with. A member of the team read of the CRM copy
   (crm_person, kind "resource") is that person when one of the member's e-mails is that e-mail (trimmed, case ignored),
   compared inside the statement. The answer holds two states per person and nothing else: no e-mail, no key, no log.
   network: the messaging account (accounts.li) is connected (ok, fresh or fixed) and not paused.
   email: the e-mail account (accounts.ol) is connected for real (real: true) and not paused.
   No copy of the CRM yet (no table crm_person): no person. members: the app's own members (table member, the Team tab of
   Connections and the Team screen's list), from their connection rows, the one record of a member's own accounts that the
   sign-in, its callback and the messaging events write: network, a LinkedIn row connected; email, an Outlook row connected;
   a sample row never counts. A member with no row is not named (not connected). week and today: the real sends of the sequences
   from the member's own accounts (sendsByAccount), on the days of the sending hours' zone. */

import type { Database, Rows } from "../../db/database.ts";
import type { SequencesDoc } from "../../schedule/stored-docs.ts";
import { readDoc } from "../../schedule/docs.ts";
import { inner as docOf, KEY as SEQUENCES } from "../../schedule/sequences.ts";
import { loadSettings } from "../../../settings/load.ts";
import { dayIn } from "../campaigns/clock.ts";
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
    array_remove(array_agg(c.provider_account_id), null) as accounts,
    bool_or(c.product = 'LinkedIn' and c.state = 'connected') as network, bool_or(c.product = 'Outlook' and c.state = 'connected') as email
  from connection c join member b on b.id = c.member_id where not c.sample group by c.member_id order by c.member_id`;
const noTable = (e: unknown) =>
  (typeof e === "object" && e !== null && "pgCode" in e && e.pgCode === NO_TABLE) || codeOf(e) === NO_TABLE;

/** The sends of an account: one count for each day from Monday to Sunday of this week, and today's by limit key. */
export type Sends = { week: number[]; today: { inv: number; msg: number; inm: number; mail: number } };
const noSends = (): Sends => ({ week: [0, 0, 0, 0, 0, 0, 0], today: { inv: 0, msg: 0, inm: 0, mail: 0 } });

/** What went for real this week from each account of the messaging service, as the sequences' own records name it (a campaign's
    record names it for its steps). A dry run, a failed or skipped step and an invitation that was not needed are no send. */
export function sendsByAccount(D: Pick<SequencesDoc, "runs"> | null | undefined, now: Date, zone: string) {
  const out: Map<string, Sends> = new Map(),
    today = dayIn(now, zone),
    monday = Date.parse(today) - ((new Date(today).getUTCDay() + 6) % 7) * 864e5;
  for (const runs of Object.values(D?.runs ?? {}))
    for (const run of Object.values(runs))
      for (const x of Object.values(run?.steps ?? {})) {
        const account = x.account ?? (x.by === "campaign" ? runs["@campaign"]?.account : undefined);
        if (!account || x.dry !== false || x.failed || x.already || x.skipped || Number.isNaN(Date.parse(x.on)))
          continue;
        const day = dayIn(new Date(x.on), zone),
          at = Math.round((Date.parse(day) - monday) / 864e5);
        if (at < 0 || at > 6) continue;
        const sends = out.get(account) ?? noSends();
        out.set(account, sends);
        sends.week[at] += 1;
        const k = x.ch === "out" ? "mail" : x.ch;
        if (day === today && (k === "inv" || k === "msg" || k === "inm" || k === "mail")) sends.today[k] += 1;
      }
  return out;
}

type MemberRow = { memberId: string; accounts: string[] | null; network: boolean | null; email: boolean | null };

export async function readTeamAccounts(db: Database, now: Date = new Date()) {
  await ensureState(db);
  let rows: { id: string; doc: Doc }[] = [];
  let mem: MemberRow[] = [];
  try {
    const answer: Rows<{ id: string; doc: Doc }> = await db.query(TEAM_ACCOUNTS_SQL);
    rows = answer.rows;
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  try {
    const answer: Rows<MemberRow> = await db.query(MEMBER_ROWS_SQL);
    mem = answer.rows;
  } catch (e) {
    if (!noTable(e)) throw e;
  }
  const people: { [personId: string]: ReturnType<typeof statesOf> } = {};
  const members: { [memberId: string]: { network: boolean; email: boolean } & Sends } = {};
  const sent = sendsByAccount(
    docOf((await readDoc(db, SEQUENCES))?.value),
    now,
    loadSettings().sending_hours.time_zone
  );
  for (const r of rows) people[r.id] = statesOf(r.doc);
  for (const m of mem) {
    const sends = noSends();
    for (const account of new Set(m.accounts)) {
      const s = sent.get(account);
      s?.week.forEach((n, i) => {
        sends.week[i] += n;
      });
      for (const k of ["inv", "msg", "inm", "mail"] as const) sends.today[k] += s?.today[k] ?? 0;
    }
    members[m.memberId] = { network: m.network === true, email: m.email === true, ...sends };
  }
  return { people, members };
}
