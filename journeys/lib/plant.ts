/* Plants a step's starting state on the scratch database, before the step runs.
     await plant.rows("app_state", [{ key: "x.needs", value: { ... } }])   rows of any table
     await plant.state("x.needs", { ... })                                  one document of app_state (key, value)
     await plant.roster()                                                    the invented people of sample/roster.json
     await plant.sql("select count(*) from app_state")                       a read, to check what is stored
     await plant.clearClients(["Sorrelune Systems"])                       removes the CRM copy's clients of these names first
   Every value goes in as a statement parameter, never into the statement text; table and column
   names must be plain lower-case names. Only the scratch database of the run is reached: the
   connection string is the one the runner passes (JOURNEYS_DATABASE_URL), never typed in a test.
   Planted records are invented data and must say so (scan/invented-names-used.json). */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Client } from "pg";
import vm from "node:vm";
import { pgModule } from "./scratch-db.ts";
import { REPO } from "./repo-copy.ts";
import { moduleAsScript, untypedText } from "../../scripts/lib/module-as-script.ts";

const NAME = /^[a-z_][a-z0-9_]*$/;
const ident = n => {
  if (!NAME.test(n)) throw new Error(`plant: "${n}" is not a plain table or column name`);
  return n;
};

export const ROSTER_FILE = path.join(REPO, "sample", "roster.json");

/* The envelope the page reads. A page document of app_state is used by the page ONLY as { v: <version>, d: <value> }
   with v strictly equal to the version the page asks (public/app/ui/store.ts, get: s.v === v); any other shape is
   silently replaced by the page's built-in sample. The versions are read here, at run time, from the page's own source:
     - DATA_VERSION of public/app/_data/data.ts;
     - the kit's lists, keep("<name>") of public/app/ui/data.ts, read as "x.<name>" at XV = "<prefix>" + DATA_VERSION
       (data.ts: `XV = "1." + (DATA_VERSION || 1)`);
     - every <store>.get("<key>", seed, <version>) of public/app/**, the store's own get("data", ..., DATA_VERSION) of
       store.ts included; a version written as a number is that number, as DATA_VERSION is DATA_VERSION, as XV is XV,
       and an absent one is 1 (store.ts get: version == null -> 1).
   A key read at two different versions is ambiguous: plant.doc refuses it, naming the places. */
const walkJs = dir =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap(e =>
        e.isDirectory()
          ? walkJs(path.join(dir, e.name))
          : e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")
            ? [path.join(dir, e.name)]
            : []
      )
    : [];

