/*

   POST /api/v3/person/full  { personId, linkedin?, vendorId? }
        200 { person, readAt, credits, stored }   person: the LinkedIn data of the person (the mapped full record of renidly, without a picture,
            a birth date, an age, a gender or the raw record); credits: 0 when the pay-once store held it, 1 when this request read it.
   Who: a signed-in person of the app's group, or the app's token (401 / 403 otherwise: the refusals of the people-search routes).
   Which address: a person of the copy of CRM (candidate:<n> | resource:<n>, real mode) is read from the copy: CRM's own LinkedIn link only
   (crm_person.linkedin_url; a link read from a file is never read here, and a page that sends linkedinFrom "file" is refused). Any other person (sample mode, a person
   found by a search) gives the address the page shows in `linkedin`. No address: 422 refused "No LinkedIn address on this person.", no call.
   The pay-once store (people-run.mjs STORE_PREFIX, the store of the search list): looked up FIRST by the vendor's person id (vendorId, else the
   personId when it is not a copy id), then by LinkedIn handle (value person.handle); held: answered with no call, credits 0, no usage record.
   Not held: ONE call to renidly's profile route by handle (adapters/renidly/client.mjs profile), its usage recorded as the search list's reads
   are (recordUsage of people-search.mjs), the mapped record stored in the same store under the vendor's id (STORE_PREFIX + record id), the
   read time in readAt. Two requests at the same moment pay once: the claim of people-run.mjs (same SQL, ASK_PREFIX + vendor id + ".record"
   when the vendor id is known, so a search list asking the same person at that moment shares it; else ASK_PREFIX + "h:" + handle + ".record").
   The second request waits for the stored record (credits 0), at most ASK_WAIT_MS, else 409 conflict.
   G5, each a plain sentence, no credit counted when the provider returned nothing (the client's own count: a failure costs 0):
     switched off 503, no key 503, out of credits 422, nobody at this address 404, the provider does not answer 503.
   LOCAL COPIES (to remove when exported from people-run.mjs; WIRING.md names the export line): caller, vendorGate's check, CLAIM_SQL, TAKE_SQL,
   REFRESH_SQL, UNCLAIM_SQL, claim, refresh, unclaim, putPart. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { FoundRecord } from "../../found/store.mjs" */
/** @import { ErrorCode } from "../../router.mjs" */
/** The stored full person of one read. @typedef {{ key: string, value: { person?: FoundRecord, readAt?: string } | null }} Stored */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.mjs";
import { resolveCaller } from "../../identity/caller.mjs";
import { recordUsage } from "./people-search.mjs";
import { STORE_PREFIX, ASK_PREFIX, ASK_WAIT_MS, CLAIM_STALE_SECONDS, isRecord } from "./people-run.mjs";
import {
  renidlyAccess,
  profile as renidlyProfile,
  CONTACT_PRICES,
  UNKNOWN_VENDOR
} from "../../../../connectors/people-search/renidly/lib/client.mjs";
import { mapFullRecord } from "../../../../connectors/people-search/renidly/lib/map.mjs";
/* One store wait per request at most. */
import {
  afterFull,
  holdsFull,
  storeBudget
} from "../../found/hooks.mjs"; /* found-store W2: the permanent store gets the same profile */
import { peopleDefault } from "../../adapters/providers/store.mjs";
import { crmMode } from "../../../../src/contracts/crm-connector.mjs";
import { copyReady } from "../../crm-copy/read/common.mjs";

export const PATH = "/api/v3/person/full";
const LOG = "[app:v3-person-full]";
const POLL_MS = 200;
const COPY_ID = /^(candidate|resource):[0-9]{1,18}$/;
/** The plain sentences of G5 and G1 (the screen shows the same words). */
export const SAY = Object.freeze({
  noAddress: "No LinkedIn address on this person.",
  fileAddress:
    "The LinkedIn address of this person was read from a file, not from the CRM: no full info is read for it.",
  off: "The paid people search is switched off on this server. Nothing was read and no credit was used.",
  noKey: "The people search has no key on this server. Nothing was read and no credit was used.",
  keyRefused: "The people search refused its key. Nothing was read and no credit was used.",
  credits: "The people search has no credits left. Nothing was read.",
  nobody: "LinkedIn has nobody at this address. No credit was used.",
  noAnswer: "The people search did not answer. Nothing was read and no credit was used. Try again in a moment.",
  empty: "The people search answered without a profile. Nothing was kept.",
  vendor: "The full info is read through renidly; this server's people search is set to another provider.",
  busy: "This person is being read by another request: try again in a moment."
});

