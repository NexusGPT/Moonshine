/* The read routes over the CRM copy: Moonshine's own tables of CRM (server/app/crm-copy/), read for the People page and the client page.
   Reads only: no route here writes a line, makes a table or calls CRM.

     GET  /api/v3/copy                    the state of the copy: { mode, available, crm, syncedAt, run, lastFailed, counts }
     POST /api/v3/copy/people             find and page people: { total, offset, limit, tookMs, people, facets?, views? }
     GET  /api/v3/copy/person?id=         candidate:<n> | resource:<n> -> { person, history, historyIn, syncedAt, detailSyncedAt }
     GET  /api/v3/copy/person/history?id= the history of a person whose historyIn is "crm", asked of the CRM now -> { history }
     GET  /api/v3/copy/team               the firm's members and their teams (lane team-copy, crm-copy/team.ts): { people, teams, total, at }, the shapes of the live
                                                GET /api/v3/crm/team; no email in the answer; an empty copy: { people: [], teams: [], total: 0, at: null }
     POST /api/v3/copy/clients            the list of clients; body { ..., rest: true }: every line from `offset` on, in one answer
     GET  /api/v3/copy/client?id= | ?name=   one client: contacts, teams, needs, proposals, placed, activity
     GET  /api/v3/copy/client/proposals?id=&offset=&limit=    the proposals part, more lines
     GET  /api/v3/copy/client/activity?id=&offset=&limit=     the activity part, more lines
     POST /api/v3/copy/requests           the requests of every client (open ones by default), for the Needs list:
                                                body { q?, offset?, limit?, open?, client?, exclude?, sort?, dir? } -> { total, offset, limit, tookMs, requests } (read/open-requests.ts)
     GET  /api/v3/copy/request?id=        opportunity:<n> -> { request }: the list's line + text, expertise, activities, tools (read/one-request.ts); not held: 404 not-found
     POST /api/v3/copy/logos              body {} starts the reading of the clients' logos; { stop: true } stops it:
                                                { mode, available, started, reason, running, total, asked } (crm-copy/logos.ts)
   The logos: the status answer gains `logos` { withDomain, found, none, unknown, noDomain } and a client line of /clients gains `logo` (true | false | null).
   The logos route is the one that writes: the answers of the app's own icon reader, one row per domain in app_state (never a client's name); it calls no other service.

   The doubles (crm-copy/doubles.ts): a searched person and a person of the copy are one person when the LinkedIn address or a mail is the same; a pair that only
   looks alike (same name, same current employer) waits for a recruiter. These routes keep rows in app_state under "@server/crm-doubles." (no name, mail or address in a key):
     POST /api/v3/copy/doubles/check      body { people: [{ ref, name?, linkedin?, mails?, employer? }] } (1 to 200) -> { checked, linked, doubtful, results: [{ ref, links, doubtful }] }
     POST /api/v3/copy/doubles            body { offset?, limit?, refs? } -> { total, offset, limit, pairs: [{ pair, ref, copy, employer, why, at }] }
     POST /api/v3/copy/doubles/decide     body { pair, decision: "same" | "two" } -> { ok, pair, decision, already?, link?

   Who may call: a signed-in person or the app's own token (401 otherwise); a person outside the app's group gets 403 (the rule of routes/v3/crm-sync.ts).
   The copy is Moonshine's own data: it is read whatever the environment says about the CRM (CRM_MODE plays no part here; the page and
   server agreement, point 3). The tables not made: { mode, available: false, empty: true, reason }; tables that hold no row: the
   lists empty and the counts 0, as before (point 4: nothing else changes).
   With no CRM call wired the copy is read as usual; only `crm` of the first route says "not-wired".
   A wrong input answers 400 `invalid` with the field's name. Lines CRM no longer lists carry `removedAt` (people, clients, contacts) and are left out of every count.
   Never in an answer: a raw record, a date of birth, a civility, a picture; a list line holds no mail and no phone. Log lines: the route, a code and counts (read/log.ts). */

