/*

   Applies ONLY to an edge caller with x-vibe-auth-via "app-token" (never session, never public,
   never on the twin). Every condition is required:
     1. the setting APP_PROBE_SECRET is set and non-empty (else the door does not exist);
     2. header x-app-probe-secret equals it (constant-time comparison of SHA-256 digests);
     3. header x-app-probe-person names a member id of the twin id shape;
   then, on the row read (person.mjs): 4. it exists, 5. sample = true, 6. identity does not
   start with "user_". A failed condition leaves the caller with no person (401, as before the door)
   and logs the condition's name: never a header value. */

import { createHash, timingSafeEqual } from "node:crypto";
import {
  PROBE_SECRET_SETTING,
  PROBE_SECRET_HEADER,
  PROBE_PERSON_HEADER,
  REAL_PERSON_PREFIX,
  TWIN_PERSON_RE
} from "./constants.mjs";

/** @param {string} s */
const digest = s => createHash("sha256").update(String(s)).digest();
/** @param {string} a @param {string} b */
const sameSecret = (a, b) => timingSafeEqual(digest(a), digest(b));

/** Logs one refused condition of the door, by name only. @param {string} requestId @param {string} condition */
export function refuseProbe(requestId, condition) {
  console.error(`[identity] req=${requestId} probe door refused: ${condition}`);
  return null;
}

/**
 * @param {import("./signin.mjs").Asked} req  an app-token caller's request
 * @param {string} requestId
 * @returns {string | null} the member id the caller asks to act as, or null (door closed or refused)
 */
export function probeMemberId(req, requestId, env = process.env) {
  const asked = req.headers[PROBE_SECRET_HEADER] !== undefined || req.headers[PROBE_PERSON_HEADER] !== undefined;
  const setting = typeof env[PROBE_SECRET_SETTING] === "string" ? env[PROBE_SECRET_SETTING].trim() : "";
  if (!setting) return asked ? refuseProbe(requestId, `${PROBE_SECRET_SETTING} is not set (door closed)`) : null;
  if (!asked) return null;
  const given = req.headers[PROBE_SECRET_HEADER];
  if (typeof given !== "string" || !sameSecret(given.trim(), setting))
    return refuseProbe(requestId, `${PROBE_SECRET_HEADER} is missing or wrong`);
  const id = req.headers[PROBE_PERSON_HEADER];
  if (typeof id !== "string" || !TWIN_PERSON_RE.test(id))
    return refuseProbe(requestId, `${PROBE_PERSON_HEADER} is missing or malformed`);
  return id;
}

/** The row conditions 4 to 6. @param {import("../../../src/contracts/types.ts").Member | null} member @returns {string | null} the failed condition's name, or null when the row may be taken */
export function probeRowRefusal(member) {
  if (!member) return "no member row with that id";
  if (member.sample !== true) return "the member row is not a sample row";
  if (member.nexusIdentity.startsWith(REAL_PERSON_PREFIX))
    return `the member row is bound to a real Nexus person (${REAL_PERSON_PREFIX} prefix)`;
  return null;
}