/* ---- local copies of people-run.mjs (to remove when exported) ---- */
async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}
const CLAIM_SQL =
  "insert into app_state (key, value) values ($1, jsonb_build_object('holder', $2::text, 'at', now())) on conflict (key) do nothing returning 1";
const TAKE_SQL = `update app_state set value = jsonb_build_object('holder', $2::text, 'at', now()) where key = $1 and (value->>'at')::timestamptz < now() - interval '${CLAIM_STALE_SECONDS} seconds' returning 1`;
const REFRESH_SQL =
  "update app_state set value = jsonb_set(value, '{at}', to_jsonb(now())) where key = $1 and value->>'holder' = $2 returning 1";
const UNCLAIM_SQL = "delete from app_state where key = $1 and value->>'holder' = $2";
const gotRow = (/** @type {{ rows?: unknown } | null | undefined} */ r) =>
  !!(r && Array.isArray(r.rows) && r.rows.length);
async function claim(/** @type {Database} */ db, /** @type {string} */ key, /** @type {string} */ holder) {
  if (gotRow(await db.query(CLAIM_SQL, [key, holder]))) return true;
  return gotRow(await db.query(TAKE_SQL, [key, holder]));
}
const refresh = async (/** @type {Database} */ db, /** @type {string} */ key, /** @type {string} */ holder) =>
  gotRow(await db.query(REFRESH_SQL, [key, holder]));
const unclaim = (/** @type {Database} */ db, /** @type {string} */ key, /** @type {string} */ holder) =>
  db.query(UNCLAIM_SQL, [key, holder]);
async function putPart(/** @type {Database} */ db, /** @type {string} */ key, /** @type {unknown} */ part) {
  await db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
    on conflict (key) do update set value = app_state.value || excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [key, JSON.stringify(part), "people-run"]
  );
}
/* ---- end of the local copies ---- */

/** The handle of a LinkedIn person address (https://www.linkedin.com/in/<handle>), lower case, or null. */
export function handleOf(/** @type {unknown} */ url) {
  const m = /^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(
    String(url || "").trim()
  );
  if (!m) return null;
  let h;
  try {
    h = decodeURIComponent(m[1]);
  } catch {
    h = m[1];
  }
  h = h.trim().toLowerCase();
  return /^[\p{L}\p{N}_.-]{2,100}$/u.test(h) ? h : null;
}
/** What the page may show of a stored person: no picture (map.mjs already drops them), no raw record, no gender, no birth date or year, no age. */
const HIDDEN = new Set([
  "raw",
  "gender",
  "birthYear",
  "birthDate",
  "age",
  "photo",
  "picture",
  "workEmail",
  "emailConfidence",
  "emailCatchAll",
  "personalEmails",
  "recommendedPersonalEmail",
  "emails",
  "phoneNumbers",
  "mobilePhone",
  "phones",
  "contactAsked",
  "contactAskedAt"
]);
export const viewOf = (/** @type {unknown} */ p) =>
  Object.fromEntries(Object.entries(p && typeof p === "object" ? p : {}).filter(([k]) => !HIDDEN.has(k)));

