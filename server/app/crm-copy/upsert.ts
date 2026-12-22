/* Writes rows by their key, in batches: `insert ... on conflict (key) do update`, so a second run updates and never doubles.
   One statement a batch: the rows travel as ONE json parameter and the database types them with the table's own columns
   (jsonb_populate_recordset), so a batch of 500 lines is a single round trip.

   upsertList(tx, spec, rows)     the list lines. A line already in the copy with the SAME CRM update date is only touched (synced_at,
                                  removed_at emptied) with one cheap update that changes no index; the others are inserted or updated in full.
                                  A conflict update never touches the full-record columns (detail_*, summary, raw_information, ...).
   updateDetail(tx, spec, rows)   writes the full record's columns onto lines that exist (see details.ts).
   Returns the number of lines written (touched or inserted or updated). */

/** A line on its way to the copy: the columns of its table (their database names) and their values. */
export type CopyRow = Record<string, unknown>;
export type ListSpec = { table: string; key: string; insertOnly: string[]; cols: string[]; search?: boolean };
export type DetailSpec = {
  table: string;
  key: string;
  keep: string[][];
  replace: string[][];
  info?: boolean;
  search?: boolean;
};
export type Queryable = import("../db/database.ts").Queryable;

const q = (c: string) => `"${c}"`;

/** The tools' names of a jsonb list of { tool, level } or of texts, as one text, for the search column. */
const toolNames = (jsonExpr: string) =>
  `coalesce((select string_agg(coalesce(e ->> 'tool', e #>> '{}'), ' ') from jsonb_array_elements(${jsonExpr}) e), '')`;

/** The search column: name, title, skills, tools, town and summary, lower case words without accents. */
export const searchSql = ({
  first,
  last,
  title,
  skills,
  tools,
  town,
  summary
}: Record<"first" | "last" | "title" | "skills" | "tools" | "town" | "summary", string>) =>
  `to_tsvector('simple', unaccent(concat_ws(' ', ${first}, ${last}, ${title}, ${skills}, ${toolNames(tools)}, ${town}, ${summary})))`;

export const SPECS = {
  company: {
    table: "crm_company",
    key: "crm_id",
    insertOnly: ["crm_id"],
    cols: [
      "name",
      "state",
      "town",
      "country",
      "website",
      "expertise_area",
      "phone",
      "main_manager_id",
      "agency_id",
      "crm_created_at",
      "crm_updated_at",
      "raw",
      "name_search"
    ]
  },
  contact: {
    table: "crm_contact",
    key: "crm_id",
    insertOnly: ["crm_id"],
    cols: [
      "company_id",
      "first_name",
      "last_name",
      "role",
      "department",
      "email",
      "phone",
      "state",
      "town",
      "country",
      "main_manager_id",
      "crm_created_at",
      "crm_updated_at",
      "raw"
    ]
  },
  opportunity: {
    table: "crm_opportunity",
    key: "crm_id",
    insertOnly: ["crm_id"],
    cols: [
      "reference",
      "title",
      "state",
      "type_of",
      "company_id",
      "contact_id",
      "main_manager_id",
      "place",
      "start_date",
      "end_date",
      "duration",
      "answer_date",
      "closing_date",
      "expertise_area",
      "activity_areas",
      "tools",
      "active_positionings",
      "crm_created_at",
      "crm_updated_at",
      "raw"
    ]
  },
  person: {
    table: "crm_person",
    key: "id",
    insertOnly: ["id", "kind", "crm_id"],
    search: true,
    cols: [
      "first_name",
      "last_name",
      "title",
      "town",
      "country",
      "state",
      "type_of",
      "emails",
      "phones",
      "linkedin_url",
      "availability",
      "real_availability",
      "experience",
      "skills",
      "tools",
      "languages",
      "diplomas",
      "expertise_areas",
      "activity_areas",
      "mobility_areas",
      "source",
      "evaluations",
      "do_not_contact",
      "main_manager_id",
      "agency_id",
      "crm_created_at",
      "crm_updated_at",
      "raw_list",
      "name_search"
    ]
  },
  positioning: {
    table: "crm_positioning",
    key: "crm_id",
    insertOnly: ["crm_id"],
    cols: [
      "person_id",
      "opportunity_id",
      "state",
      "state_reason",
      "start_date",
      "end_date",
      "comments",
      "created_by",
      "crm_created_at",
      "crm_updated_at",
      "raw"
    ]
  },
  action: {
    table: "crm_action",
    key: "crm_id",
    insertOnly: ["crm_id"],
    cols: [
      "type_of",
      "about_kind",
      "about_id",
      "company_id",
      "body",
      "action_date",
      "created_by",
      "main_manager_id",
      "crm_created_at",
      "crm_updated_at",
      "raw"
    ]
  }
} satisfies Record<string, ListSpec>;

const personSearch = (src: string) =>
  searchSql({
    first: `${src}.first_name`,
    last: `${src}.last_name`,
    title: `${src}.title`,
    skills: `${src}.skills`,
    tools: `${src}.tools`,
    town: `${src}.town`,
    summary: "null"
  });

