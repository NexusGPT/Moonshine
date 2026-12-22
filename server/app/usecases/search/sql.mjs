/* SQL pieces shared by the search use cases: text folding, ISO times inside JSON, and the needs
   a person may see. Pure strings; no statement runs here. */

/** Accented letters and the curly apostrophe, folded to plain ones (same length, same order). */
const GROUPS = [
  ["àáâäãåā", "a"],
  ["çč", "c"],
  ["èéêëēě", "e"],
  ["ìíîïī", "i"],
  ["ñň", "n"],
  ["òóôöõøō", "o"],
  ["ùúûüū", "u"],
  ["ýÿ", "y"],
  ["ž", "z"],
  ["š", "s"],
  ["ř", "r"],
  ["’‘", "'"]
];
const FROM = GROUPS.map(([from]) => from).join("");
const TO = GROUPS.map(([from, to]) => to.repeat([...from].length)).join("");
if ([...FROM].length !== [...TO].length) throw new Error("fold tables differ in length");

/** The folded form of a text in JS: lower case, accents removed, spaces squeezed, trimmed. */
/** @param {unknown} text */
export function fold(text) {
  const map = new Map([...FROM].map((c, i) => [c, [...TO][i]]));
  return [...String(text ?? "").toLowerCase()]
    .map(c => map.get(c) ?? c)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** The folded form of an SQL expression (same rule as `fold`, without the space squeeze). */
export const foldSql = (/** @type {string} */ expr) =>
  `translate(lower(coalesce(${expr}, '')), '${FROM}', '${TO.replace(/'/g, "''")}')`;

/** An ISO UTC moment with Z inside a JSON value (the db layer converts only top-level columns). */
export const isoSql = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** The display title of a need: the first non-empty line of the client's text. */
export const needTitleSql = (/** @type {string} */ alias) =>
  `nullif(btrim(split_part(btrim(${alias}.client_text), E'\\n', 1)), '')`;

/**
 * CTEs: the caller's team (membership in force), each member's team in force, and the needs the
 * caller may see: own needs, needs owned by a member of the caller's team, and needs of a team
 * the caller is the partner of. `$1` is the caller's member id.
 */
export const VISIBLE_NEEDS_CTE = `
  my_team as (
    select m.team_id from membership m
    where m.member_id = $1 and m.effective_from <= current_date
    order by m.effective_from desc, m.id desc limit 1
  ),
  member_team as (
    select distinct on (m.member_id) m.member_id, m.team_id from membership m
    where m.effective_from <= current_date
    order by m.member_id, m.effective_from desc, m.id desc
  ),
  vis_need as (
    select n.* from need n left join member_team bt on bt.member_id = n.owner_member_id
    where n.owner_member_id = $1
       or bt.team_id in (select team_id from my_team)
       or bt.team_id in (select t.id from team t where t.partner_id = $1)
  ),
  last_decision as (
    select distinct on (d.need_id, d.person_id) d.need_id, d.person_id, d.kind
    from decision d join vis_need vn on vn.id = d.need_id
    order by d.need_id, d.person_id, d.at desc, d.id desc
  )`;
