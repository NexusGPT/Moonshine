/* The callback address Unipile calls is signed: HMAC-SHA256 of "<purpose>:<subject>" with the secret
   of APP_UNIPILE_NOTIFY_SECRET. Unipile sends no signature of its own (the docs pass auth in the
   query string), so the token in the address is the only proof the call is ours. */

import { createHmac, timingSafeEqual } from "node:crypto";
import { NOTIFY_SECRET_VAR } from "./constants.mjs";

/** @param {NodeJS.Dict<string>} env */
function secretOf(env) {
  const s = env[NOTIFY_SECRET_VAR];
  return typeof s === "string" && s.trim() !== "" ? s.trim() : null;
}

/** The token for one purpose and subject, or null when the secret is unset. */
/** @param {string} purpose @param {string} subject @param {NodeJS.Dict<string>} [env] */
export function signToken(purpose, subject, env = process.env) {
  const secret = secretOf(env);
  if (!secret) return null;
  return createHmac("sha256", secret).update(`${purpose}:${subject}`).digest("base64url");
}

/** True only when the token is the one signed for this purpose and subject. */
/** @param {string} purpose @param {string} subject @param {unknown} token @param {NodeJS.Dict<string>} [env] */
export function checkToken(purpose, subject, token, env = process.env) {
  const want = signToken(purpose, subject, env);
  if (!want || typeof token !== "string") return false;
  const a = Buffer.from(want);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