/** The person and its address: { linkedin, from, vendorId } ; the copy is read for a person of the copy in real mode (CRM's link only). */
const PID = "give the id of the person: personId";
/** The body of a full profile: the person (1 to 200 characters); linkedin, vendorId and linkedinFrom are read by whoIs. */
export const personFullBodySchema = z.preprocess(
  objectOf,
  z.looseObject({ personId: z.string({ error: PID }).min(1, { error: PID }).max(200, { error: PID }) })
);
/** @typedef {z.infer<typeof personFullBodySchema>} PersonFullBody */
async function whoIs(
  /** @type {Ctx} */ ctx,
  /** @type {{ personId: string, linkedin?: unknown, vendorId?: unknown, linkedinFrom?: unknown }} */ b
) {
  const pid = b.personId;
  if (COPY_ID.test(pid) && crmMode() === "real") {
    if (!(await copyReady(ctx.db))) ctx.fail("unavailable", "the CRM copy is not ready on this server");
    /* CRM's own link only, ONE statement on the copy's table: the link read from a file (crm-copy/person-linkedin.mjs) is never read here
       (person-linkedin.test.mjs L9: no module that searches reaches that store) */
    /** @type {Rows<{ linkedin_url: string | null }>} */
    const {
      rows: [r]
    } = await ctx.db.query("select p.linkedin_url from crm_person p where p.id = $1 and p.removed_at is null", [pid]);
    if (!r) ctx.fail("not-found", "this person is not in the CRM copy");
    const li = typeof r.linkedin_url === "string" && r.linkedin_url.trim() ? r.linkedin_url.trim() : null;
    return { linkedin: li, from: li ? "crm" : null, vendorId: null };
  }
  const li = typeof b.linkedin === "string" && b.linkedin.trim() ? b.linkedin.trim() : null;
  const vid =
    typeof b.vendorId === "string" && /^[A-Za-z0-9_.:-]{1,200}$/.test(b.vendorId)
      ? b.vendorId
      : !COPY_ID.test(pid)
        ? pid
        : null;
  return { linkedin: li, from: b.linkedinFrom === "file" ? "file" : "page", vendorId: vid };
}
/** found-store W2: a profile answered from the pay-once store (no paid read) is given to the found store when it does not hold it yet, by key.
    No vendor call. -> {} or { storeMisses } when the found store could not be read or written. */
async function foundToo(
  /** @type {Database} */ db,
  /** @type {Stored} */ s,
  /** @type {string | null} */ vendorId,
  /** @type {string | null} */ handle
) {
  const person = s && s.value && s.value.person;
  if (!person || typeof person !== "object") return {};
  const sb = storeBudget(),
    h = await holdsFull(db, "li:" + handle, { budget: sb }); /* F2: at most 2 s, then a miss, no second wait */
  if (h.held) return {};
  if (h.miss && sb.waited) return { storeMisses: 1 };
  const m = (
    await afterFull(db, {
      vendor: "renidly",
      personId: person.id || vendorId || null,
      handle,
      record: person,
      at: s.value?.readAt || undefined,
      budget: sb
    })
  ).storeMisses;
  return m ? { storeMisses: m } : {};
}
/** The stored full person: by vendor id, then by handle. { key, value } or null. Each one statement. */
async function stored(
  /** @type {Database} */ db,
  /** @type {string | null} */ vendorId,
  /** @type {string | null} */ handle
) {
  if (vendorId) {
    /** @type {Rows<Stored>} */
    const { rows } = await db.query("select key, value from app_state where key = any($1::text[])", [
      [STORE_PREFIX + vendorId]
    ]);
    const r = rows.find(x => x.value && x.value.person && typeof x.value.person === "object");
    if (r) return r;
  }
  /** @type {Rows<Stored>} */
  const { rows } = await db.query(
    "select key, value from app_state where left(key, length($1)) = $1 and lower(value->'person'->>'handle') = $2 limit 1",
    [STORE_PREFIX, handle]
  );
  return rows.find(x => x.value && x.value.person && typeof x.value.person === "object") || null;
}
const answerOf = (/** @type {Stored} */ s, /** @type {number} */ credits) => ({
  person: viewOf(s.value?.person),
  readAt: s.value?.readAt || null,
  credits,
  stored: credits === 0
});
/** G5: the sentence and the error code of a failed read. */
/** @param {{ kind?: string, status?: number | null }} r @returns {[ErrorCode, string]} */
function failOf(r) {
  if (r.kind === "credits") return ["refused", SAY.credits];
  if (r.kind === "key") return ["unavailable", SAY.keyRefused];
  if (r.status === 404) return ["not-found", SAY.nobody];
  if (r.kind === "refused") return ["refused", SAY.nobody];
  return ["unavailable", SAY.noAnswer];
}

