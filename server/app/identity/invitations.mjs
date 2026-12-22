/* The invitations and the setup code of a local installation (the hardening of 9 December 2026).

   The invitation. The team lead's add-member with an e-mail writes a member row with identity = the lower-cased
   e-mail and identity_kind PENDING_KIND (the pending invitation; no session matches that kind, person-query.mjs) and
   issues a one-time code (issueInvitationCode): the code is answered once, to the team lead, and kept only as a
   one-way value (sha-256) in the sign-in library's own table "verification" (step 0008; identifier
   "moonshine-invite:<e-mail>", value "h=<hash>;t=<wrong tries>;u=<0 free | 1 taken>", "expiresAt" 7 days on). A
   sign-up of that e-mail needs the code. It works once; ten wrong codes (a missing one counts) close the invitation;
   adding the same e-mail again replaces the code; withdrawing deletes it with the pending row.

   The setup code. A start that listens beyond this machine (MOONSHINE_LISTEN=all, identity/listen.mjs) while no
   account exists makes a one-time setup code, prints it once on the server's own console, keeps only its hash in
   memory, and drops it at the first account or at the next start. The first sign-up then needs it. The default
   start (this machine only) asks none.

   invitationCheck(db, { env, print, now }) -> mayJoin, the function the sign-in connector asks (connectors/sign-in/local,
   lib/auth.mjs), ONCE per sign-up, in its "before" hook, never while it holds a connection of its own:
     mayJoin(email, { code })   -> true when a free, unexpired, open invitation of that e-mail holds that code; it is then
                                   taken (u=1) in the same statement, so two sign-ups with the right code make one account.
                                   Otherwise false, and the invitation's wrong tries go up by one.
     mayJoin.first({ code })    -> true when the first account may be made: always on this machine only; beyond it, only
                                   with the setup code of this start.
     mayJoin.release(email)     -> a taken invitation whose sign-up then failed (a short password) is free again.
     mayJoin.done(email, kind)  -> the sign-up made the account: the invitation row is deleted; the setup code dies.
   bindInvitation(db, { accountId, email }) -> the member id bound, or null: at the first sign-in of an account with
   that e-mail, the pending row becomes the account's member row (identity = the account id, kind IDENTITY_KIND). */

/** @import { Database, Queryable } from "../db/database.mjs" */
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { IDENTITY_KIND } from "../db/index.mjs";
import { listenPlan } from "./listen.mjs";

export const PENDING_KIND = "local-pending";
/** The one sentence of every refused sign-up (H3); the same words as INVITE_REASON of connectors/sign-in/local/lib/auth.mjs. */
export const SIGN_UP_CLOSED = "This sign-up is not open. Ask your team lead for an invitation code.";
/** A member removed by a team lead: the row stays (its name on old records), no session matches it (person-query.mjs). */
export const REMOVED_KIND = "local-removed";
export const INVITE_PREFIX = "moonshine-invite:";
export const CODE_DAYS = 7;
export const MAX_WRONG = 10;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; /* no 0/O, 1/I/L: read aloud or typed from a screen */
export const CODE_LENGTH = 12; /* 31^12, about 2^59 */

const norm = (/** @type {unknown} */ email) =>
  String(email ?? "")
    .trim()
    .toLowerCase();
/** The code as typed: upper case, without spaces or dashes. */
export const normCode = (/** @type {unknown} */ code) =>
  String(code ?? "")
    .toUpperCase()
    .replace(/[\s-]+/g, "");
export const hashCode = (/** @type {unknown} */ code) => createHash("sha256").update(normCode(code)).digest("hex");

/** A new code, shown as three groups of four (XXXX-XXXX-XXXX). */
export function newCode() {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s.replace(/(.{4})(?=.)/g, "$1-");
}

/** The code of an invitation (issued, or replaced when the e-mail is invited again): answered once, kept hashed. */
export async function issueInvitationCode(/** @type {Queryable} */ tx, /** @type {unknown} */ email) {
  const e = norm(email);
  const code = newCode();
  await tx.query("delete from verification where identifier = $1", [INVITE_PREFIX + e]);
  await tx.query(
    `insert into verification (id, identifier, value, "expiresAt") values ($1, $2, $3, now() + make_interval(days => $4))`,
    [`invite-${hashCode(newCode()).slice(0, 24)}`, INVITE_PREFIX + e, `h=${hashCode(code)};t=0;u=0`, CODE_DAYS]
  );
  return code;
}

/** The invitation withdrawn: its code no longer works. */
export async function deleteInvitationCode(/** @type {Queryable} */ tx, /** @type {unknown} */ email) {
  await tx.query("delete from verification where identifier = $1", [INVITE_PREFIX + norm(email)]);
}

