/* The person of a request from the headers the Nexus edge writes, the seed's rule kept as it was
   (server/app/identity/constants.mjs:7-14, the three names and the three values of via; server/app/identity/caller.mjs:87-92,
   a person is via "session" with a user id). This file keeps its own copy: a connector imports no core identity file.

   The edge writes these three names on every request it lets through, over whatever the browser sent. No other
   x-vibe-* name is read: a name the edge does not write is whatever the caller typed.

   personOfHeaders(headers) -> { id, email (lower case), name (made from the e-mail) } | null
     null unless via is exactly "session", the user id is set and the e-mail is an e-mail. A value holding a comma is
     refused: Node joins the copies of a header sent twice with ", ", so a comma means a copy the edge did not write. */

export const EDGE_AUTH_VIA_HEADER = "x-vibe-auth-via";
export const EDGE_USER_ID_HEADER = "x-vibe-user-id";
export const EDGE_USER_EMAIL_HEADER = "x-vibe-user-email";
export const VIA_SESSION = "session";
export const VIA_APP_TOKEN = "app-token";
export const VIA_PUBLIC = "public";
export const EDGE_VIA_VALUES = Object.freeze([VIA_SESSION, VIA_APP_TOKEN, VIA_PUBLIC]);

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const one = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim() : "");

/** @param {import("node:http").IncomingHttpHeaders | null | undefined} headers */
export function personOfHeaders(headers) {
  /** @type {import("node:http").IncomingHttpHeaders} */
  const h = headers && typeof headers === "object" ? headers : {};
  const via = one(h[EDGE_AUTH_VIA_HEADER]);
  if (!EDGE_VIA_VALUES.includes(via) || via !== VIA_SESSION) return null;
  const id = one(h[EDGE_USER_ID_HEADER]);
  if (!id || id.length > 200 || id.includes(",")) return null;
  const email = one(h[EDGE_USER_EMAIL_HEADER]).toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return null;
  return { id, email, name: nameOf(email) };
}

/** The edge writes no name: the e-mail's first part in words ("ysolde.vantreck" -> "Ysolde Vantreck"), else that part. */
function nameOf(/** @type {string} */ email) {
  const local = email.split("@")[0];
  const words = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1));
  return words.join(" ") || local;
}