/** The top-level arguments of the call whose "(" is at `open` in `text`. */
function callArgs(text, open) {
  const args: string[] = [];
  let depth = 0,
    start = open + 1,
    quote = null;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth += 1;
    else if (c === ")" || c === "]" || c === "}") {
      depth -= 1;
      if (depth === 0) {
        args.push(text.slice(start, i).trim());
        return args;
      }
    } else if (c === "," && depth === 1) {
      args.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  return args;
}

export function pageVersions(root = REPO) {
  const pub = path.join(root, "public", "app");
  const dataFile = path.join(pub, "_data", "data.ts");
  const dv = /\bDATA_VERSION\s*=\s*(\d+)/.exec(existsSync(dataFile) ? untypedText(dataFile) : "");
  if (!dv) throw new Error(`plant: no DATA_VERSION in ${path.relative(root, dataFile)}`);
  const dataVersion = Number(dv[1]);
  const kit = untypedText(path.join(pub, "ui", "data.ts"));
  const xv = /\bXV\s*=\s*"([^"]*)"\s*\+\s*\((?:window\.)?DATA_VERSION\s*\|\|\s*\d+\)/.exec(kit);
  const keepDef =
    /\bkeep\s*=\s*\(\s*(\w+)\s*,\s*\w+\s*\)\s*=>\s*\w+\.get\(\s*"([^"]*)"\s*\+\s*\1\s*,\s*\w+\s*,\s*XV\s*\)/.exec(kit);
  const XV = xv ? `${xv[1]}${dataVersion}` : null;
  const seen = new Map(); // key -> Map(version -> [places])
  const note = (key, version, place) => {
    if (!seen.has(key)) seen.set(key, new Map());
    const m = seen.get(key);
    const k = JSON.stringify(version);
    if (!m.has(k)) m.set(k, { version, places: [] });
    m.get(k).places.push(place);
  };
  // a get with no version argument: the store's default 1, but only when no other place states the version (a later
  // get of a key already read returns the copy that first read made, whatever version it names: store.ts get)
  const NONE = "(no version stated)";
  const valueOf = expr => {
    if (expr === undefined || expr === "") return NONE;
    if (/^\d+$/.test(expr)) return Number(expr);
    if (expr === "XV" && XV) return XV;
    if (/^(?:window\.)?DATA_VERSION(\s*\|\|\s*\d+)?$/.test(expr)) return dataVersion;
    return { unknown: expr };
  };
  /* The seed the page uses when the store holds nothing: the shape of the document. Evaluated in an empty sandbox only
     when it is a plain literal (or an arrow that answers one); a seed written with the page's own names cannot be
     evaluated here and stays "unknown". */
  const seeds = new Map(); // key -> [{ kind: "object"|"list"|"unknown", shape?, place }]
  const seedOf = (key, expr, place) => {
    let kind = "unknown",
      shape;
    if (expr) {
      try {
        let v = vm.runInNewContext(`(${expr})`, {}, { timeout: 200 });
        if (typeof v === "function") v = v();
        if (Array.isArray(v)) kind = "list";
        else if (v && typeof v === "object") {
          kind = "object";
          shape = JSON.parse(JSON.stringify(v));
        }
      } catch {
        kind = "unknown";
      }
    }
    (seeds.get(key) ?? seeds.set(key, []).get(key)).push({ kind, shape, place });
  };
  if (XV && keepDef) {
    kit.split("\n").forEach((l, i) => {
      for (const m of l.matchAll(/\bkeep\(\s*"([a-z0-9._-]+)"/g))
        note(`${keepDef[2]}${m[1]}`, XV, `public/app/ui/data.ts:${i + 1}`);
    });
    for (const m of kit.matchAll(/\bkeep\(\s*"([a-z0-9._-]+)"/g)) {
      const args = callArgs(kit, m.index + "keep".length);
      seedOf(`${keepDef[2]}${m[1]}`, args[1], `public/app/ui/data.ts:${kit.slice(0, m.index).split("\n").length}`);
    }
  }
  for (const f of walkJs(pub)) {
    const text = untypedText(f);
    const consts = new Map(
      [...text.matchAll(/const\s+([A-Z_][A-Z0-9_]*)\s*=\s*"([a-z0-9._-]+)"/g)].map(m => [m[1], m[2]])
    );
    const re =
      path.basename(f) === "store.ts"
        ? /(?:\b(?:AppStore|ST|STO)\.get|(?<![.\w])get)\(/g
        : /\b(?:AppStore|ST|STO)\.get\(/g;
    for (const m of text.matchAll(re)) {
      const open = m.index + m[0].length - 1;
      const args = callArgs(text, open);
      const k = /^"([a-z0-9._-]+)"$/.exec(args[0] ?? "")?.[1] ?? consts.get(args[0]);
      if (!k) continue;
      const line = text.slice(0, m.index).split("\n").length;
      note(k, valueOf(args[2]), `${path.relative(root, f)}:${line}`);
      if (args.length >= 2) seedOf(k, args[1], `${path.relative(root, f)}:${line}`);
    }
  }
  const versions = new Map();
  const problems = new Map();
  for (const [k, m] of seen) {
    let vs = [...m.values()];
    const stated = vs.filter(v => v.version !== NONE);
    vs = stated.length ? stated : [{ version: 1, places: vs.flatMap(v => v.places) }];
    if (vs.length === 1 && typeof vs[0].version !== "object") versions.set(k, vs[0].version);
    else problems.set(k, vs.map(v => `${JSON.stringify(v.version)} at ${v.places.join(", ")}`).join("; "));
  }
  /* The kind of a key's document: "object" (its shape: the parts of every object seed, merged), "list", or "unknown"
     (no seed evaluable, or seeds of different kinds). */
  const shapeOf = k => {
    const ss = (seeds.get(k) ?? []).filter(s => s.kind !== "unknown");
    if (!ss.length) return { kind: "unknown", places: (seeds.get(k) ?? []).map(s => s.place) };
    if (ss.every(s => s.kind === "list")) return { kind: "list", places: ss.map(s => s.place) };
    if (ss.every(s => s.kind === "object"))
      return { kind: "object", shape: Object.assign({}, ...ss.map(s => s.shape)), places: ss.map(s => s.place) };
    return { kind: "unknown", places: ss.map(s => s.place) };
  };
  return {
    dataVersion,
    get: k => versions.get(k),
    has: k => versions.has(k),
    problem: k => problems.get(k),
    keys: () => [...versions.keys()].sort(),
    shapeOf
  };
}

/* The people document "data": the page reads it whole (DATA of public/app/_data/data.ts: note, need, criteria,
   people, factors, home); a part missing makes the page throw and draw nothing. Its shape is read here at run time by
   evaluating that file in a sandbox, never copied: emptyLike keeps every part and empties it (a list [], a text "",
   a number 0, a yes/no false, null stays, an object part by part). A planted person gets every field of the page's
   first person, empty, under the fields the test gives. */
export function pageDataShape(root = REPO) {
  const file = path.join(root, "public", "app", "_data", "data.ts");
  const sandbox: { window: { DATA?: object } } = { window: {} };
  vm.runInNewContext(moduleAsScript(readFileSync(file, "utf8")), sandbox, { filename: file, timeout: 2000 });
  const D = sandbox.window.DATA;
  if (!D || typeof D !== "object") throw new Error(`plant: ${path.relative(root, file)} defines no DATA`);
  return JSON.parse(JSON.stringify(D));
}
export const emptyLike = v =>
  Array.isArray(v)
    ? []
    : v === null
      ? null
      : typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, emptyLike(x)]))
        : typeof v === "string"
          ? ""
          : typeof v === "number"
            ? 0
            : typeof v === "boolean"
              ? false
              : null;