import type { Ctx } from "../../router.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { wiredCrmExecute } from "../../../../src/contracts/crm-connector.ts";
import { z } from "zod";
import { objectOf } from "../_body.ts";
import { copyReady, Invalid, NOT_HELD, EMPTY_COPY, parseWith } from "../../crm-copy/read/common.ts";
import {
  peopleBodySchema,
  clientsBodySchema,
  parsePersonId,
  parseClientKey,
  parsePart,
  openRequestsBodySchema,
  parseRequestId
} from "../../crm-copy/read/requests.ts";
import { readLog } from "../../crm-copy/read/log.ts";
import { readStatus } from "../../crm-copy/read/status.ts";
import { readPeople } from "../../crm-copy/read/people.ts";
import { readPerson } from "../../crm-copy/read/person.ts";
import { readLiveHistory } from "../../crm-copy/read/live-history.ts";
import { readClients, clientsRest } from "../../crm-copy/read/clients.ts";
import { findClient, readClient, emptyParts } from "../../crm-copy/read/client.ts";
import { readProposals, readActivity } from "../../crm-copy/read/client-parts.ts";
import { readOpenRequests } from "../../crm-copy/read/open-requests.ts";
import { readOneRequest } from "../../crm-copy/read/one-request.ts";
import {
  checkBodySchema,
  listBodySchema,
  decideBodySchema,
  checkPeople,
  listPairs,
  decidePair,
  doublesLog,
  NotPending,
  Conflict
} from "../../crm-copy/doubles.ts";
import { iconOf, cleanHost } from "./icon.ts";
import {
  iconReader,
  logoReader,
  readLogoCounts,
  markLogos,
  startReading,
  stopReading,
  readingState
} from "../../logos/logos.ts";
import {
  readCopyTeam,
  teamLog
} from "../../crm-copy/team.ts"; /* the firm's members and their teams from the copy (lane team-copy) */
import { parseClientId, readClientLogo, readKeptLogos, sendLogo, logoLog } from "../../logos/client-logos.ts";
import {
  parseCvPerson,
  readPersonCv,
  cvLog
} from "../../files/person-cv.ts"; /* a person's CV records: GET /person/cv (lane person-cv) */
import {
  parsePhotoPerson,
  photoStamps,
  readPersonPhoto,
  sendPersonPhoto,
  photosLog
} from "../../crm-copy/person-photos.ts"; /* a person's picture: GET /person/photo, `photo` of the detail */
import {
  parsePersonOfFiles,
  parseFileId,
  listPersonFiles,
  readPersonFile,
  sendPersonFile,
  filesLog
} from "../../files/person-files.ts"; /* one picture per client (client-logos.ts): GET /logo?client=company:<n>, GET /logos/kept */
import {
  fileText,
  textLog
} from "../../files/person-file-text.ts"; /* a stored file's text, read by the file parser service: GET /person/file/text (lane parser-connect) */
import { parseFile, parserReady } from "../../../../connectors/file-reading/address/lib/index.ts";

/** The body of POST /logos: stop: true ends a running load. */
export const logosBodySchema = z
  .object({ stop: z.boolean({ error: "stop is true or false" }).nullish() }, { error: "the body is an object" })
  .transform(b => ({ stop: b.stop === true }));
const isFileId = (v: string | null): v is string => v !== null;
/** The body of POST /person/file/text: the id of a kept file. */
export const fileTextBodySchema = z.preprocess(
  objectOf,
  z.object({
    id: z
      .unknown()
      .optional()
      .transform(parseFileId)
      .refine(isFileId, { error: "id is the 16 hex characters of a kept file" })
  })
);

const BASE = "/api/v3/copy";
const MODE = "real";
const realLogoReader = iconReader({ iconOf, cleanHost });

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the CRM copy");
  if (person && c.inGroup === false)
    ctx.fail(
      "forbidden",
      "this person is outside the group of the app"
    ); /* the app's own token has no group: it is not refused here */
}

