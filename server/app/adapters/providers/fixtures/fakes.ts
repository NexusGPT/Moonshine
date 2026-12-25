/* Invented keys only. */
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { createCipheriv, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { portOf } from "../../../../port-of.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
/** Key files that do not exist: no test reads a real key. */
export const NO_FILE = (name: string) => path.join(here, "no-such-" + name);
export const INVENTED = Object.freeze({
  renidlyRedirect: "inv-renidly-redirect-key-7070",
  pdlRedirect: "inv-pdl-redirect-key-7070",
  unipileRedirect: "inv-unipile-redirect-key-7070",
  renidlyError: "inv-renidly-error-key-5050",
  pdlError: "inv-pdl-error-key-5050",
  unipileError: "inv-unipile-error-key-5050",
  renidly: "inv-renidly-good-key-4821",
  renidlyBad: "inv-renidly-bad-key-0000",
  renidlySetting: "inv-renidly-setting-key-1111",
  pdl: "inv-pdl-good-key-5932",
  pdlBad: "inv-pdl-bad-key-0000",
  pdlSetting: "inv-pdl-setting-key-2222",
  unipile: "inv-unipile-good-key-6043",
  unipileBad: "inv-unipile-bad-key-0000",
  unipileSetting: "inv-unipile-setting-key-3333"
});
/** Two invented master secrets (32 random bytes, base64), made fresh for each run. */
export const SECRET_A = randomBytes(32).toString("base64");
export const SECRET_B = randomBytes(32).toString("base64");

/** A connection by a unix socket path (no host) is let through. */
export function guardFetch() {
  const real = globalThis.fetch;
  const outside: string[] = [];
  const realConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function guarded(...args: unknown[]) {
    const a = Array.isArray(args[0]) ? args[0] : args;
    const o: (net.TcpNetConnectOpts & { path?: string; hostname?: string }) | null =
      a[0] && typeof a[0] === "object" ? a[0] : null;
    const host = o
      ? o.path
        ? null
        : (o.host ?? o.hostname ?? "localhost")
      : typeof a[0] === "string" && !/^\d+$/.test(a[0])
        ? null
        : typeof a[1] === "string"
          ? a[1]
          : "localhost";
    if (host !== null && !["127.0.0.1", "localhost", "::1"].includes(host)) {
      outside.push(`connect ${host}:${o ? o.port : a[0]}`);
      /* refused before any packet: the socket fails on the next tick, as a refused connection does, so a client answers its error */
      process.nextTick(() =>
        this.destroy(Object.assign(new Error("a test opened a connection outside 127.0.0.1"), { code: "ECONNREFUSED" }))
      );
      return this;
    }
    return Reflect.apply(realConnect, this, args);
  };
  globalThis.fetch = async (url, init) => {
    /* the host as fetch reads it (WHATWG URL): "http://127.0.0.1:person3@example.com/" is other.host, refused */
    let host = null;
    try {
      const u = new URL(url instanceof Request ? url.url : String(url));
      host = /^https?:$/.test(u.protocol) ? u.hostname : null;
    } catch {
      host = null;
    }
    if (host === "127.0.0.1") return real(url, init);
    outside.push(String(url).replace(/\?.*$/, ""));
    throw new Error("a test asked an address outside 127.0.0.1");
  };
  return {
    outside,
    restore: () => {
      globalThis.fetch = real;
      net.Socket.prototype.connect = realConnect;
    }
  };
}

type FakeDb = {
  rows: Map<string, unknown>;
  statements: string[];
  calls: { sql: string; params: unknown[] }[];
  configured: boolean;
  broken: boolean;
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number }>;
  transaction(fn: (tx: FakeDb) => unknown): Promise<unknown>;
};