/** The marker a planted document carries to say it is invented (the scan asks for it); the page ignores it. */
export const DATA_MARKERS = ["invented"];
let shapeCache: ReturnType<typeof pageDataShape> | null = null;
const shapeNow = () => (shapeCache ??= pageDataShape());

/** The page's one template of a new need: NEED_KEYS of public/app/ui/screen-need.ts, evaluated in an empty sandbox. */
export function needTemplate(root = REPO) {
  const text = untypedText(path.join(root, "public", "app", "ui", "screen-need.ts"));
  const m = /const NEED_KEYS = (\{[^;]*?\});/.exec(text);
  if (!m) throw new Error("plant: no NEED_KEYS in public/app/ui/screen-need.ts");
  return vm.runInNewContext(`(${m[1]})`, {}, { timeout: 200 });
}

let versionsCache: ReturnType<typeof pageVersions> | null = null;
const versionsNow = () => (versionsCache ??= pageVersions());
const isEnvelope = v =>
  v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).sort().join(",") === "d,v";

export function plantFor(databaseUrl) {
  let client: Client | null = null;
  const connect = async () => {
    if (!databaseUrl)
      throw new Error(
        "plant: no database (JOURNEYS_DATABASE_URL is not set; start the tests with node journeys/run.ts)"
      );
    if (client) return client;
    const { Client: PgClient } = pgModule();
    const own: Client = new PgClient({ connectionString: databaseUrl });
    client = own;
    /* a connection the server ends (the runner drops the scratch database at the end) is let go: the next call connects again */
    own.on("error", () => {
      if (client === own) client = null;
    });
    await own.connect();
    return own;
  };
  const api = {
    async sql(text: string, params: unknown[] = []) {
      const c = await connect();
      return (await c.query(text, params)).rows;
    },
    async rows(table, rows) {
      const c = await connect();
      let n = 0;
      for (const row of rows) {
        const cols = Object.keys(row).map(ident);
        const marks = cols.map((_, i) => `$${i + 1}`);
        const vals = cols.map(k => {
          const v = row[k];
          return v !== null && typeof v === "object" && !(v instanceof Date) && !Buffer.isBuffer(v)
            ? JSON.stringify(v)
            : v;
        });
        await c.query(`insert into ${ident(table)} (${cols.join(", ")}) values (${marks.join(", ")})`, vals);
        n += 1;
      }
      return n;
    },
    /** Removes the CRM copy's clients of these names and what hangs on them (their requests, contacts and actions):
        the tests share one scratch database, so a test that plants a client by name first removes the rows of that
        name another test planted. Answers the count of clients removed. */
    async clearClients(names) {
      const c = await connect();
      const ids = "(select crm_id from crm_company where name = any($1::text[]))";
      for (const t of ["crm_opportunity", "crm_contact", "crm_action"])
        await c.query(`delete from ${t} where company_id in ${ids}`, [names]);
      return (await c.query("delete from crm_company where name = any($1::text[])", [names])).rowCount;
    },
    /** Removes every page document (the keys pageVersions knows) from app_state: a test starts with none of the page
        documents another test planted (rule T3). Server documents (@server/...) and the tables stay. Answers the count. */
    async resetPageDocs() {
      const c = await connect();
      const r = await c.query("delete from app_state where key = any($1::text[])", [versionsNow().keys()]);
      return r.rowCount;
    },
    /** The people document "data", whole: the parts given (each a part of the page's DATA, or the marker
        "invented"), every other part present and empty; each planted person with every field of the page's person. */
    async data(parts, updatedBy = "journey-plant") {
      const shape = shapeNow();
      const unknown = Object.keys(parts ?? {}).filter(k => !(k in shape) && !DATA_MARKERS.includes(k));
      if (unknown.length)
        throw new Error(
          `plant.data: the page's people document has no part ${unknown.join(", ")} (its parts: ${Object.keys(shape).join(", ")})`
        );
      const whole = emptyLike(shape);
      const person = emptyLike(shape.people?.[0] ?? {});
      /* a person as the page's writer stores one: short = the name, initials = the first letters of the first two words,
         upper case (public/app/ui/screen-people.ts:709, the person a recruiter adds by hand); the name cell of a table
         draws p.short (screen-need.ts:699-701) */
      const asStored = p => ({
        ...person,
        ...p,
        short: p.short ?? p.name ?? "",
        initials:
          p.initials ??
          String(p.name ?? "")
            .split(/\s+/)
            .map(w => w[0] || "")
            .slice(0, 2)
            .join("")
            .toUpperCase()
      });
      for (const [k, v] of Object.entries(parts)) whole[k] = k === "people" && Array.isArray(v) ? v.map(asStored) : v;
      return api.doc("data", whole, updatedBy);
    },
    /** A page document in the envelope the page reads for that key: { v: <the page's version>, d: value }. A person's own
        document "own/<user id>/<key>" (server/app/routes/v3/state.ts PERSONAL) takes the version and shape of <key>. */
    async doc(rowKey, value, updatedBy = "journey-plant") {
      const pv = versionsNow();
      const key = rowKey.replace(/^own\/[^/]+\//, "");
      if (pv.problem(key))
        throw new Error(
          `plant.doc: the page reads "${key}" at more than one version (${pv.problem(key)}): not planted`
        );
      if (!pv.has(key))
        throw new Error(`plant.doc: the page reads no document "${key}" (it reads: ${pv.keys().join(", ")})`);
      if (isEnvelope(value))
        throw new Error(
          `plant.doc: "${key}" was given an envelope { v, d }: pass the document's value; plant.doc writes the envelope { v: ${JSON.stringify(pv.get(key))}, d }`
        );
      if (key === "data") {
        const lacks = Object.keys(shapeNow()).filter(k => !(value && typeof value === "object" && k in value));
        if (lacks.length)
          throw new Error(
            `plant.doc: the "data" document lacks parts the page reads (${lacks.join(", ")}): the page would draw nothing; plant the people document with plant.data({ people, ... })`
          );
      }
      /* An object document whose seed the page writes as a literal (pageVersions().shapeOf: x.model, x.ui, x.spec,
         x.inbox, ui.*): a part the page reads and the plant lacks is added, emptied (emptyLike of the seed's part), so the
         page never meets a missing part. A list document, or one whose seed is the page's own code, is written as given. */
      const sh = pv.shapeOf(key);
      let completed: string[] = [];
      /* x.needs: a need as the page itself stores one: every key of its one template of a new need (NEED_KEYS of
         public/app/ui/screen-need.ts, read and evaluated at run time), its counts 0 and texts empty, and the uid the
         template gives every new need (screen-need.ts, O01NEEDTPL.blank; the form of store.ts uid). Given fields win. */
      if (key === "x.needs" && Array.isArray(value)) {
        const tpl = needTemplate();
        value = value.map(n =>
          n && typeof n === "object" && !Array.isArray(n)
            ? {
                ...emptyLike(tpl),
                uid: Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4),
                ...n
              }
            : n
        );
        completed = ["(each need) the template keys and uid"];
      }
      if (sh.kind === "object" && value && typeof value === "object" && !Array.isArray(value)) {
        completed = Object.keys(sh.shape).filter(k => !(k in value));
        if (completed.length)
          value = { ...value, ...Object.fromEntries(completed.map(k => [k, emptyLike(sh.shape[k])])) };
      }
      await api.state(rowKey, { v: pv.get(key), d: value }, updatedBy);
      return { key: rowKey, version: pv.get(key), kind: sh.kind, completed };
    },
    /* What the AI found for a person, as the sample's own people carry it (the field evaluation of a person in "data"): per criterion id a
       status "met", "probable", "not_stated" or "not_met", with the line it quotes. The page scores the person from it and asks no AI. */
    found(of: Record<string, string>, quotes: Record<string, string> = {}) {
      return Object.entries(of).map(([criterion, status]) => ({
        criterion,
        status,
        evidence: quotes[criterion] ?? "Invented line."
      }));
    },
    /* The criteria of needs, as the page's own writer stores them: each criterion whole in x.spec._add (screen-criteria.ts:84,
       the flag isNew it keeps, :108), and on the need its state n.cr = { ids, so,
       S: { w, neutral, from } } (data.ts:216-219, :225-227). A criterion id is used once across all needs (data.ts:216): an id
       a former need already used is given the suffix "-<need's place>". Each need's "spec" part (for example _mine) joins
       x.spec. Returns the needs with cr set (the given crit list kept), to plant with plant.doc("x.needs", ...). */
    async criteria(needs, updatedBy = "journey-plant") {
      const add: object[] = [],
        spec = {},
        used = new Set();
      const out = needs.map((n, place) => {
        if (!n || !Array.isArray(n.crit)) return n;
        if (n.spec && typeof n.spec === "object") Object.assign(spec, n.spec);
        const list = n.crit.map(c => ({ ...c, id: used.has(c.id) ? `${c.id}-${place}` : c.id }));
        list.forEach(c => used.add(c.id));
        const w: Record<string, number> = {};
        for (const c of list) {
          const { w: cw, ...def } = c;
          add.push({ ...def, isNew: true });
          if (!c.must) w[c.id] = cw ?? 10;
        }
        const { spec: _s, ...rest } = n;
        return {
          ...rest,
          crit: list,
          cr: {
            ids: list.map(c => c.id),
            so: list.filter(c => !c.must).map(c => c.id),
            S: { w, neutral: 3, from: "hand" }
          }
        };
      });
      await api.doc("x.spec", { ...spec, _add: add }, updatedBy);
      return out;
    },
    async state(key, value, updatedBy = "journey-plant") {
      const pv = versionsNow();
      if (pv.has(key) && !(isEnvelope(value) && value.v === pv.get(key))) {
        throw new Error(
          `plant.state: "${key}" is a document the page reads as { v: ${JSON.stringify(pv.get(key))}, d: ... }; the page reads this value as its own sample instead: plant it with plant.doc("${key}", <the value>)`
        );
      }
      const c = await connect();
      await c.query(
        "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by",
        [key, JSON.stringify(value), updatedBy]
      );
    },
    roster() {
      if (!existsSync(ROSTER_FILE)) {
        throw new Error(
          "plant: sample/roster.json does not exist yet (the invented sample comes with its own lane); a step that needs planted people waits for it"
        );
      }
      return JSON.parse(readFileSync(ROSTER_FILE, "utf8"));
    },
    async close() {
      if (client) await client.end();
      client = null;
    }
  };
  return api;
}
