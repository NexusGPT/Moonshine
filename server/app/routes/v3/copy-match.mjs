/*
   Who may call: as POST /api/v3/copy/people (routes/v3/crm-copy.mjs caller and gate): a signed-in
   person of the app's group or the app's own token; the copy is read whatever CRM_MODE says; a copy with no
   tables answers { mode, available: false, empty: true, reason }. The pieces are imported from where crm-copy.mjs imports them (its
   `gate` is not exported: WIRING.md).
   Body { title (1 to 300 characters, required), text (job text, up to 20,000), spec (the keyword writer's stored answer, an object),
          date (ISO, default now), companyId, managerId, needId (the CRM request's id: its own proposals never count), withCv (boolean,
          default false: only people with a shown CV record), kind ("candidate" | "consultant"), exceptIds (up to 500), limit (1 to 200, 50) }
   Answer { mode, available: true, tookMs, building: false, indexed: { people, withCv, version, builtAt }, total, people: [{ ...the line of
          copy/people (personLine), rank, hasCv, reasons }], model: { name, trainedOn } }
          or, while the index of this version of the copy is built: { mode, available: true, building: true, retryAfterMs: 2000 } at once.
   A person marked removed is never answered (not indexed, and the line read again with removed_at is null); "do not contact" stays, with
   its mark (doNotContact of the line). No birth date, gender, age or picture is read or answered. Nothing is written; the log lines hold a
   route, a code and counts. managerId is accepted and not used by the APP model (it has no manager feature). */

import { resolveCaller } from "../../identity/caller.mjs";
import { copyReady, Invalid, EMPTY_COPY, namesOf } from "../../crm-copy/read/common.mjs";
import { personLine, LINE_COLUMNS } from "../../crm-copy/read/person-line.mjs";
import { withFileLink } from "../../crm-copy/person-linkedin.mjs";
import { stateIsMade } from "../../crm-copy/schema.mjs";
import { indexFor } from "../../match/store.mjs";
import { loadModel } from "../../match/model.mjs";
import { matchNeed } from "../../match/match.mjs";

const PATH = "/api/v3/copy/match";
const CODES = new Set(["ok", "invalid", "empty", "building", "memory"]);
/** `[app:match] match: ok ms=34 total=12 returned=12`: a code from a fixed list and numbers only. */
function readLog(_route, code, counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`[app:match] match: ${CODES.has(code) ? code : "ok"}${extra}`);
}
const MODE = "real";
export const RETRY_MS = 2000;
export const TOO_LITTLE_MEMORY = "The server has too little memory for this search.";

/* ---- the body ---- */
const isObject = b => b && typeof b === "object" && !Array.isArray(b);
const none = v => v === undefined || v === null;
function str(b, f, max, { required = false } = {}) {
  const v = b[f];
  if (none(v)) {
    if (required) throw new Invalid(f, `${f} is required`);
    return null;
  }
  if (typeof v !== "string") throw new Invalid(f, `${f} is a text`);
  const t = v.trim();
  if (required && !t) throw new Invalid(f, `${f} is required`);
  if (t.length > max) throw new Invalid(f, `${f} is at most ${max} characters`);
  return t || null;
}
const id = (b, f, prefix) => {
  const t = str(b, f, 60);
  return t ? t.replace(prefix, "") : null;
};
/** The checked body of POST /copy/match; throws Invalid with the field's name. */
export function parseMatch(body) {
  const b = body ?? {};
  if (!isObject(b)) throw new Invalid(null, "the body is an object");
  const title = str(b, "title", 300, { required: true }),
    text = str(b, "text", 20000);
  if (!none(b.spec) && !isObject(b.spec)) throw new Invalid("spec", "spec is an object");
  let at = new Date().toISOString();
  if (!none(b.date)) {
    if (typeof b.date !== "string" || Number.isNaN(Date.parse(b.date)))
      throw new Invalid("date", "date is an ISO date");
    at = new Date(Date.parse(b.date)).toISOString();
  }
  if (!none(b.withCv) && typeof b.withCv !== "boolean") throw new Invalid("withCv", "withCv is true or false");
  if (!none(b.kind) && !["candidate", "consultant"].includes(b.kind))
    throw new Invalid("kind", "kind is candidate or consultant");
  if (
    !none(b.exceptIds) &&
    (!Array.isArray(b.exceptIds) ||
      b.exceptIds.length > 500 ||
      b.exceptIds.some(x => typeof x !== "string" || x.length > 60))
  )
    throw new Invalid("exceptIds", "exceptIds is a list of at most 500 ids");
  let limit = 50;
  if (!none(b.limit)) {
    if (!Number.isInteger(b.limit) || b.limit < 1 || b.limit > 200)
      throw new Invalid("limit", "limit is a whole number from 1 to 200");
    limit = b.limit;
  }
  return {
    need: {
      id: id(b, "needId", /^opportunity:/),
      at,
      company: id(b, "companyId", /^company:/),
      manager: id(b, "managerId", /^resource:/),
      title,
      text,
      spec: b.spec ?? null
    },
    withCv: b.withCv === true,
    kind: b.kind ?? null,
    exceptIds: b.exceptIds ?? [],
    limit
  };
}