/** The request checked and the copy ready: { stop: answer } or { value }. `input` may throw Invalid. */
async function gate<T>(
  ctx: Ctx,
  route: string,
  input: () => T
): Promise<
  | { stop: { mode: string; available: boolean; empty: boolean; reason: string }; value?: undefined }
  | { value: Awaited<T>; stop?: undefined }
> {
  await caller(ctx);
  let value: Awaited<T>;
  try {
    value = await input();
  } catch (e) {
    if (e instanceof Invalid) {
      readLog(route, "invalid");
      ctx.fail("invalid", e.message, e.field);
    }
    throw e;
  }
  if (!(await copyReady(ctx.db))) {
    readLog(route, "empty");
    return { stop: { mode: MODE, available: false, empty: true, reason: EMPTY_COPY } };
  }
  return { value };
}

const answerOf = (r: { running: boolean; total: number; asked: number }) => ({
  running: r.running,
  total: r.total,
  asked: r.asked
});
const notHeld = (route: string) => {
  readLog(route, "not-found");
  return { mode: MODE, available: false, reason: NOT_HELD };
};
const timed = async <T>(fn: () => T): Promise<[Awaited<T>, number]> => {
  const t = performance.now();
  const out = await fn();
  return [out, performance.now() - t];
};

/* The doubles routes: the gate of `gate` with the log lines of doubles.ts; `by` is the signed-in person's id (null for the app's own token). */
async function doublesGate<T>(
  ctx: Ctx,
  route: string,
  input: () => T
): Promise<
  | { stop: { mode: string; available: boolean; empty: boolean; reason: string }; value?: undefined; by?: undefined }
  | { value: Awaited<T>; by: string | null; stop?: undefined }
> {
  await caller(ctx);
  let value: Awaited<T>;
  try {
    value = await input();
  } catch (e) {
    if (e instanceof Invalid) {
      doublesLog(route, "invalid");
      ctx.fail("invalid", e.message, e.field);
    }
    throw e;
  }
  if (!(await copyReady(ctx.db))) {
    doublesLog(route, "empty");
    return { stop: { mode: MODE, available: false, empty: true, reason: EMPTY_COPY } };
  }
  return { value, by: (await resolveCaller(ctx)).userId ?? null };
}
const CLIENT_PARTS: [string, typeof readProposals | typeof readActivity, number][] = [
  ["proposals", readProposals, 200],
  ["activity", readActivity, 100]
];
const doublesRoutes = [
  {
    method: "POST",
    path: `${BASE}/doubles/check`,
    handler: async (ctx: Ctx) => {
      const g = await doublesGate(ctx, "check", async () => parseWith(checkBodySchema, await ctx.readJson()));
      return g.stop ?? { mode: MODE, available: true, ...(await checkPeople(ctx.db, g.value.people, g.by)) };
    }
  },
  {
    method: "POST",
    path: `${BASE}/doubles`,
    handler: async (ctx: Ctx) => {
      const g = await doublesGate(ctx, "list", async () => parseWith(listBodySchema, await ctx.readJson()));
      return g.stop ?? { mode: MODE, available: true, ...(await listPairs(ctx.db, g.value)) };
    }
  },
  {
    method: "POST",
    path: `${BASE}/doubles/decide`,
    handler: async (ctx: Ctx) => {
      const g = await doublesGate(ctx, "decide", async () => parseWith(decideBodySchema, await ctx.readJson()));
      if (g.stop) return g.stop;
      try {
        return { mode: MODE, available: true, ...(await decidePair(ctx.db, g.value.pair, g.value.decision, g.by)) };
      } catch (e) {
        if (e instanceof NotPending) ctx.fail("not-found", e.message, "pair");
        if (e instanceof Conflict) ctx.fail("conflict", e.message, "decision");
        throw e;
      }
    }
  }
];