/* One statement takes a free, open, unexpired invitation with that hash whose pending member row exists. */
const TAKE_SQL = `update verification v set value = regexp_replace(v.value, ';u=0$', ';u=1'), "updatedAt" = now()
  where v.identifier = $1 and v.value like $2 and v."expiresAt" > now()
    and substring(v.value from ';t=([0-9]+);')::int < $3
    and exists (select 1 from member m where m.identity_kind = $4 and m.identity = $5)
  returning v.id`;
/* A wrong (or missing) code: one more wrong try on a free invitation. */
const WRONG_SQL = `update verification set value = regexp_replace(value, ';t=[0-9]+;', ';t=' || (substring(value from ';t=([0-9]+);')::int + 1) || ';')
  where identifier = $1 and value like '%;u=0'`;

export function invitationCheck(
  /** @type {Queryable} */ db,
  /** @type {{ env?: NodeJS.ProcessEnv, print?: (line: string) => void, port?: number, announce?: boolean }} */ {
    env = process.env,
    print = line => console.log(line),
    port,
    announce = true
  } = {}
) {
  /* The setup code of this start: made now when the start listens beyond this machine; printed once when no account exists.
     announce: false (the real start, server/server.mjs): the question "is there an account" waits for mayJoin.announce(),
     which the start calls AFTER its database steps (round 3: on a fresh database the table "user" did not exist yet). */
  const wide = listenPlan(env, port ?? 0).wide;
  /** @type {string | null} */
  let setup = null;
  /** @type {string | null} */
  let code = null;
  if (wide) {
    code = newCode();
    setup = hashCode(code);
  }
  const ask = () =>
    !wide || !code
      ? Promise.resolve()
      : Promise.resolve()
          .then(() => db.query('select exists (select 1 from "user") as taken'))
          .then(r => {
            if (r.rows[0].taken) {
              setup = null;
              return;
            }
            print(`[sign-in] SETUP CODE of the first account (this start only; it dies at the first account): ${code}`);
          })
          .catch(e => {
            setup = null;
            console.error(`[sign-in] the setup code was not made: ${e?.code ?? e?.name ?? "error"}`);
          })
          .finally(() => {
            code = null;
          });
  if (announce) ask();

  const mayJoin = async (/** @type {unknown} */ email, /** @type {{ code?: unknown }} */ { code } = {}) => {
    const e = norm(email);
    if (!e) return false;
    const given = normCode(code);
    if (given) {
      const r = await db.query(TAKE_SQL, [
        INVITE_PREFIX + e,
        `h=${hashCode(given)};t=%;u=0`,
        MAX_WRONG,
        PENDING_KIND,
        e
      ]);
      if (r.rows.length) return true;
    }
    await db.query(WRONG_SQL, [INVITE_PREFIX + e]);
    return false;
  };
  mayJoin.first = async (/** @type {{ code?: unknown }} */ { code } = {}) => {
    if (!wide) return true;
    if (!setup || !normCode(code)) return false;
    const a = Buffer.from(setup, "hex");
    const b = Buffer.from(hashCode(code), "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  };
  mayJoin.release = async (/** @type {unknown} */ email) => {
    await db.query("update verification set value = regexp_replace(value, ';u=1$', ';u=0') where identifier = $1", [
      INVITE_PREFIX + norm(email)
    ]);
  };
  mayJoin.done = async (/** @type {unknown} */ email, /** @type {string} */ kind) => {
    if (kind === "first") {
      setup = null;
      return;
    }
    await db.query("delete from verification where identifier = $1 and value like '%;u=1'", [
      INVITE_PREFIX + norm(email)
    ]);
  };
  /** The real start, after its database steps: print the setup code when no account exists (once). */
  mayJoin.announce = () => ask();
  /** For a test only: whether this start holds a setup code. */
  mayJoin.holdsSetup = () => setup !== null;
  return mayJoin;
}

export async function bindInvitation(
  /** @type {Queryable} */ db,
  /** @type {{ accountId?: unknown, email?: unknown }} */ { accountId, email }
) {
  const e = norm(email);
  if (!e || !accountId) return null;
  const r = await db.query(
    `update member set identity = $1, identity_kind = $2
      where identity_kind = $3 and identity = $4
        and not exists (select 1 from member o where o.identity_kind = $2 and o.identity = $1)
      returning id`,
    [String(accountId), IDENTITY_KIND, PENDING_KIND, e]
  );
  return r.rows[0]?.id ?? null;
}