/* ---- who may call, the mode, the copy: as crm-copy.mjs caller and gate ---- */
async function gate(ctx, input) {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the CRM copy");
  if (person && c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  let value;
  try {
    value = await input();
  } catch (e) {
    if (e instanceof Invalid) {
      readLog("match", "invalid");
      ctx.fail("invalid", e.message, e.field);
    }
    throw e;
  }
  if (!(await copyReady(ctx.db))) {
    readLog("match", "empty");
    return { stop: { mode: MODE, available: false, empty: true, reason: EMPTY_COPY } };
  }
  return { value };
}

let MODEL = null;
const modelOf = () => (MODEL ??= loadModel());
/** Tests: use another model file. */
export const useModel = m => {
  MODEL = m;
};

/** The lines of copy/people for the answered ids, in their rank order; a removed person is never answered. */
async function linesOf(db, ids) {
  if (!ids.length) return new Map();
  const sql = `select ${LINE_COLUMNS} from crm_person p where p.id = any($1::text[]) and p.removed_at is null`;
  const { rows } = await db.query(withFileLink(sql, stateIsMade(db)), [ids]);
  const names = await namesOf(
    db,
    rows.map(r => r.mainManagerId)
  );
  return new Map(rows.map(r => [r.id, personLine(r, names)]));
}

export const routes = [
  {
    method: "POST",
    path: PATH,
    handler: async ctx => {
      const g = await gate(ctx, async () => parseMatch(await ctx.readJson()));
      if (g.stop) return g.stop;
      const t0 = performance.now(),
        M = modelOf(),
        st = await indexFor(ctx.db);
      if (st.refused) {
        readLog("match", "memory");
        return { mode: MODE, available: false, reason: TOO_LITTLE_MEMORY };
      }
      if (st.building) {
        readLog("match", "building");
        return { mode: MODE, available: true, building: true, retryAfterMs: RETRY_MS };
      }
      const X = st.ready,
        r = matchNeed(X, M, g.value.need, g.value),
        lines = await linesOf(
          ctx.db,
          r.people.map(p => p.id)
        );
      const people = r.people
        .filter(p => lines.has(p.id))
        .map(p => ({ ...lines.get(p.id), rank: p.rank, hasCv: p.hasCv, reasons: p.reasons }));
      const tookMs = Math.round((performance.now() - t0) * 10) / 10;
      readLog("match", "ok", { ms: tookMs, total: r.total, returned: people.length });
      return {
        mode: MODE,
        available: true,
        tookMs,
        building: false,
        indexed: { people: X.I.n, withCv: X.withCv.size, version: X.version, builtAt: X.builtAt },
        total: r.total,
        people,
        model: { name: M.name, trainedOn: M.trainedOn }
      };
    }
  }
];
