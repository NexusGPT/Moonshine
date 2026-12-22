/*
   Who may call: as POST /api/v3/copy/people (routes/v3/crm-copy.ts caller and gate): a signed-in
   person of the app's group or the app's own token; the copy is read whatever CRM_MODE says; a copy with no
   tables answers { mode, available: false, empty: true, reason }. The pieces are imported from where crm-copy.ts imports them (its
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

import type { Ctx } from "../../router.ts";
import type { Database, Rows } from "../../db/database.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { z } from "zod";
import { copyReady, Invalid, EMPTY_COPY, namesOf, parseWith } from "../../crm-copy/read/common.ts";
import { personLine, LINE_COLUMNS } from "../../crm-copy/read/person-line.ts";
import { withFileLink } from "../../crm-copy/person-linkedin.ts";
import { stateIsMade } from "../../crm-copy/schema.ts";
import { indexFor } from "../../match/store.ts";
import { loadModel } from "../../match/model.ts";
import { matchNeed } from "../../match/match.ts";

const PATH = "/api/v3/copy/match";
const CODES = new Set(["ok", "invalid", "empty", "building", "memory"]);
/** `[app:match] match: ok ms=34 total=12 returned=12`: a code from a fixed list and numbers only. */
function readLog(_route: string, code: string, counts: Record<string, unknown> = {}) {
  const extra = Object.entries(counts)
    .flatMap(([k, v]) =>
      /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v) ? [` ${k}=${Math.round(v)}`] : []
    )
    .join("");
  console.log(`[app:match] match: ${CODES.has(code) ? code : "ok"}${extra}`);
}
const MODE = "real";
export const RETRY_MS = 2000;
export const TOO_LITTLE_MEMORY = "The server has too little memory for this search.";

/* ---- the body ---- */
/** A text of the body, trimmed (null when empty); a required one refuses none and an empty text. */
const str = (f: string, max: number, required = false) => {
  const trimmed = z
    .string({ error: `${f} is a text` })
    .transform(v => v.trim())
    .refine(t => !required || t !== "", { error: `${f} is required`, abort: true })
    .refine(t => t.length <= max, { error: `${f} is at most ${max} characters` })
    .transform(t => t || null);
  if (!required) return trimmed.nullish().transform(t => t ?? null);
  return z
    .unknown()
    .optional()
    .refine(v => v !== undefined && v !== null, { error: `${f} is required`, abort: true })
    .pipe(trimmed);
};
/** A CRM id of the body, its prefix taken off ("opportunity:12" -> "12"). */
const id = (f: string, prefix: RegExp) => str(f, 60).transform(t => (t ? t.replace(prefix, "") : null));
const EXCEPT = "exceptIds is a list of at most 500 ids";

/** The body of POST /copy/match: the need to match people to (title and text, or its CRM ids) and the search's limits. */
export const matchBodySchema = z
  .preprocess(
    b => b ?? {},
    z.object(
      {
        title: str("title", 300, true),
        text: str("text", 20000),
        spec: z.looseObject({}, { error: "spec is an object" }).nullish(),
        date: z
          .string({ error: "date is an ISO date" })
          .refine(d => !Number.isNaN(Date.parse(d)), { error: "date is an ISO date" })
          .transform(d => new Date(Date.parse(d)).toISOString())
          .nullish(),
        withCv: z.boolean({ error: "withCv is true or false" }).nullish(),
        kind: z.enum(["candidate", "consultant"], { error: "kind is candidate or consultant" }).nullish(),
        exceptIds: z
          .array(z.string({ error: EXCEPT }).max(60, { error: EXCEPT }), { error: EXCEPT })
          .max(500, { error: EXCEPT })
          .nullish(),
        limit: z
          .int({ error: "limit is a whole number from 1 to 200" })
          .min(1, { error: "limit is a whole number from 1 to 200" })
          .max(200, { error: "limit is a whole number from 1 to 200" })
          .nullish(),
        needId: id("needId", /^opportunity:/),
        companyId: id("companyId", /^company:/),
        managerId: id("managerId", /^resource:/)
      },
      { error: "the body is an object" }
    )
  )
  .transform(b => ({
    need: {
      id: b.needId,
      at: b.date ?? new Date().toISOString(),
      company: b.companyId,
      manager: b.managerId,
      title: b.title,
      text: b.text,
      spec: b.spec ?? null
    },
    withCv: b.withCv === true,
    kind: b.kind ?? null,
    exceptIds: b.exceptIds ?? [],
    limit: b.limit ?? 50
  }));
export type MatchBody = z.infer<typeof matchBodySchema>;
/** The checked body of POST /copy/match; throws Invalid with the field's name. */
export const parseMatch = (body: unknown) => parseWith(matchBodySchema, body);

/* ---- who may call, the mode, the copy: as crm-copy.ts caller and gate ---- */
async function gate<T>(
  ctx: Ctx,
  input: () => Promise<T>
): Promise<
  | { stop: { mode: string; available: boolean; empty: boolean; reason: string }; value?: undefined }
  | { value: T; stop?: undefined }
> {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the CRM copy");
  if (person && c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  let value: T;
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

let MODEL: ReturnType<typeof loadModel> | null = null;
const modelOf = () => (MODEL ??= loadModel());
/** Tests: use another model file. */
export const useModel = (m: ReturnType<typeof loadModel>) => {
  MODEL = m;
};

/** The lines of copy/people for the answered ids, in their rank order; a removed person is never answered. */
async function linesOf(db: Database, ids: string[]) {
  if (!ids.length) return new Map();
  const sql = `select ${LINE_COLUMNS} from crm_person p where p.id = any($1::text[]) and p.removed_at is null`;
  const { rows }: Rows<Parameters<typeof personLine>[0]> = await db.query(withFileLink(sql, stateIsMade(db)), [ids]);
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
    handler: async (ctx: Ctx) => {
      const g = await gate(ctx, async () => parseWith(matchBodySchema, await ctx.readJson()));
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