/** Statement of a list upsert: insert the lines, update them when the key exists. */
export function upsertSql(spec: ListSpec) {
  const all = [...spec.insertOnly, ...spec.cols];
  const ins = [...all.map(q), "synced_at", ...(spec.search ? ["search"] : [])].join(", ");
  const sel = [...all.map(c => `x.${q(c)}`), "now()", ...(spec.search ? [personSearch("x")] : [])].join(", ");
  const upd = [
    ...spec.cols.map(c => `${q(c)} = excluded.${q(c)}`),
    "synced_at = now()",
    "removed_at = null",
    ...(spec.search
      ? [
          `search = ${searchSql({ first: "excluded.first_name", last: "excluded.last_name", title: "excluded.title", skills: "excluded.skills", tools: "excluded.tools", town: "excluded.town", summary: `${spec.table}.summary` })}`
        ]
      : [])
  ].join(", ");
  return `insert into ${spec.table} (${ins}) select ${sel} from jsonb_populate_recordset(null::${spec.table}, $1::jsonb) x on conflict (${q(spec.key)}) do update set ${upd}`;
}

/** Lines with the same CRM update date as the copy's: touched only. Returns the keys touched. */
async function touchUnchanged(tx: Queryable, spec: ListSpec, rows: CopyRow[]): Promise<Set<unknown>> {
  const probe = rows.filter(r => r.crm_updated_at).map(r => ({ k: r[spec.key], u: r.crm_updated_at }));
  if (!probe.length) return new Set();
  const { rows: hit }: import("../db/database.ts").Rows<{ k: string }> = await tx.query(
    `update ${spec.table} t set synced_at = now(), removed_at = null from jsonb_to_recordset($1::jsonb) as x(k text, u timestamptz)
     where t.${q(spec.key)} = x.k and t.crm_updated_at = x.u returning t.${q(spec.key)} as k`,
    [JSON.stringify(probe)]
  );
  return new Set(hit.map(h => h.k));
}

export async function upsertList(tx: Queryable, spec: ListSpec, rows: CopyRow[]) {
  if (!rows.length) return 0;
  const touched = await touchUnchanged(tx, spec, rows);
  const rest = touched.size ? rows.filter(r => !touched.has(r[spec.key])) : rows;
  if (rest.length) await tx.query(upsertSql(spec), [JSON.stringify(rest)]);
  return rows.length;
}

/** The full-record update of one kind of line: `keep` columns keep the list's value when the record gives none; `replace` columns are the record's. */
export const DETAIL = {
  opportunity: {
    table: "crm_opportunity",
    key: "crm_id",
    info: true,
    keep: [
      ["reference", "text"],
      ["title", "text"],
      ["state", "integer"],
      ["type_of", "integer"],
      ["place", "text"],
      ["start_date", "date"],
      ["end_date", "date"],
      ["duration", "text"],
      ["answer_date", "date"],
      ["closing_date", "date"],
      ["expertise_area", "text"],
      ["activity_areas", "jsonb"],
      ["tools", "jsonb"],
      ["active_positionings", "integer"]
    ],
    replace: [["description", "text"]]
  },
  company: {
    table: "crm_company",
    key: "crm_id",
    info: true,
    keep: [
      ["website", "text"],
      ["phone", "text"],
      ["expertise_area", "text"],
      ["town", "text"],
      ["country", "text"],
      ["state", "integer"]
    ],
    replace: [
      ["staff", "text"],
      ["parent_company_id", "text"]
    ]
  },
  person: {
    table: "crm_person",
    key: "id",
    search: true,
    keep: [
      ["title", "text"],
      ["town", "text"],
      ["country", "text"],
      ["state", "integer"],
      ["type_of", "integer"],
      ["emails", "jsonb"],
      ["phones", "jsonb"],
      ["linkedin_url", "text"],
      ["availability", "text"],
      ["real_availability", "text"],
      ["experience", "integer"],
      ["skills", "text"],
      ["tools", "jsonb"],
      ["languages", "jsonb"],
      ["diplomas", "jsonb"],
      ["expertise_areas", "jsonb"],
      ["activity_areas", "jsonb"],
      ["mobility_areas", "jsonb"],
      ["source", "jsonb"],
      ["evaluations", "jsonb"],
      ["do_not_contact", "boolean"]
    ],
    replace: [
      ["hr_manager_id", "text"],
      ["summary", "text"],
      ["description", "text"],
      ["training", "text"],
      ["comments", "text"],
      ["raw_information", "jsonb"],
      ["raw_technical", "jsonb"]
    ]
  }
} satisfies Record<string, DetailSpec>;

export function detailSql(spec: DetailSpec) {
  const defs = [
    `${q(spec.key)} text`,
    ...spec.keep.map(([c, t]) => `${q(c)} ${t}`),
    ...spec.replace.map(([c, t]) => `${q(c)} ${t}`),
    ...(spec.info ? ["information jsonb"] : [])
  ].join(", ");
  const pick = (c: string) => `coalesce(x.${q(c)}, t.${q(c)})`;
  const set = [
    ...spec.keep.map(([c]) => `${q(c)} = ${pick(c)}`),
    ...spec.replace.map(([c]) => `${q(c)} = x.${q(c)}`),
    ...(spec.info ? ["raw = t.raw || jsonb_build_object('information', x.information)"] : []),
    ...(spec.search
      ? [
          `search = ${searchSql({ first: "t.first_name", last: "t.last_name", title: pick("title"), skills: pick("skills"), tools: pick("tools"), town: pick("town"), summary: "x.summary" })}`
        ]
      : []),
    "detail_synced_at = now()"
  ].join(", ");
  return `update ${spec.table} t set ${set} from jsonb_to_recordset($1::jsonb) as x(${defs}) where t.${q(spec.key)} = x.${q(spec.key)}`;
}

export async function updateDetail(tx: Queryable, spec: DetailSpec, rows: CopyRow[]) {
  if (!rows.length) return 0;
  const r = await tx.query(detailSql(spec), [JSON.stringify(rows)]);
  return r.rowCount;
}
