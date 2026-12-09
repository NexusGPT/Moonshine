/* The twin session: an HttpOnly cookie "<identity id>.<hmac>" signed with a secret drawn at
   random when this process starts (never stored, never printed). A restart ends every twin
   session. Twin only: nothing here runs when APP_TWIN is off. */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { TWIN_COOKIE, TWIN_PERSON_HEADER, TWIN_PERSON_RE } from "./constants.mjs";

const SECRET = randomBytes(32);

const mac = (id) => createHmac("sha256", SECRET).update(id).digest("base64url");

/** The Set-Cookie value that signs this identity in. */
export function twinSessionCookie(identityId) {
  return `${TWIN_COOKIE}=${identityId}.${mac(identityId)}; Path=/; HttpOnly; SameSite=Lax`;
}

/** The identity id of a valid signed cookie value, or null. */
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

function cookieValue(req, name) {
  const header = req.headers.cookie;
  if (typeof header !== "string") return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/**
 * Who the twin says is calling: the test header (server tests of other parts) wins over the
 * cookie (the journey tests' browser). @returns {string | null} a Nexus identity, or null
 */
export function readTwinPerson(req) {
  const header = req.headers[TWIN_PERSON_HEADER];
  if (typeof header === "string" && header !== "") return TWIN_PERSON_RE.test(header) ? header : null;
  return verifyTwinCookie(cookieValue(req, TWIN_COOKIE));
}