export const routes = [
  {
    /* G2: whether the pay-once store holds this person, with NO vendor call (the page asks it on open: a stored person shows no price and its
       block at once). ?personId=&linkedin=&linkedinFrom=&vendorId= -> { stored: false } | { stored: true, person, readAt, credits: 0 };
       a person with no usable address: { stored: false, noAddress: <sentence> }. */
    method: "GET",
    path: PATH,
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const q = (/** @type {string} */ k) => (ctx.query && ctx.query.get ? ctx.query.get(k) : null);
      const personId = q("personId");
      if (typeof personId !== "string" || !personId || personId.length > 200)
        ctx.fail("invalid", "give the id of the person: personId", "personId");
      const b = { personId, linkedin: q("linkedin"), linkedinFrom: q("linkedinFrom"), vendorId: q("vendorId") };
      const p = await whoIs(ctx, b);
      if (!p.linkedin) return { stored: false, noAddress: SAY.noAddress };
      if (p.from === "file") return { stored: false, noAddress: SAY.fileAddress };
      const handle = handleOf(p.linkedin);
      if (!handle) return { stored: false, noAddress: SAY.noAddress };
      const s = await stored(ctx.db, p.vendorId, handle);
      return s ? { ...answerOf(s, 0) } : { stored: false };
    }
  },
  {
    method: "POST",
    path: PATH,
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, personFullBodySchema);
      const v = await peopleDefault(ctx.db);
      if (!v) ctx.fail("unavailable", UNKNOWN_VENDOR);
      if (v !== "renidly") ctx.fail("unavailable", SAY.vendor);
      const p = await whoIs(ctx, b);
      if (!p.linkedin) ctx.fail("refused", SAY.noAddress, "linkedin");
      if (p.from === "file") ctx.fail("refused", SAY.fileAddress, "linkedin");
      const handle = handleOf(p.linkedin);
      if (!handle) ctx.fail("refused", SAY.noAddress, "linkedin");
      /* G3: the store first, no call */
      let s = await stored(ctx.db, p.vendorId, handle);
      if (s) return { ...answerOf(s, 0), ...(await foundToo(ctx.db, s, p.vendorId, handle)) };
      const acc = await renidlyAccess(ctx.db);
      if (acc.error !== undefined) ctx.fail("unavailable", /switched off/.test(acc.error) ? SAY.off : SAY.noKey);
      const holder = randomUUID(),
        ck = `${ASK_PREFIX}${p.vendorId ? p.vendorId : "h:" + handle}.record`;
      let held = false;
      try {
        const t0 = Date.now();
        for (;;) {
          s = await stored(ctx.db, p.vendorId, handle);
          if (s) return answerOf(s, 0);
          if (held) break;
          if (await claim(ctx.db, ck, holder)) {
            held = true;
            continue;
          } /* re-read once: stored between the read and the claim means no call */
          if (Date.now() - t0 >= ASK_WAIT_MS) ctx.fail("conflict", SAY.busy);
          await new Promise(ok => setTimeout(ok, POLL_MS));
        }
        const r = await renidlyProfile(
          acc.key,
          { handle },
          {
            record: rec => recordUsage(ctx.db, rec),
            userId: who.userId ?? null,
            requestId: ctx.requestId,
            attempt: () => refresh(ctx.db, ck, holder)
          }
        );
        if (!r.ok && r.kind === "lost") ctx.fail("conflict", SAY.busy);
        if (!r.ok) {
          const [code, say] = failOf(r);
          console.error(`${LOG} req=${ctx.requestId} the profile read failed: ${r.kind} ${r.status ?? "no status"}`);
          ctx.fail(code, say);
        }
        if (!isRecord(r.record)) ctx.fail("unavailable", SAY.empty);
        const person = mapFullRecord(r.record),
          vid = person.id || p.vendorId || "h:" + handle,
          readAt = new Date(Date.now()).toISOString();
        await putPart(ctx.db, STORE_PREFIX + vid, { full: true, person, readAt });
        const fm = (
          await afterFull(ctx.db, {
            vendor: "renidly",
            personId: person.id || p.vendorId || null,
            handle,
            record: person,
            at: readAt
          })
        ).storeMisses;
        return {
          person: viewOf(person),
          readAt,
          credits: CONTACT_PRICES.record,
          stored: false,
          ...(fm ? { storeMisses: fm } : {})
        };
      } finally {
        if (held) {
          try {
            await unclaim(ctx.db, ck, holder);
          } catch {
            /* the claim ages out after CLAIM_STALE_SECONDS */
          }
        }
      }
    }
  }
];
