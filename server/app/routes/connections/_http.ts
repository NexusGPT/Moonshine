/* Shared helpers of the connections routes (not loaded as a route). */

import type { Ctx, ErrorCode } from "../../router.ts";
export type Refusal = { code: ErrorCode; message: string; field: string | null };
import { requirePerson } from "../../identity/index.ts";
import { ERROR_STATUS, WORDS } from "../../../../src/contracts/index.ts";
import { apiErrorOf, CONNECTIONS } from "../../usecases/connections/index.ts";
import { productName } from "../../../settings/load.ts";

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
export const isoNow = (now: Date) => iso(now);

/** The caller with a member row (a first sign-in person included: J17 connects accounts), else answered. */
export async function requireMember(ctx: Ctx) {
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
export function failWith(ctx: Ctx, err: unknown) {
  const e: Refusal | null = apiErrorOf(err);
  if (!e) throw err;
  return ctx.fail(e.code, e.message, e.field);
}

/** An action that failed: `{ ok: false, action, error }` with the error's status. */
export function actionFailed(ctx: Ctx, action: string, err: unknown) {
  const e: Refusal | null = apiErrorOf(err);
  if (!e) throw err;
  return ctx.json(ERROR_STATUS[e.code], { ok: false, action, error: e });
}

/** Moonshine's public origin for the callback address: APP_PUBLIC_URL, else the request's own host. */
export function originOf(ctx: Ctx, env: { [name: string]: string | undefined }) {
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
