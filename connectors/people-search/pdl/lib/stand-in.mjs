/* The stand-in of the People Data Labs service: it answers the two addresses the connector calls from the recorded,
   invented records (../recorded/), never from the vendor.

   answer(records, { method, path, query, body }) -> { status, json }      in process (the paid switch off)
     POST /person/search   body { query, size, scroll_token? }: the records the query matches (bool must / filter /
                           should / must_not, term, terms, match, match_phrase, prefix, exists, range on dotted paths),
                           `size` at a time; { status: 200, data, total, scroll_token } or the recorded 404
     GET  /person/enrich   ?pdl_id=<id>: { status: 200, likelihood, data } or the recorded 404
   serve({ records, key, force }) -> { base, seen, close() }   the same on http://127.0.0.1:<port 0>/v5, for tests:
     a request whose X-Api-Key is not `key` answers the recorded 401; `force` (a status) answers that recorded reply;
     seen: [{ method, path, body, keyOk }] (never the key itself). */

import http from "node:http";
import { REFUSALS } from "../recorded/replies.mjs";

/** @import { Json, JsonObject } from "../../../../server/connectors/contracts/_shapes.mjs" */
/** What the stand-in saw of one request. @typedef {{ method: string | undefined, path: string, body: JsonObject | null, keyOk: boolean }} Seen */

const SCROLL = "inv-scroll-";

/** A JSON object, or a stop: what a clause of the query is made of. @param {Json | undefined} v */
const mapOf = v => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("the stand-in reads an object here");
  return v;
};
/** The list at a name of a clause, [] when it has none. @param {Json | undefined} v @returns {Json[]} */
const listOf = v => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error("the stand-in reads a list here");
  return v;
};

/** Every value at a dotted path, arrays flattened. @param {Json} rec @param {string} field */
export function valuesAt(rec, field) {
  /** @type {Json[]} */
  let cur = [rec];
  for (const part of field.split(".")) {
    cur = cur
      .flatMap(v => (Array.isArray(v) ? v : [v]))
      .filter(v => v !== null && typeof v === "object" && !Array.isArray(v))
      .map(v => mapOf(v)[part])
      .filter(v => v !== undefined && v !== null);
  }
  return cur.flatMap(v => (Array.isArray(v) ? v : [v])).filter(v => v !== undefined && v !== null);
}
const low = (/** @type {Json} */ v) => String(v).toLowerCase();
const words = (/** @type {Json} */ v) =>
  low(v)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const one = (/** @type {Json | undefined} */ clause) => Object.entries(mapOf(clause))[0];
/** The text a match clause looks for: the value, or the "query" of an object value. */
const textOf = (/** @type {Json} */ want) => (typeof want === "object" ? mapOf(want).query : want);

/** @param {Json} rec @param {Json} q @returns {boolean} */
export function matches(rec, q) {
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
  const vals = valuesAt(rec, field).filter(v => typeof v !== "object" && v !== true);
  if (kind === "term") return vals.some(v => low(v) === low(want));
  if (kind === "terms") return vals.some(v => listOf(want).map(low).includes(low(v)));
  if (kind === "match") {
    const w = words(textOf(want));
    return vals.some(v => words(v).some(x => w.includes(x)));
  }
  if (kind === "match_phrase") return vals.some(v => low(v).includes(low(textOf(want))));
  if (kind === "prefix") return vals.some(v => low(v).startsWith(low(want)));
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

/** @param {JsonObject[]} records @param {{ method?: string, path: string, query?: { [name: string]: string }, body?: JsonObject | null }} request */
export function answer(records, { method, path, query = {}, body = {} }) {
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

/** @param {{ records: JsonObject[], key: string, force?: number | null }} given
    @returns {Promise<{ base: string, seen: Seen[], close: () => Promise<void> }>} */
export function serve({ records, key, force = null }) {
  /** @type {Seen[]} */
  const seen = [];
  const server = http.createServer((req, res) => {
    /** @type {Buffer[]} */
    const chunks = [];
    req.on("data", (/** @type {Buffer} */ c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url ?? "", "http://127.0.0.1");
      /** @type {JsonObject | null} */
      let body = {};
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
