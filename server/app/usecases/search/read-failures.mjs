/* Use case: the failure screens. In: { db, memberId, path, needId } (path: the broken link, for page not
   found; needId: the need the caller could not open). One SQL statement.
   Out: the failures payload.
   - me: the caller's name and team (membership in force).
   - closestNeed: among the open needs the caller may see, the one whose client name and client text
     hold the most words of the broken link (words of 3 letters or more, folded); none in common -> null.
   - locked: the need of `needId` when the caller may NOT see it: its title, client, the owner's team,
     the owner and the members of its campaigns, the team's partner, and the request text the partner gets.
     A need the caller may see, or an unknown id -> null.
   - cards: the fixed words of the six failures (drawing area system, screen failures; J24.5). */

import { VISIBLE_NEEDS_CTE, fold, foldSql, needTitleSql } from "./sql.mjs";
import { GO_TO } from "./palette-catalogue.mjs";
/** @import { Database, Rows } from "../../db/database.mjs" */
import { productName } from "../../../settings/load.mjs";

const card = (
  /** @type {string} */ kind,
  /** @type {string} */ message,
  /** @type {string} */ todo,
  /** @type {string} */ button,
  /** @type {string[]} */ stillWorks,
  /** @type {string[]} */ waits
) => ({ kind, message, todo, button, stillWorks, waits });
export const CARDS = [
  card(
    "offline",
    `You are offline. ${productName()} tries again on its own.`,
    "You can read and prepare. Sending and searching wait for the network.",
    "Retry",
    [
      "Read the people and their records",
      "Write notes and drafts, kept on this computer",
      "Filter, sort, keep or skip"
    ],
    ["Sending messages", "New search results and new replies"]
  ),
  card(
    "session",
    "Your session ended. Sign in again.",
    "Sign in again and you come back to this screen, as you left it.",
    "Sign in again",
    ["Your drafts are kept", "Your filters on People are kept", "The note you were writing is kept on this computer"],
    ["Every read and save, until you sign in"]
  ),
  card(
    "notfound",
    "Page not found. This page does not exist.",
    "The link leads nowhere. The need may be closed or the link mistyped.",
    "Search",
    ["Search people, needs or commands", "Home, People, Inbox and Needs"],
    []
  ),
  card(
    "noaccess",
    "You cannot open this need.",
    "Its team's partner decides who may open it. Ask for access.",
    "Ask for access",
    ["People in this need stay in the shared pool", "Your own needs and people"],
    ["This need, until the partner says yes"]
  ),
  card(
    "crash",
    "This screen stopped working.",
    "Reload first. If it happens again, copy the details for the support team.",
    "Reload the screen",
    ["Your data is safe", "The other screens work"],
    ["This screen, until it reloads"]
  ),
  card(
    "update",
    `A new version of ${productName()} is ready.`,
    "You keep your place and your drafts.",
    "Reload now",
    ["This version, until you reload"],
    []
  )
];
const QUICK = ["home", "people", "inbox", "needs"];
export const QUICK_LINKS = QUICK.map(s => GO_TO.find(g => g.open.screen === s));
const MIN_WORD = 3;

export const FAILURES_SQL = `
with ${VISIBLE_NEEDS_CTE},
open_need as (
  select vn.id, coalesce(${needTitleSql("vn")}, c.name, 'Need') as title, c.name as client,
    (select count(*) from unnest($2::text[]) w where position(w in ${foldSql("c.name")} || ' ' || ${foldSql("vn.client_text")}) > 0)::int as hits
  from vis_need vn left join client c on c.id = vn.client_id where vn.status = 'open'
),
locked as (
  select n.id, coalesce(${needTitleSql("n")}, c.name, 'Need') as title, c.name as client, t.name as team, pb.name as partner,
    (select json_agg(distinct b.name) from member b where b.id = n.owner_member_id or b.id in (
       select cb.member_id from campaign_member cb join campaign cp on cp.id = cb.campaign_id where cp.need_id = n.id)) as owners
  from need n left join client c on c.id = n.client_id
  left join member_team bt on bt.member_id = n.owner_member_id left join team t on t.id = bt.team_id left join member pb on pb.id = t.partner_id
  where $3::text is not null and n.id = $3 and n.id not in (select id from vis_need)
)
select
  (select b.name from member b where b.id = $1) as my_name,
  (select t.name from my_team mt join team t on t.id = mt.team_id) as my_team,
  (select json_build_object('needId', o.id, 'title', o.title, 'client', o.client) from open_need o where o.hits > 0
     order by o.hits desc, o.id limit 1) as closest,
  (select json_build_object('needId', l.id, 'title', l.title, 'client', l.client, 'team', l.team, 'partner', l.partner,
     'owners', coalesce(l.owners, '[]'::json)) from locked l) as locked`;

/** The words of a broken link, folded: "/needs/hollisant-2025-07" -> ["needs", "hollisant", "2025"]. */
export function linkWords(/** @type {string} */ path) {
  return [
    ...new Set(
      fold(path)
        .split(/[^a-z0-9]+/)
        .filter(w => w.length >= MIN_WORD)
    )
  ];
}

/** @param {{ db: Database, memberId: string, path?: string | null, needId?: string | null }} args */
export async function readFailures({ db, memberId, path = null, needId = null }) {
  /** @type {Rows<{ myName: string, myTeam: string | null, closest: { needId: string, title: string, client: string | null } | null, locked: { needId: string, title: string, client: string | null, team: string | null, partner: string | null, owners: { id: string, name: string }[] } | null }>} */
  const { rows } = await db.query(FAILURES_SQL, [memberId, linkWords(path ?? ""), needId]);
  const r = rows[0];
  const me = { name: r.myName, team: r.myTeam };
  return {
    me,
    cards: CARDS,
    quickLinks: QUICK_LINKS,
    closestNeed: r.closest ? { ...r.closest, open: { screen: "need-page", id: r.closest.needId } } : null,
    locked: r.locked
      ? {
          ...r.locked,
          request: `${me.name}${me.team ? ` (${me.team})` : ""} asks to see ${r.locked.title}${r.locked.client ? ` · ${r.locked.client}` : ""}.`
        }
      : null
  };
}
