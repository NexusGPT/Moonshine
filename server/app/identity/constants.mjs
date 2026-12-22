/* Every constant of the identity part, once. Role and access words come from the contract. */

import { ROLES, WORDS, TWIN_API, twinSignInResponseSchema } from "../../../src/contracts/index.mjs";

/* The three edge headers the platform writes on every allowed request (edge-identity.md).
   No other x-vibe-* header is ever read: a name the edge does not write is client-controlled. */
export const EDGE_AUTH_VIA_HEADER = "x-vibe-auth-via";
export const EDGE_USER_ID_HEADER = "x-vibe-user-id";
export const EDGE_USER_EMAIL_HEADER = "x-vibe-user-email";
/** The three values of x-vibe-auth-via. Only `session` carries a person. */
export const VIA_SESSION = "session";
export const VIA_APP_TOKEN = "app-token";
export const VIA_PUBLIC = "public";
/** @type {readonly ("session" | "app-token" | "public")[]} */
export const EDGE_VIA_VALUES = Object.freeze([VIA_SESSION, VIA_APP_TOKEN, VIA_PUBLIC]);

/* The test twin (APP_TWIN=1 only). */
/** HttpOnly cookie set by POST /api/test/sign-in: "<identity id>.<hmac>". Never `vibe_session`. */
export const TWIN_COOKIE = "app_twin_person";
/** Request header naming the person for server tests of other parts (twin only): a Nexus identity. */
export const TWIN_PERSON_HEADER = "x-app-test-person";
/** A twin person id: the shape the stream placeholder accepted. */
export const TWIN_PERSON_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
/** The fixture of the six test people, relative to the repo root. */
export const TWIN_IDENTITIES_FILE = "journeys/fixtures/app/identities.json";
/** The seed part's loader module, relative to this folder. */
export const SEED_MODULE = "../seed/index.mjs";
export const TWIN_PATHS = TWIN_API;

/* Roles (contract base.mjs ROLES): a partner is a member with extra rights. */
export const [ROLE_MEMBER, ROLE_PARTNER] = ROLES;

/* Access states. `member` and `no access` are the contract's words (TwinSignInResponse.access). */
export const [ACCESS_MEMBER, ACCESS_NO_ACCESS] = twinSignInResponseSchema.shape.access.options;
if (ACCESS_NO_ACCESS !== WORDS.noAccess)
  throw new Error(`identity: the contract's access word "${ACCESS_NO_ACCESS}" differs from WORDS.noAccess`);
export const ACCESS_FIRST_SIGN_IN = "first sign-in";

/* Closed while the setting is unset or empty. Never on a session or public caller. */
export const PROBE_SECRET_SETTING = "APP_PROBE_SECRET";
export const PROBE_SECRET_HEADER = "x-app-probe-secret";
export const PROBE_PERSON_HEADER = "x-app-probe-person";
/** A member row whose identity starts with this is bound to a real Nexus person: never taken by the door. */
export const REAL_PERSON_PREFIX = "user_";
