/* The twin session: an HttpOnly cookie "<identity id>.<hmac>" signed with a secret drawn at
   random when this process starts (never stored, never printed). A restart ends every twin
   session. Twin only: nothing here runs when APP_TWIN is off. */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookieValue } from "./signin.mjs";
import { TWIN_COOKIE, TWIN_PERSON_HEADER, TWIN_PERSON_RE } from "./constants.mjs";

const SECRET = randomBytes(32);

/** @param {string} id */
const mac = id => createHmac("sha256", SECRET).update(id).digest("base64url");

/** The Set-Cookie value that signs this identity in. @param {string} identityId */
export function twinSessionCookie(identityId) {
  return `${TWIN_COOKIE}=${identityId}.${mac(identityId)}; Path=/; HttpOnly; SameSite=Lax`;
}

/** The identity id of a valid signed cookie value, or null. @param {unknown} value */
export function verifyTwinCookie(value) {
  if (typeof value !== "string") return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = value.slice(0, dot);
  if (!TWIN_PERSON_RE.test(id)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(mac(id));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

/**
 * Who the twin says is calling: the test header (server tests of other parts) wins over the
 * cookie (the journey tests' browser). @returns {string | null} a Nexus identity, or null
 * @param {import("./signin.mjs").Asked} req
 */
export function readTwinPerson(req) {
  const header = req.headers[TWIN_PERSON_HEADER];
  if (typeof header === "string" && header !== "") return TWIN_PERSON_RE.test(header) ? header : null;
  return verifyTwinCookie(cookieValue(req, TWIN_COOKIE));
}
