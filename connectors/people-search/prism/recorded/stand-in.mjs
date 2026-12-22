/* A stand-in of the service on 127.0.0.1 (the port given, else port 0: the port it got is read back) serving the recorded replies of replay.mjs.
   Test use only; nothing leaves this machine.
     S.base      the address to give the connector (…/api/v1)
     S.calls     every request { method, path, body, auth, idem }
     S.script    answers to give instead, in order, one per request: { status, file } or { status, body }, optional headers and
                 delayMs (the answer comes that much later);
                 { drop: true } closes the connection with no answer; truncate: true sends the status, then closes the
                 connection after a part of the body; { status, reply: (request body) => answer } answers from what was asked
     /moved/…    answers 302 to the same route under S.base (the redirect a key must never follow)
     S.pool      rows of the service to search instead of the recorded pages (null: the recorded pages). As the service does:
                 POST /searches answers the first max_results rows not in its exclude_person_ids; POST /searches/{id}/more
                 the next rows no search of its chain returned (whichever search of the chain is asked), at its own
                 max_results, else the chain's; each answer is a new search with a new id, an unknown id 404.
     S.byPlace   when true, a search of S.pool with requirements.locations answers only the rows whose location holds every
                 part of one of them, in any case (the service's place check, simply)
     S.byLanguage  when true, a search of S.pool with requirements.languages answers only the rows whose languages hold every
                 one of them, in any case (the service's language check, simply)
     S.charged   the id of every row S.pool answered: the service charges each person returned */

import http from "node:http";
import { reply, recorded } from "./replay.mjs";

/** The service's JSON, of any shape. @typedef {ReturnType<typeof JSON.parse>} Json */
/** @typedef {{ status?: number, file?: string, body?: Json, headers?: Record<string, string>, delayMs?: number, drop?: boolean,
      truncate?: boolean, reply?: (body: Json) => Json }} Scripted */
/** @typedef {{ method: string, path: string, body: Json, auth: string | null, idem: string | string[] | null }} Asked */
export async function startStandIn({ port = 0 } = {}) {
  const S = {
    /** @type {Asked[]} */
    calls: [],
    /** @type {Scripted[]} */
    script: [],
    recorded,
    /** @type {Json[] | null} */
    pool: null,
    /** @type {string[]} */
    charged: [],
    byPlace: false,
    byLanguage: false,
    base: "",
    stop: () => Promise.resolve()
  };
  /** @type {Map<string, { held: Set<string>, max: number }>} */
  const searches =
    new Map(); /* search id -> its chain { held: the ids its chain returned or left out, max: the first page's max_results } */
  /* one search of S.pool: the first page (from null) or the next of the chain of search `from` */
  const poolSearch = (/** @type {string | null} */ from, /** @type {Json} */ body) => {
    const before = from ? searches.get(from) : null;
    if (from && !before) return { status: 404, body: recorded("error-404.json") };
    const chain = before || { held: new Set(body?.exclude_person_ids || []), max: body?.max_results ?? 25 };
    const places = S.byPlace && Array.isArray(body?.requirements?.locations) ? body.requirements.locations : null;
    const at = (/** @type {Json} */ p) =>
      !places ||
      places.some((/** @type {unknown} */ x) =>
        String(x)
          .split(",")
          .every(part =>
            String(p.location ?? "")
              .toLowerCase()
              .includes(part.trim().toLowerCase())
          )
      );
    const langs =
      S.byLanguage && Array.isArray(body?.requirements?.languages)
        ? body.requirements.languages.map((/** @type {Json} */ l) => String(l.language).toLowerCase())
        : null;
    const speaks = (/** @type {Json} */ p) =>
      !langs ||
      langs.every((/** @type {string} */ l) =>
        (p.languages || []).some((/** @type {unknown} */ x) => String(x).toLowerCase() === l)
      );
    const results = (S.pool ?? [])
      .filter(p => !chain.held.has(p.id) && at(p) && speaks(p))
      .slice(0, body?.max_results ?? chain.max);
    for (const p of results) {
      chain.held.add(p.id);
      S.charged.push(p.id);
    }
    const id = `00000000-0000-4000-9000-${String(searches.size + 1).padStart(12, "0")}`;
    searches.set(id, chain);
    return {
      status: 200,
      body: { ...recorded("search-page1.json"), id, parent_id: from, credits_charged: results.length, results }
    };
  };
  /** @param {http.ServerResponse} res @param {number} status @param {Json} body @param {Record<string, string>} [headers] */
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", c => {
      raw += c;
    });
    req.on("end", () => {
      const u = new URL(req.url ?? "/", "http://127.0.0.1");
      let body = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = null;
      }
      S.calls.push({
        method: req.method ?? "GET",
        path: u.pathname,
        body,
        auth: req.headers.authorization || null,
        idem: req.headers["idempotency-key"] || null
      });
      if (u.pathname.startsWith("/moved/"))
        return send(res, 302, "", { location: S.base + u.pathname.slice("/moved".length) });
      const s = S.script.shift();
      if (s?.drop) return req.socket.destroy();
      if (s?.truncate) {
        res.writeHead(s.status ?? 200, { "content-type": "application/json", "content-length": "4000" });
        return res.write('{"error":{"co', () => req.socket.destroy());
      }
      if (s) {
        const go = () =>
          send(res, s.status ?? 200, s.reply ? s.reply(body) : s.file ? recorded(s.file) : s.body, s.headers);
        return s.delayMs ? void setTimeout(go, s.delayMs) : go();
      }
      const PREFIX = "/api/v1";
      if (!u.pathname.startsWith(PREFIX)) return send(res, 404, recorded("error-404.json"));
      const m =
        S.pool && req.method === "POST" && /^\/searches(?:\/([^/]+)\/more)?$/.exec(u.pathname.slice(PREFIX.length));
      const r = m ? poolSearch(m[1] ?? null, body) : reply(req.method ?? "GET", u.pathname.slice(PREFIX.length), body);
      return send(res, r.status, r.body);
    });
  });
  await new Promise(ok => server.listen(port, "127.0.0.1", () => ok(null)));
  const at = server.address();
  S.base = `http://127.0.0.1:${typeof at === "object" && at ? at.port : port}/api/v1`;
  S.stop = () =>
    new Promise(ok => {
      server.closeAllConnections();
      server.close(() => ok());
    });
  return S;
}
