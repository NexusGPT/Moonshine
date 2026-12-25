/* The stand-in of the People Data Labs service: it answers the two addresses the connector calls from the recorded,
   invented records (../recorded/), never from the vendor.

   answer(records, { method, path, query, body }) -> { status, json }      in process (loaded without settings)
     POST /person/search   body { query, size, scroll_token? }: the records the query matches (bool must / filter /
                           should / must_not, term, terms, match, match_phrase, prefix, wildcard, exists, range on dotted paths),
                           `size` at a time; { status: 200, data, total, scroll_token } or the recorded 404
     GET  /person/enrich   ?pdl_id=<id>: { status: 200, likelihood, data } or the recorded 404
   serve({ records, key, force }) -> { base, seen, close() }   the same on http://127.0.0.1:<port 0>/v5, for tests:
     a request whose X-Api-Key is not `key` answers the recorded 401; `force` (a status) answers that recorded reply;
     seen: [{ method, path, body, keyOk }] (never the key itself). */

import http from "node:http";
import { REFUSALS } from "../recorded/replies.ts";

import type { Json, JsonObject } from "../../../../server/connectors/contracts/_shapes.ts";
/** What the stand-in saw of one request. */
export type Seen = { method: string | undefined; path: string; body: JsonObject | null; keyOk: boolean };

const SCROLL = "inv-scroll-";

/** A JSON object, or a stop: what a clause of the query is made of. */
const mapOf = (v: Json | undefined) => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("the stand-in reads an object here");
  return v;
};
/** The list at a name of a clause, [] when it has none. */
const listOf = (v: Json | undefined): Json[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error("the stand-in reads a list here");
  return v;
};

/** Every value at a dotted path, arrays flattened. */
export function valuesAt(rec: Json, field: string) {
  let cur: Json[] = [rec];
  for (const part of field.split(".")) {
    cur = cur
      .flatMap(v => (Array.isArray(v) ? v : [v]))
      .filter(v => v !== null && typeof v === "object" && !Array.isArray(v))
      .map(v => mapOf(v)[part])
      .filter(v => v !== undefined && v !== null);
  }
  return cur.flatMap(v => (Array.isArray(v) ? v : [v])).filter(v => v !== undefined && v !== null);
}
const low = (v: Json) => String(v).toLowerCase();
const words = (v: Json) =>
  low(v)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const one = (clause: Json | undefined) => Object.entries(mapOf(clause))[0];
/** The text a match clause looks for: the value, or the "query" of an object value. */
const textOf = (want: Json) => (typeof want === "object" ? mapOf(want).query : want);
/* The vendor's mapping: a text is searched by its words, every other field holds whole values, found only by the whole value as the
   vendor writes it. A phrase on a whole-value field finds that value alone. */
const TEXTS = ["job_title.text", "experience.title.name.text", "summary", "experience.summary"];
/** A list holds another one, its values next to each other. */
const holds = (xs: string[], ys: string[]) => xs.some((_, i) => ys.every((y, j) => xs[i + j] === y));

export function matches(rec: Json, q: Json): boolean {
  const [kind, arg] = one(q);
  if (kind === "bool") {
    const b = mapOf(arg);
    const all = [...listOf(b.must), ...listOf(b.filter)];
    if (!all.every(c => matches(rec, c))) return false;
    if (listOf(b.must_not).some(c => matches(rec, c))) return false;
    const should = listOf(b.should);
    const min = Number(b.minimum_should_match ?? (all.length ? 0 : 1));
    return !should.length || should.filter(c => matches(rec, c)).length >= min;
  }
  const [field, want] = one(arg);
  const vals = valuesAt(rec, field.replace(/\.text$/, "")).filter(v => typeof v !== "object" && v !== true);
  if (kind === "term") return vals.some(v => v === want);
  if (kind === "terms") return vals.some(v => listOf(want).includes(v));
  if (kind === "match" || kind === "match_phrase") {
    const asked = textOf(want);
    if (!TEXTS.includes(field)) return vals.some(v => v === asked);
    const w = words(asked);
    return vals.some(v => (kind === "match" ? words(v).some(x => w.includes(x)) : holds(words(v), w)));
  }
  if (kind === "prefix") return vals.some(v => String(v).startsWith(String(want)));
  if (kind === "wildcard") return vals.some(v => String(v).includes(String(want).replaceAll("*", "")));
  if (kind === "exists") {
    const f = mapOf(arg).field;
    if (typeof f !== "string") throw new TypeError("the field of an exists clause is not a text");
    return valuesAt(rec, f).length > 0;
  }
  if (kind === "range") {
    const range = mapOf(want);
    return vals.some(
      v =>
        (range.gte == null || v >= range.gte) &&
        (range.lte == null || v <= range.lte) &&
        (range.gt == null || v > range.gt) &&
        (range.lt == null || v < range.lt)
    );
  }
  throw new Error(`the stand-in does not read the clause ${kind}`);
}

export function answer(
  records: JsonObject[],
  {
    method,
    path,
    query = {},
    body = {}
  }: { method?: string; path: string; query?: { [name: string]: string }; body?: JsonObject | null }
) {
  if (method === "POST" && path === "/person/search") {
    if (!body || typeof body.query !== "object") return { status: 400, json: REFUSALS[400] };
    const found = records.filter(r => matches(r, body.query));
    if (!found.length) return { status: 404, json: REFUSALS[404] };
    const size =
      typeof body.size === "number" && Number.isInteger(body.size) && body.size > 0 ? Math.min(body.size, 100) : 1;
    const from =
      typeof body.scroll_token === "string" && body.scroll_token.startsWith(SCROLL)
        ? Number(body.scroll_token.slice(SCROLL.length)) || 0
        : 0;
    const data = found.slice(from, from + size);
    return {
      status: 200,
      json: {
        status: 200,
        data,
        total: found.length,
        scroll_token: from + size < found.length ? SCROLL + (from + size) : null
      }
    };
  }
  if (method === "GET" && path === "/person/enrich") {
    const rec = records.find(r => r.id === query.pdl_id);
    return rec
      ? { status: 200, json: { status: 200, likelihood: 10, data: rec } }
      : { status: 404, json: REFUSALS[404] };
  }
  return { status: 404, json: REFUSALS[404] };
}

export function serve({
  records,
  key,
  force = null
}: {
  records: JsonObject[];
  key: string;
  force?: number | null;
}): Promise<{ base: string; seen: Seen[]; close: () => Promise<void> }> {
  const seen: Seen[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url ?? "", "http://127.0.0.1");
      let body: JsonObject | null = {};
      try {
        body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
      } catch {
        body = null;
      }
      const keyOk = req.headers["x-api-key"] === key;
      seen.push({ method: req.method, path: url.pathname, body, keyOk });
      const path = url.pathname.replace(/^\/v5/, "");
      const out = !keyOk
        ? { status: 401, json: REFUSALS[401] }
        : force
          ? { status: force, json: REFUSALS[force] ?? { status: force } }
          : answer(records, { method: req.method, path, query: Object.fromEntries(url.searchParams), body });
      res.writeHead(out.status, { "content-type": "application/json" });
      res.end(JSON.stringify(out.json));
    });
  });
  return new Promise(resolve => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 0;
      resolve({ base: `http://127.0.0.1:${port}/v5`, seen, close: () => new Promise(r => server.close(() => r())) });
    });
  });
}