/** A fake database over one shared Map (two objects over the same Map = two servers, one database). */
export function fakeDb(rows: Map<string, unknown> = new Map()) {
  const statements: string[] = [];
  const calls: { sql: string; params: unknown[] }[] = [];
  const db: FakeDb = {
    rows,
    statements,
    calls,
    configured: true,
    broken: false,
    async query(sql: string, params: unknown[] = []) {
      const s = String(sql).replace(/\s+/g, " ").trim();
      db.statements.push(s);
      db.calls.push({ sql: s, params: [...(params || [])] });
      if (db.broken) {
        throw Object.assign(new Error("the invented database is down"), { code: "ECONNREFUSED" });
      }
      if (/^create table if not exists app_state/.test(s)) return { rows: [], rowCount: 0 };
      if (/^select value from app_state where key = \$1$/.test(s)) {
        const v = rows.get(String(params[0]));
        return { rows: v === undefined ? [] : [{ value: structuredClone(v) }], rowCount: v === undefined ? 0 : 1 };
      }
      if (
        /^insert into app_state \(key, value, updated_by\) values \(\$1, \$2::jsonb, \$4\) on conflict \(key\) do update set value = \(app_state\.value \|\| excluded\.value\) - \$3::text\[\]/.test(
          s
        )
      ) {
        const cur = rows.get(String(params[0])) || {},
          add = JSON.parse(String(params[1])),
          next = { ...cur, ...add };
        for (const k of Array.isArray(params[2]) ? params[2] : []) delete next[k];
        rows.set(String(params[0]), next);
        return { rows: [], rowCount: 1 };
      }
      /* a run goes on until it is stopped (people-run.ts goesOn) */
      if (/^update app_state .* <> 'stopped' returning 1$/.test(s)) return { rows: [{}], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    async transaction(fn) {
      return fn(db);
    }
  };
  return db;
}

/** AES-256-GCM, the provider's name as additional data: the shape of a stored box { n, t, c }. */
export function sealForTest(secretB64: string, provider: string, key: string) {
  const n = randomBytes(12),
    c = createCipheriv("aes-256-gcm", Buffer.from(secretB64, "base64"), n);
  c.setAAD(Buffer.from(provider));
  const body = Buffer.concat([c.update(key, "utf8"), c.final()]);
  return { n: n.toString("base64"), t: c.getAuthTag().toString("base64"), c: body.toString("base64") };
}

/** A fake of renidly, People Data Labs and Unipile in one server. Good keys answer 200 (PDL: 404, nobody found); others 401. */
export async function startProviders() {
  const calls: {
    provider: string | null;
    method: string | undefined;
    path: string;
    query: { [name: string]: string };
    key: string;
    body: string;
  }[] = [];
  const good: { [who: string]: string[] } = {
    renidly: [INVENTED.renidly, INVENTED.renidlySetting],
    pdl: [INVENTED.pdl, INVENTED.pdlSetting],
    unipile: [INVENTED.unipile, INVENTED.unipileSetting]
  };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", c => {
      body += c;
    });
    req.on("end", () => {
      const u = new URL(req.url ?? "/", "http://127.0.0.1");
      const who = /\/(people|skills)\/search$/.test(u.pathname)
        ? "renidly"
        : u.pathname.endsWith("/person/search")
          ? "pdl"
          : /\/accounts\/?$/.test(u.pathname)
            ? "unipile"
            : null; /* v1 (adapter, key test) and v2 (route) */
      const sent = req.headers["x-renidly-apikey"] || req.headers["x-api-key"] || "";
      const key = Array.isArray(sent) ? (sent[0] ?? "") : sent;
      calls.push({
        provider: who,
        method: req.method,
        path: u.pathname,
        query: Object.fromEntries(u.searchParams),
        key,
        body
      });
      const send = (s: number, b: unknown) => {
        res.writeHead(s, { "content-type": "application/json" });
        res.end(JSON.stringify(b));
      };
      if (!who) return send(404, { error: "no route" });
      /* a redirect to another path of this same fake ("the other host"): a client that follows it shows up in calls as /elsewhere-host */
      if (/-redirect-key-/.test(key)) {
        res.writeHead(302, { location: `http://127.0.0.1:${portOf(server)}/elsewhere-host` });
        return res.end();
      }
      if (/-error-key-/.test(key)) return send(500, { message: "invented provider fault" });
      if (!good[who].includes(key)) return send(401, { message: "invalid api key" });
      if (who === "renidly")
        return send(200, { success: true, data: [], pagination: { limit: 1, has_more: false, next_cursor: null } });
      if (who === "pdl")
        return send(404, {
          status: 404,
          error: { type: "not_found", message: "No records were found matching your search" }
        });
      return send(200, { object: "AccountList", items: [], cursor: null });
    });
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  const port = portOf(server);
  return {
    calls,
    port,
    renidlyBase: `http://127.0.0.1:${port}/api/data/v1`,
    pdlBase: `http://127.0.0.1:${port}/v5`,
    unipileDsn: `http://127.0.0.1:${port}`,
    stop: () => new Promise(ok => server.close(() => ok(undefined)))
  };
}