export const routes = [
  ...doublesRoutes,
  {
    method: "GET",
    path: BASE,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "status", () => true);
      if (g.stop) return g.stop;
      const [[s, logos], ms] = await timed(() => Promise.all([readStatus(ctx.db), readLogoCounts(ctx.db)]));
      readLog("status", "ok", { ms, candidate: s.counts.candidate, resource: s.counts.resource });
      return { mode: MODE, available: true, crm: wiredCrmExecute() ? "wired" : "not-wired", ...s, logos };
    }
  },
  {
    method: "POST",
    path: `${BASE}/people`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "people", async () => parseWith(peopleBodySchema, await ctx.readJson()));
      if (g.stop) return g.stop;
      const [r, ms] = await timed(() => readPeople(ctx.db, g.value));
      readLog("people", "ok", { ms, total: r.total, returned: r.people.length, words: g.value.words.length });
      return { mode: MODE, available: true, ...r };
    }
  },
  {
    method: "GET",
    path: `${BASE}/person`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "person", () => parsePersonId(ctx.query.get("id")));
      if (g.stop) return g.stop;
      const [[r, ms], photos] = await Promise.all([
        timed(() => readPerson(ctx.db, g.value)),
        photoStamps(ctx.db)
      ]); /* the set: kept a minute (person-photos.ts) */
      if (!r) return notHeld("person");
      const person = {
        ...r.person,
        photo: photos.get(r.person.id) ?? null
      }; /* lane person-photos: the stamp of a kept picture, or null */
      readLog("person", "ok", { ms, history: r.history.length });
      return { mode: MODE, available: true, ...r, person };
    }
  },
  {
    method: "GET",
    path: `${BASE}/person/history`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "person-history", () => parsePersonId(ctx.query.get("id")));
      if (g.stop) return g.stop;
      const [r, ms] = await timed(() => readLiveHistory(ctx.db, g.value));
      if (!r) return notHeld("person-history");
      readLog("person-history", r.history ? "ok" : "failed", { ms, history: r.history?.length ?? 0 });
      return { mode: MODE, available: Boolean(r.history), ...r };
    }
  },
  {
    method: "POST",
    path: `${BASE}/clients`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "clients", async () => {
        const b = await ctx.readJson();
        return clientsRest(b, parseWith(clientsBodySchema, b));
      }); /* rest: true = every line after the first page, one request */
      if (g.stop) return g.stop;
      const [r, ms] = await timed(async () => {
        const page = await readClients(ctx.db, g.value);
        return { ...page, clients: await markLogos(ctx.db, page.clients) };
      });
      readLog("clients", "ok", { ms, total: r.total, returned: r.clients.length });
      return { mode: MODE, available: true, ...r };
    }
  },
  {
    method: "POST",
    path: `${BASE}/requests`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "requests", async () => parseWith(openRequestsBodySchema, await ctx.readJson()));
      if (g.stop) return g.stop;
      const [r, ms] = await timed(() => readOpenRequests(ctx.db, g.value));
      readLog("requests", "ok", { ms, total: r.total, returned: r.requests.length, words: g.value.words.length });
      return { mode: MODE, available: true, ...r };
    }
  },
  {
    method: "GET",
    path: `${BASE}/request`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "request", () => parseRequestId(ctx.query));
      if (g.stop) return g.stop;
      const [r, ms] = await timed(() => readOneRequest(ctx.db, g.value));
      if (!r) {
        readLog("request", "not-found");
        ctx.fail("not-found", "The copy does not hold this request", "id");
      }
      readLog("request", "ok", { ms, proposals: r.request.proposals });
      return { mode: MODE, available: true, ...r };
    }
  },
  {
    method: "POST",
    path: `${BASE}/logos`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "logos", async () => {
        return parseWith(logosBodySchema, await ctx.readJson());
      });
      if (g.stop) return g.stop;
      if (g.value.stop) {
        const { stopping } = stopReading(ctx.db);
        return {
          mode: MODE,
          available: true,
          started: false,
          reason: stopping ? "stop-requested" : "not-running",
          ...answerOf(readingState(ctx.db))
        };
      }
      const r = await startReading(ctx.db, { read: logoReader(realLogoReader) });
      return { mode: MODE, available: true, started: r.started, reason: r.reason, ...answerOf(r) };
    }
  },
  {
    method: "GET",
    path: `${BASE}/logo` /* the kept picture of one client: ONE statement; none kept: 404 */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const id = parseClientId(ctx.query.get("client"));
      if (!id) {
        logoLog("logo", "invalid");
        ctx.fail("invalid", "client is company:<number>", "client");
      }
      const t = performance.now();
      const pic = await readClientLogo(ctx.db, id);
      if (!pic) {
        logoLog("logo", "not-found");
        ctx.fail("not-found", "no logo is kept for this client", "client");
      }
      logoLog("logo", "ok", { ms: performance.now() - t, size: pic.body.length });
      sendLogo(ctx, pic);
    }
  },
  {
    method: "GET",
    path: `${BASE}/person/files` /* a person's files, newest first: ONE statement (person-files.ts) */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const person = parsePersonOfFiles(ctx.query.get("person"));
      if (!person) {
        filesLog("files", "invalid");
        ctx.fail("invalid", "person is candidate:<number> or resource:<number>", "person");
      }
      const [files, ms] = await timed(() => listPersonFiles(ctx.db, person));
      filesLog("files", "ok", { ms, total: files.length });
      return { files };
    }
  },
  {
    method: "GET",
    path: `${BASE}/person/file` /* one kept file: its bytes, ONE statement (person-files.ts) */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const id = parseFileId(ctx.query.get("id"));
      if (!id) {
        filesLog("file", "invalid");
        ctx.fail("invalid", "id is the 16 hex characters of a kept file", "id");
      }
      const [file, ms] = await timed(async () => readPersonFile(ctx.db, id));
      if (!file) {
        filesLog("file", "not-found");
        ctx.fail("not-found", "no file is kept under this id", "id");
      }
      if (file.broken) {
        filesLog("file", "broken");
        ctx.fail("internal", "the kept file cannot be read back whole", "id");
      }
      filesLog("file", "ok", { ms, size: file.body.length });
      sendPersonFile(ctx, file);
    }
  },
  {
    /* A POST, not a GET: it may call the file parser service (an outside call) and keep its answer, which a page of another site
       must not be able to trigger with a person's cookie (a GET is outside the origin rule of identity/gate.ts). Body { id }. */
    method: "POST",
    path: `${BASE}/person/file/text` /* a kept file's text: the kept one (ONE statement), else read by the file parser service and kept (person-file-text.ts) */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const asked = fileTextBodySchema.safeParse(await ctx.readJson());
      if (!asked.success) {
        textLog("invalid");
        return ctx.fail("invalid", asked.error.issues[0].message, "id");
      }
      const { id } = asked.data;
      const [r, ms] = await timed(() => fileText(ctx.db, id, { parse: file => parseFile(file), ready: parserReady() }));
      if (r.refused === "broken") {
        textLog("broken");
        ctx.fail("internal", "the kept file cannot be read back whole", "id");
      }
      if (r.refused) {
        textLog(r.refused);
        ctx.fail("not-found", "no file is kept under this id", "id");
      } /* a hidden file is refused as an unknown one */
      textLog(r.code, { ms, ...r.counts });
      return r.answer;
    }
  },
  {
    method: "GET",
    path: `${BASE}/person/cv` /* a person's CV records, read from their shown files: ONE statement by keys (person-cv.ts) */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const person = parseCvPerson(ctx.query.get("person"));
      if (!person) {
        cvLog("invalid");
        ctx.fail("invalid", "person is candidate:<number> or resource:<number>", "person");
      }
      const [records, ms] = await timed(() => readPersonCv(ctx.db, person));
      cvLog(records.length ? "ok" : "none", {
        ms,
        records: records.length,
        experiences: records.reduce((n, r) => n + r.experiences.length, 0)
      });
      return { records };
    }
  },
  {
    method: "GET",
    path: `${BASE}/person/photo` /* a person's kept picture: its bytes, ONE statement (person-photos.ts) */,
    handler: async (ctx: import("../../router.ts").Ctx) => {
      await caller(ctx);
      const person = parsePhotoPerson(ctx.query.get("person"));
      if (!person) {
        photosLog("photo", "invalid");
        ctx.fail("invalid", "person is candidate:<number> or resource:<number>", "person");
      }
      const [pic, ms] = await timed(async () => readPersonPhoto(ctx.db, person));
      if (!pic) {
        photosLog("photo", "not-found");
        ctx.fail("not-found", "no picture is kept for this person", "person");
      }
      if (pic.broken) {
        photosLog("photo", "broken");
        ctx.fail("internal", "the kept picture cannot be read back whole", "person");
      }
      photosLog("photo", "ok", { ms, size: pic.body.length });
      sendPersonPhoto(ctx, pic);
    }
  },
  {
    method: "GET",
    path: `${BASE}/team` /* the firm's members and their teams from the copy: ONE statement (crm-copy/team.ts) */,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "team", () => null);
      if (g.stop) return g.stop;
      const c = await resolveCaller(ctx); /* the session's email marks `me`; a query or a body never does */
      const [r, ms] = await timed(() => readCopyTeam(ctx.db, { callerEmail: c.via === "session" ? c.email : null }));
      teamLog(r.total ? "ok" : "empty", { ms, total: r.total, teams: r.teams.length });
      return r;
    }
  },
  {
    method: "GET",
    path: `${BASE}/logos/kept` /* which clients have a kept picture: ONE statement */,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const [kept, ms] = await timed(() => readKeptLogos(ctx.db));
      logoLog("kept", "ok", { ms, total: kept.length });
      return { mode: MODE, available: true, kept };
    }
  },
  {
    method: "GET",
    path: `${BASE}/client`,
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, "client", () => parseClientKey(ctx.query));
      if (g.stop) return g.stop;
      const [r, ms] = await timed(async () => {
        const found = await findClient(ctx.db, g.value);
        if (!found) return null;
        const syncedAt = (await ctx.db.query("select max(ended_at) as at from crm_sync_run where state = 'done'"))
          .rows[0].at;
        if (found.pick) return { syncedAt, client: null, matches: found.pick, ...emptyParts(), pick: true };
        return { syncedAt, ...(await readClient(ctx.db, found.row)) };
      });
      if (!r) return notHeld("client");
      const { pick, ...answer } = "pick" in r ? r : { ...r, pick: false };
      readLog(
        "client",
        pick ? "pick" : "ok",
        pick
          ? { ms, matches: "matches" in r ? r.matches.length : 0 }
          : {
              ms,
              contacts: r.contacts.length,
              needs: r.needs.length,
              proposals: r.proposals.total,
              activity: r.activity.total
            }
      );
      return { mode: MODE, available: true, ...answer };
    }
  },
  ...CLIENT_PARTS.map(([part, read, dflt]) => ({
    method: "GET",
    path: `${BASE}/client/${part}`,
    handler: async (ctx: Ctx) => {
      const route = `client-${part}`;
      const g = await gate(ctx, route, () => parsePart(ctx.query, dflt));
      if (g.stop) return g.stop;
      const [
        {
          rows: [held]
        }
      ] = await Promise.all([ctx.db.query("select 1 as x from crm_company where crm_id = $1", [g.value.id])]);
      if (!held) return notHeld(route);
      const [r, ms] = await timed(() => read(ctx.db, g.value.id, g.value.offset, g.value.limit));
      readLog(route, "ok", { ms, total: r.total, returned: r.rows.length });
      return r;
    }
  }))
];
