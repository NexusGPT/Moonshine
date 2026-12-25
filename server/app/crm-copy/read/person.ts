/* GET /api/v3/copy/person?id=: one person for the panel, with the history of notes and proposals. */

import { z } from "zod";
import { coded, ACTION_TYPE } from "../../../../src/contracts/crm-connector.ts";
import { positionsOf, languageLevel } from "../../../../src/contracts/crm-connector.ts";
import { text } from "../../../../src/contracts/crm-connector.ts";
import { at } from "../common.ts";
import { namesOf, personRef, outcomeOf, reasonOf } from "./common.ts";
import { personLine, LINE_COLUMNS } from "./person-line.ts";
import { withFileLink } from "../person-linkedin.ts"; /* lane person-linkedin: the link read from the person's files, by its key */
import { stateIsMade } from "../schema.ts";

import type { Rows } from "../../db/database.ts";
import { emptied } from "../removed.ts";
import { crmNumberOf } from "../sources.ts";
import type { PersonRow, Queryable } from "../schema.ts";
/** One line of the history as the statement answers it: an action (its type and body) or a proposal (its need and state). */
export type HistoryRow = {
  kind: "action" | "proposal";
  id: string;
  at: string | null;
  typeOf: number | null;
  body: string | null;
  createdBy: string | null;
  needId: string | null;
  needTitle: string | null;
  clientId: string | null;
  clientName: string | null;
  state: number | null;
  stateReason: string | null;
};
export type HistoryItem = { kind: string; at: string | null; h: HistoryRow | null };

const MAX_HISTORY = 100,
  MAX_TEXT = 2000;
/** The raw characters of a history body read from the copy: room for the markup around 2,000 characters of text. */
const MAX_BODY = 10000;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  agrave: "à",
  acirc: "â",
  auml: "ä",
  ccedil: "ç",
  icirc: "î",
  iuml: "ï",
  ocirc: "ô",
  ouml: "ö",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",
  oelig: "œ",
  Eacute: "É",
  Egrave: "È",
  Ecirc: "Ê",
  Agrave: "À",
  Ccedil: "Ç",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  euro: "€",
  bull: "•",
  middot: "·",
  deg: "°"
};
/* A tag: "<", an optional "/", a letter, then quoted values or anything but ">" (a ">" inside quotes does not end it); never a "<" inside, so a scan
   stops at the next "<" (a text of 10,000 "<a" stays fast). A "<" that opens no tag stays. */
const INSIDE = `(?:"[^"<]*"|'[^'<]*'|[^'"<>])*`;
const TAG = new RegExp(`</?[a-zA-Z]${INSIDE}>`, "g");
const HIDDEN = new RegExp(`<(script|style|head|title|noscript|template)\\b${INSIDE}>[\\s\\S]*?</\\1\\s*>`, "gi");
const BREAK = new RegExp(
  `</?(?:br|p|div|li|ul|ol|tr|table|thead|tbody|h[1-6]|blockquote|pre|section|article|header|footer|hr|dd|dt|dl)\\b${INSIDE}>`,
  "gi"
);
const CELL_END = /<\/(?:td|th)\s*>/gi;
const entity = (m: string, name: string) => {
  if (name[0] !== "#") return ENTITIES[name] ?? m;
  const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : m;
};

/**
 * The plain text of a history body (CRM keeps HTML): no tag, no script or style text, entities decoded, a block or a line break as one new line,
 * runs of spaces as one, at most 2,000 characters; null when nothing is left. It runs no script and fetches nothing: it only rewrites a text.
 */
export function plainText(v: unknown) {
  if (typeof v !== "string" || !v) return null;
  let s = v;
  if (/<\/?[a-zA-Z!]/.test(s)) {
    if (s.length >= MAX_BODY) s = s.replace(/<[^<>]*$/, ""); /* a body cut by the read may end inside a tag */
    s = s
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(HIDDEN, "")
      .replace(/\r?\n|\r/g, " ")
      .replace(BREAK, "\n")
      .replace(CELL_END, " ")
      .replace(TAG, "")
      .replace(/<!\[?[a-zA-Z][^<>]*>/g, "");
  }
  s = s
    .replace(/&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z]{2,8});/g, entity)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  if (s.length > MAX_TEXT) s = s.slice(0, /[\ud800-\udbff]/.test(s[MAX_TEXT - 1]) ? MAX_TEXT - 1 : MAX_TEXT).trimEnd();
  return s || null;
}

/** The CV files CRM counts on the list line, a whole number; 0 when absent or not a number. */
const cvsOf = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0
    ? v
    : typeof v === "string" && /^\s*\d{1,6}\s*$/.test(v)
      ? Number(v)
      : 0;

/** The texts of a stored list of texts or of records with a name-like field. */
const textsOf = (v: unknown) =>
  (Array.isArray(v) ? v : [])
    .map(x =>
      typeof x === "string" ? text(x) : (text(at(x, "name")) ?? text(at(x, "diploma")) ?? text(at(x, "title")))
    )
    .filter(Boolean);

const said = z
  .string()
  .nullish()
  .transform(v => text(v));
/** The jobs of a person as a connector gives them (server/connectors/contracts/crm.ts), and as the import of a file writes them. */
const jobs = z
  .array(
    z
      .object({ title: said, company: said, from: said, to: said })
      .transform(job => ({ ...job, location: null, description: null }))
  )
  .catch([]);

