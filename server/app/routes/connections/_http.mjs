/* Shared helpers of the connections routes (not loaded as a route). */

/** @import { Ctx, ErrorCode } from "../../router.mjs" */
/** @typedef {{ code: ErrorCode, message: string, field: string | null }} Refusal */
import { requirePerson } from "../../identity/index.mjs";
import { ERROR_STATUS, WORDS } from "../../../../src/contracts/index.mjs";
import { apiErrorOf, CONNECTIONS } from "../../usecases/connections/index.mjs";
import { productName } from "../../../settings/load.mjs";

const iso = (/** @type {Date} */ d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
export const isoNow = (/** @type {Date} */ now) => iso(now);

/** The caller with a member row (a first sign-in person included: J17 connects accounts), else answered. */
export async function requireMember(/** @type {Ctx} */ ctx) {
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (!me.member) {
    ctx.json(403, {
      error: { code: "forbidden", message: `${WORDS.noAccess}: you are not in the ${productName()} group`, field: null }
    });
    return null;
  }
  return { ...me, member: me.member };
}

/** A use-case or adapter error becomes the contract error; anything else is rethrown (500, logged by the router). */
export function failWith(/** @type {Ctx} */ ctx, /** @type {unknown} */ err) {
  /** @type {Refusal | null} */
  const e = apiErrorOf(err);
  if (!e) throw err;
  return ctx.fail(e.code, e.message, e.field);
}

/** An action that failed: `{ ok: false, action, error }` with the error's status. */
export function actionFailed(/** @type {Ctx} */ ctx, /** @type {string} */ action, /** @type {unknown} */ err) {
  /** @type {Refusal | null} */
  const e = apiErrorOf(err);
  if (!e) throw err;
  return ctx.json(ERROR_STATUS[e.code], { ok: false, action, error: e });
}

/** Moonshine's public origin for the callback address: APP_PUBLIC_URL, else the request's own host. */
export function originOf(/** @type {Ctx} */ ctx, /** @type {{ [name: string]: string | undefined }} */ env) {
  const set = env[CONNECTIONS.PUBLIC_URL_VAR];
  if (typeof set === "string" && set.trim() !== "") return set.trim().replace(/\/+$/, "");
  const h = ctx.req.headers;
  const proto = String(h["x-forwarded-proto"] ?? "http")
    .split(",")[0]
    .trim();
  const host = String(h["x-forwarded-host"] ?? h.host ?? "localhost")
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}
