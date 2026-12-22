/* The options of the library Better Auth for the local sign-in (connectors/sign-in/local/). The library does every
   part of the work: it keeps the accounts in its own tables (user, session, account, verification: database step
   0008 of the app), hashes and checks the passwords, opens, reads and ends the sessions and writes the cookies.
   This file only chooses its options:
     - e-mail and password, no mail check (no mail is sent in this version, nothing waits for one);
     - two fields of the user that only the server writes (input: false): role ("lead" or "recruiter", the keys of
       `roles:` in moonshine.settings.yaml) and administrator (true or false). The first account made on an empty
       database is the administrator and a team lead; every later one is a recruiter (the hook below). A sign-up
       that names either field does not set it: the library keeps the default, then the hook writes the real value;
     - the cookies are named moonshine.<name> (the session: moonshine.session_token; on https the library adds its
       __Secure- prefix);
     - no usage reporting to the library's makers unless BETTER_AUTH_TELEMETRY is 1 or true (telemetryOn);
     - one log line for every refused sign-in (logLine), so the log does not tell an unknown e-mail from a wrong password;
     - the base address and the trusted origins come from addressOf(env), never from a request (the handler of
       index.mjs refuses a request that arrives under another name);
     - an account is made without an invitation ONLY when it becomes the administrator (the first of an empty
       database); one about to be made a recruiter needs mayJoin(e-mail) to answer true within INVITE_WAIT_MS, asked in
       the create hook where the role is decided (the early check of the sign-up hook only spares work). */

import { createAuthMiddleware, APIError } from "better-auth/api";
import { BASE_ERROR_CODES } from "better-auth";
import { productName } from "../../../../server/settings/load.mjs";
import { codeOf } from "../../../../server/connectors/errors.mjs";

/** @import { Db, Env, MayJoin } from "../../../../server/connectors/contracts/_shapes.mjs" */
/** @typedef {ReturnType<typeof addressOf>} Where */

export const BASE_PATH = "/api/auth";
export const COOKIE_PREFIX = "moonshine";
export const ROLE_LEAD = "lead";
export const ROLE_RECRUITER = "recruiter";

/** The role and the administrator flag of the next account: the first one on an empty database leads and administers. */
export async function rolesOfNextAccount(/** @type {Db} */ pool) {
  const r = await pool.query('select exists (select 1 from "user") as taken');
  return r.rows[0].taken ? { role: ROLE_RECRUITER, administrator: false } : { role: ROLE_LEAD, administrator: true };
}

/* The library's own lines that would tell an unknown e-mail from a wrong password in the server log
   (node_modules/better-auth/dist/api/routes/sign-in.mjs, warn level): written as one line for both. */
export const REFUSED_LINE = "a sign-in was refused: the e-mail or the password is wrong";
const TELLING = new Set(["User not found", "Invalid password", "Password not found"]);

/** The library's logger option `log(level, message, ...args)`: every line as the library writes it, but one line for a refused sign-in. */
export function logLine(/** @type {string} */ level, /** @type {string} */ message, /** @type {unknown[]} */ ...args) {
  const text = `${level.toUpperCase()} [Better Auth]: ${TELLING.has(message) ? REFUSED_LINE : message}`;
  if (level === "error") console.error(text, ...args);
  else if (level === "warn") console.warn(text, ...args);
  else console.log(text, ...args);
}

/** Usage reporting to the library's makers: off, unless BETTER_AUTH_TELEMETRY is "1" or "true" (the library's own switch). */
export const telemetryOn = (/** @type {Env} */ env = {}) =>
  /^(1|true)$/i.test(String(env.BETTER_AUTH_TELEMETRY ?? "").trim());

/* The address sign-in accepts. Never taken from a request: BETTER_AUTH_URL when set (that origin only), else
   http://localhost:<PORT> and http://127.0.0.1:<PORT> (PORT of the environment, else 3000). */