async function historyOf(
  db: Queryable,
  r: Pick<PersonRow, "id" | "kind" | "crmId" | "crmCreatedAt"> & { fromFile: boolean }
) {
  const { rows }: Rows<HistoryRow> = await db.query(
    `
    (select 'action' as kind, a.crm_id as id, coalesce(a.action_date, a.crm_created_at) as at, a.type_of, left(a.body, ${MAX_BODY}) as body, a.created_by,
       null::text as need_id, null::text as need_title, null::text as client_id, null::text as client_name, null::int as state, null::text as state_reason
     from crm_action a where a.about_kind = $1 and a.about_id = $2 and a.removed_at is null order by 3 desc nulls last, a.crm_id desc limit ${MAX_HISTORY})
    union all
    (select 'proposal', p.crm_id, p.crm_created_at, null, null, p.created_by, o.crm_id, o.title, c.crm_id, c.name, p.state, p.state_reason
     from crm_positioning p left join crm_opportunity o on o.crm_id = p.opportunity_id left join crm_company c on c.crm_id = o.company_id
     where p.person_id = $3 and p.removed_at is null order by 3 desc nulls last, p.crm_id desc limit ${MAX_HISTORY})`,
    [r.kind, r.crmId, r.id]
  );
  const items: HistoryItem[] = rows.map(h => ({ kind: h.kind, at: h.at, h }));
  /* someone of a file entered no CRM */
  if (!r.fromFile) items.push({ kind: "entered", at: r.crmCreatedAt, h: null });
  items.sort((a, b) => (a.at === b.at ? 0 : a.at === null ? 1 : b.at === null ? -1 : a.at < b.at ? 1 : -1));
  return items.slice(0, MAX_HISTORY);
}

const historyItem = (it: HistoryItem, names: import("./common.ts").Names, kindOfPerson: PersonRow["kind"]) => {
  const base = { kind: it.kind, at: it.at, type: null, text: null, by: null, need: null, outcome: null, reason: null };
  const h = it.h;
  if (!h) return base;
  const by = personRef(names, h.createdBy);
  if (it.kind === "action")
    return { ...base, by, type: coded(ACTION_TYPE[kindOfPerson] ?? {}, h.typeOf), text: plainText(h.body) };
  return {
    ...base,
    by,
    need: h.needId
      ? {
          id: `opportunity:${h.needId}`,
          title: h.needTitle,
          client: h.clientId ? { id: `company:${h.clientId}`, name: h.clientName } : null
        }
      : null,
    outcome: outcomeOf(h.state),
    reason: reasonOf(h.state, h.stateReason)
  };
};

/** { person, history, detailSyncedAt } of a person id, or null when the copy does not hold it. */
export async function readPerson(db: Queryable, id: string) {
  const {
    rows: [r]
  }: Rows<
    import("./person-line.ts").LineRow &
      Pick<
        PersonRow,
        | "crmId"
        | "emails"
        | "phones"
        | "summary"
        | "training"
        | "diplomas"
        | "expertiseAreas"
        | "mobilityAreas"
        | "source"
        | "hrManagerId"
        | "detailSyncedAt"
      > &
      Record<"fullReferences" | "listReferences" | "listPositions" | "numberOfResumes", unknown>
  > = await db.query(
    withFileLink(
      `select ${LINE_COLUMNS}, p.crm_id, p.emails, p.phones, p.summary, p.training, p.diplomas, p.expertise_areas, p.mobility_areas, p.source,
    p.hr_manager_id, p.detail_synced_at, p.raw_technical #> '{attributes,references}' as full_references, p.raw_list #> '{attributes,references}' as list_references,
    p.raw_list -> 'positions' as list_positions,
    p.raw_list #> '{attributes,numberOfResumes}' as number_of_resumes from crm_person p where p.id = $1 and not ${emptied("p")}`,
      stateIsMade(db)
    ),
    [id]
  ); /* lane person-linkedin: + the file link, by key */
  if (!r) return null;
  const items = await historyOf(db, r);
  const names = await namesOf(db, [r.mainManagerId, r.hrManagerId, ...items.map(i => i.h?.createdBy)]);
  const line = personLine(r, names);
  const past = positionsOf({
    references: Array.isArray(r.fullReferences) && r.fullReferences.length ? r.fullReferences : r.listReferences
  });
  const person = {
    ...line,
    crmNumber: crmNumberOf(r.crmId),
    emails: textsOf(r.emails),
    phones: textsOf(r.phones),
    summary: text(r.summary),
    training: text(r.training),
    diplomas: textsOf(r.diplomas),
    languageLevels: (Array.isArray(r.languages) ? r.languages : [])
      .filter(l => text(at(l, "language")))
      .map(l => ({ name: text(at(l, "language")), level: languageLevel(at(l, "level")) })),
    /* the full record's past jobs when it holds one, else the list line's (CRM gives them there for many more people): the built-in
       copy keeps them as references, a connector's copy and an import as positions */
    positions: past.length ? past : jobs.parse(r.listPositions),
    cvs: cvsOf(r.numberOfResumes),
    sectors: textsOf(r.expertiseAreas),
    mobility: textsOf(r.mobilityAreas),
    source: text(at(r.source, "detail")),
    hrManager: personRef(names, r.hrManagerId)
  };
  return { person, history: items.map(i => historyItem(i, names, r.kind)), detailSyncedAt: r.detailSyncedAt };
}