export const DEFAULT_PORT = "3000";
export function addressOf(/** @type {Env} */ env = {}) {
  const typed = typeof env.BETTER_AUTH_URL === "string" ? env.BETTER_AUTH_URL.trim() : "";
  if (typed) {
    let u;
    try {
      u = new URL(typed);
    } catch {
      return { reason: "BETTER_AUTH_URL is not an address (for example https://moonshine.example.com)" };
    }
    if (u.protocol !== "http:" && u.protocol !== "https:")
      return { reason: "BETTER_AUTH_URL must start with http:// or https://" };
    return { base: u.origin, origins: [u.origin], hosts: new Set([u.host.toLowerCase()]), typed: true };
  }
  const port = String(env.PORT ?? "").trim() || DEFAULT_PORT;
  const origins = [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
  return { base: origins[0], origins, hosts: new Set(origins.map(o => new URL(o).host)), typed: false };
}
export const foreignWords = (/** @type {Where} */ where) =>
  `set the app's address (BETTER_AUTH_URL) to sign in from this address; sign-in accepts ${where.origins?.join(" and ")}`;

/* Who may make an account (the hardening of 9 December 2026).
   - The first account of an empty database: mayJoin.first({ code }) decides (on this machine only it always says
     yes; beyond it, only with the setup code the start printed). No mayJoin given: yes, as before.
   - Every later one: mayJoin(e-mail, { code }) with the invitation code of the sign-up's body ("code").
   The question is asked ONCE per sign-up, in the "before" hook, before the library opens any connection of its own
   for that sign-up (H7). The create hook, where the role is decided, only reads what the before hook decided
   (`granted`, in memory). Every refusal is one status (403) and one sentence (H3), the same whether the e-mail is
   not invited, already has an account, or came with a wrong or missing code. */
export const INVITE_REASON = "This sign-up is not open. Ask your team lead for an invitation code.";
/** One reason for every refused sign-up, the loser of a race of first sign-ups included. */
export const RACE_REASON = INVITE_REASON;
export const INVITE_CODE = "SIGN_UP_NOT_OPEN";
/** The longest wait for mayJoin; no answer by then is a refusal. */
export const INVITE_WAIT_MS = 5000;

/** The answer of fn within INVITE_WAIT_MS, true only for true; a throw, another value or no answer is false. */
async function withinWait(/** @type {() => unknown} */ fn) {
  let timer;
  const late = new Promise(ok => {
    timer = setTimeout(() => ok(false), INVITE_WAIT_MS);
    timer.unref?.();
  });
  try {
    return (await Promise.race([Promise.resolve().then(fn), late])) === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
/** true only when mayJoin answers true within INVITE_WAIT_MS (kept for the callers of round 4). */
export const invited = (
  /** @type {MayJoin | null | undefined} */ mayJoin,
  /** @type {string} */ email,
  /** @type {string} */ code
) => (typeof mayJoin === "function" ? withinWait(() => mayJoin(email, { code })) : Promise.resolve(false));

const refuse = () => new APIError("FORBIDDEN", { message: INVITE_REASON, code: INVITE_CODE });
const SIGN_UP = "/sign-up/email";
/* The password minimum (round 2): 10 characters, the Welcome page's own number, enforced here for the first account, an
   invited sign-up and every later change (change-password, reset-password), in one sentence that names the number; the
   library's minimum is set to the same number, and its own words never reach a caller (the before hook answers first). */
export const PASSWORD_MIN = 10;
export const PASSWORD_SHORT = `The password must have at least ${PASSWORD_MIN} characters.`;
const NEW_PASSWORD_PATHS = new Set(["/change-password", "/reset-password"]);
const tooShort = () => new APIError("BAD_REQUEST", { message: PASSWORD_SHORT, code: "PASSWORD_TOO_SHORT" });
const SIGN_IN = "/sign-in/email";
const mailOf = (/** @type {unknown} */ v) =>
  String(v ?? "")
    .trim()
    .toLowerCase();

async function anyAccount(/** @type {Db} */ pool) {
  return (await pool.query('select exists (select 1 from "user") as taken')).rows[0].taken;
}

/* The limits on guesses (H4), on by default, with no setting:
   - by address, the library's own rate limit: /sign-in/email and /sign-up/email 10 a minute, every other address of
     the library 100 in 10 seconds (its default). The address is the socket's (PEER_HEADER, written by the connector's
     handler from req.socket.remoteAddress over any value a client sent), never x-forwarded-for or another header a
     client controls. Kept in memory, per connector (customStorage), on the clock `now` (a test gives its own).
   - by e-mail, beside the library (it has none): 5 refused sign-ins or sign-ups of one e-mail within 15 minutes close
     that e-mail for 15 minutes after the last refusal (429, the library's own words); a correct sign-in after the wait
     gets in and clears the count. Counted for any e-mail, known or not, so the count tells nothing.
   - the invitation code: 10 wrong codes close that invitation (server/app/identity/invitations.mjs).
   Why these numbers: a person mistypes a password a few times, not five in a row within minutes; a team signs up
   a few people a minute from one office address, not ten; 10 a minute from one address and 5 per e-mail per 15
   minutes leave an attacker about 20 password guesses an hour per e-mail. */
export const PEER_HEADER = "x-moonshine-peer";
export const LIMITS = Object.freeze({
  perAddress: { window: 60, max: 10 },
  perMail: { failures: 5, windowMs: 15 * 60_000, closedMs: 15 * 60_000, crowd: 30, slowMs: 1000 }
});
export const TOO_MANY = "Too many requests. Please try again later.";

/** The library's rate-limit store, in memory, on the clock `now`: the library's rule (a window from the first request). */
export function memoryLimitStore(now = Date.now) {
  /** @type {Map<string, { first: number, count: number }>} */
  const held = new Map();
  return {
    async consume(/** @type {string} */ key, /** @type {{ window: number, max: number }} */ rule) {
      const t = now();
      const w = rule.window * 1000;
      const d = held.get(key);
      if (!d || t - d.first >= w) {
        held.set(key, { first: t, count: 1 });
        return { allowed: true, retryAfter: null };
      }
      if (d.count >= rule.max) return { allowed: false, retryAfter: Math.max(1, Math.ceil((d.first + w - t) / 1000)) };
      d.count += 1;
      return { allowed: true, retryAfter: null };
    }
  };
}

/* The per-e-mail count of refusals (beside the library; round 2 of the hardening). Two rules, neither of which lets a
   stranger lock a real person out:
   - CLOSED, by e-mail AND address: 5 refusals of one e-mail from one address within 15 minutes close that e-mail FOR THAT
     ADDRESS for 15 minutes after the last refusal. A stranger who knows a colleague's e-mail closes it only for the
     stranger's own address; the colleague, from any other address, signs in as before.
   - SLOWED, by e-mail across every address: 30 refusals of one e-mail within 15 minutes (from many addresses: guessing
     spread over a network) make every further sign-in or sign-up of that e-mail wait slowMs (1 s) before it is answered,
     until the count falls under 30. It slows guessing; it never refuses, so the real person still gets in.
   While CLOSED the answer is the refusal of that address itself, word for word: a sign-in gets the library's 401
   "Invalid email or password" (after hashing the given password, as a wrong password does), a sign-up the one sentence. */
export function mailLimit(now = Date.now, { failures, windowMs, closedMs, crowd, slowMs } = LIMITS.perMail) {
  /** @type {Map<string, number[]>} */
  const pairs = new Map(); /* "<e-mail> <address>" -> [refusal times] */
  /** @type {Map<string, number[]>} */
  const mails = new Map(); /* "<e-mail>" -> [refusal times, every address] */
  const keep = (/** @type {number[]} */ list, /** @type {number} */ t) =>
    list.filter(x => t - x < Math.max(windowMs, closedMs));
  return {
    closed(/** @type {string} */ mail, /** @type {string} */ addr) {
      const list = pairs.get(`${mail} ${addr}`);
      if (!list) return false;
      const t = now();
      const recent = list.filter(x => t - x < windowMs + closedMs);
      return recent.length >= failures && t - list[list.length - 1] < closedMs;
    },
    slowed(/** @type {string} */ mail) {
      const t = now();
      return (mails.get(mail) ?? []).filter(x => t - x < windowMs).length >= crowd;
    },
    fail(/** @type {string} */ mail, /** @type {string} */ addr) {
      const t = now();
      pairs.set(`${mail} ${addr}`, [...keep(pairs.get(`${mail} ${addr}`) ?? [], t), t].slice(-failures));
      mails.set(mail, [...keep(mails.get(mail) ?? [], t), t].slice(-crowd));
    },
    clear(/** @type {string} */ mail, /** @type {string} */ addr) {
      pairs.delete(`${mail} ${addr}`);
    },
    slowMs
  };
}

/** The library's own refusal of a sign-in, word for word (node_modules/better-auth/dist/api/routes/sign-in.mjs). */
const wrongSignIn = () => APIError.from("UNAUTHORIZED", BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
const addressOfRequest = (/** @type {{ request?: Request, headers?: Headers }} */ ctx) =>
  String(ctx.request?.headers?.get?.(PEER_HEADER) ?? ctx.headers?.get?.(PEER_HEADER) ?? "server");

/** The options passed to betterAuth(). pool: a pg Pool on the app's database; secret: the signing secret.
    limits: false only from a test of the connector's own (never from a setting); now: the clock of the limits. */
/** @param {{ pool: Db, checkPool?: Db, secret: string | undefined, where?: Where, appName?: string, env?: Env,
      mayJoin?: MayJoin | null, limits?: boolean, now?: () => number, slowMs?: number }} given
    @returns {import("better-auth").BetterAuthOptions} */
export function authOptions({
  pool,
  checkPool = pool,
  secret,
  where,
  appName = productName(),
  env = process.env,
  mayJoin = null,
  limits = true,
  now = Date.now,
  slowMs = LIMITS.perMail.slowMs
}) {
  /* The before hook's decision, read by the create hook: e-mail -> "first" | "invite". */
  const granted = new Map();
  const perMail = mailLimit(now, { ...LIMITS.perMail, slowMs });
  const after = async (
    /** @type {string} */ mail,
    /** @type {string | undefined} */ kind,
    /** @type {boolean} */ ok
  ) => {
    granted.delete(mail);
    if (typeof mayJoin !== "function" || !kind) return;
    try {
      if (ok) await mayJoin.done?.(mail, kind);
      else if (kind === "invite") await mayJoin.release?.(mail);
    } catch (e) {
      console.error(
        `[sign-in/local] the invitation was not updated after the sign-up: ${codeOf(e) ?? (e instanceof Error ? e.name : undefined) ?? "error"}`
      );
    }
  };
  return {
    appName,
    database: pool,
    secret,
    ...(where ? { baseURL: where.base, trustedOrigins: where.origins } : {}),
    basePath: BASE_PATH,
    rateLimit: limits
      ? {
          enabled: true,
          window: 10,
          max: 100,
          customRules: { [SIGN_IN]: LIMITS.perAddress, [SIGN_UP]: LIMITS.perAddress },
          customStorage: memoryLimitStore(now)
        }
      : { enabled: false },
    hooks: {
      before: createAuthMiddleware(async ctx => {
        /* The password minimum, before anything else is asked or taken (an invitation code stays unused). */
        const newPassword =
          ctx.path === SIGN_UP
            ? ctx.body?.password
            : NEW_PASSWORD_PATHS.has(ctx.path)
              ? ctx.body?.newPassword
              : undefined;
        if (newPassword !== undefined && String(newPassword).length < PASSWORD_MIN) throw tooShort();
        if (ctx.path !== SIGN_UP && ctx.path !== SIGN_IN) return;
        const mail = mailOf(ctx.body?.email);
        const addr = addressOfRequest(ctx);
        if (limits && perMail.slowed(mail)) await new Promise(ok => setTimeout(ok, perMail.slowMs));
        if (limits && perMail.closed(mail, addr)) {
          if (ctx.path === SIGN_IN) {
            await ctx.context.password.hash(String(ctx.body?.password ?? ""));
            throw wrongSignIn();
          }
          throw refuse();
        }
        if (ctx.path !== SIGN_UP) return;
        const code = typeof ctx.body?.code === "string" ? ctx.body.code : "";
        const first = !(await anyAccount(checkPool));
        let ok;
        if (first)
          ok = typeof mayJoin?.first === "function" ? await withinWait(() => mayJoin?.first?.({ code })) : true;
        else ok = await invited(mayJoin, mail, code);
        if (!ok) {
          if (limits) perMail.fail(mail, addr);
          throw refuse();
        }
        granted.set(mail, first ? "first" : "invite");
      }),
      after: createAuthMiddleware(async ctx => {
        if (ctx.path !== SIGN_UP && ctx.path !== SIGN_IN) return;
        const mail = mailOf(ctx.body?.email);
        const r = ctx.context.returned;
        const failed = r instanceof APIError || (r instanceof Response && !r.ok);
        if (ctx.path === SIGN_IN) {
          if (!limits) return;
          if (failed) perMail.fail(mail, addressOfRequest(ctx));
          else perMail.clear(mail, addressOfRequest(ctx));
          return;
        }
        const kind = granted.get(mail);
        if (r instanceof APIError && r.body?.code === INVITE_CODE)
          return; /* refused by the before hook: nothing taken */
        await after(mail, kind, !failed);
        if (!failed) return;
        // An e-mail that has an account, or the loser of two first sign-ups (the unique index of step 0008): the same refusal.
        const code = r instanceof APIError ? r.body?.code : null;
        if (
          code === "USER_ALREADY_EXISTS" ||
          code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
          code === "FAILED_TO_CREATE_USER"
        ) {
          if (limits) perMail.fail(mail, addressOfRequest(ctx));
          throw refuse();
        }
      })
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      autoSignIn: true,
      minPasswordLength: PASSWORD_MIN
    },
    emailVerification: { sendOnSignUp: false, sendOnSignIn: false },
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false, defaultValue: ROLE_RECRUITER },
        administrator: { type: "boolean", required: false, input: false, defaultValue: false }
      }
    },
    databaseHooks: {
      user: {
        create: {
          // Where the role is decided. No second question to mayJoin: the before hook's decision for this e-mail is read.
          // The administrator's way needs "first" (the unique index of step 0008 lets one through); a recruiter's way
          // needs "invite". A sign-up made by the server itself with no before hook (none in this app) is refused.
          before: async (/** @type {{ email: string }} */ user) => {
            const mail = mailOf(user.email);
            const kind = granted.get(mail);
            const roles = await rolesOfNextAccount(checkPool);
            if (roles.administrator ? kind !== "first" : kind !== "invite") throw refuse();
            return { data: { ...user, ...roles } };
          }
        }
      }
    },
    advanced: { cookiePrefix: COOKIE_PREFIX, ipAddress: { ipAddressHeaders: [PEER_HEADER] } },
    telemetry: { enabled: telemetryOn(env) },
    logger: { log: logLine }
  };
}
