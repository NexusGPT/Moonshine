/* resolveCaller(ctx): who reached Moonshine, before any database read.

   A STARTED server (server/server.ts handed over the sign-in connector of the settings, signin.ts useSignIn):
   only a session of that connector gives an identity; the twin only behind test-opening.ts. What follows below
   holds only for an in-process router of a test, where no sign-in connector was handed over.

   Hosted (APP_TWIN off): the three edge headers only. A person = x-vibe-auth-via "session"
   AND a non-empty x-vibe-user-id. The edge overwrites these three names on every request, so
   they are trusted on the edge; off the edge (local dev) they are whatever the caller typed.

   Twin (APP_TWIN=1): the edge headers are ignored and the person comes from the twin session
   (header x-app-test-person, else the signed cookie). A twin request that carries
   x-vibe-auth-via means a hosted build runs with the test switch on: every identity read
   answers 503 `unavailable` and the twin routes answer 404. */

import { ApiError } from "../router.ts";
import {
  EDGE_AUTH_VIA_HEADER,
  EDGE_USER_ID_HEADER,
  EDGE_USER_EMAIL_HEADER,
  EDGE_VIA_VALUES,
  VIA_SESSION,
  VIA_APP_TOKEN
} from "./constants.ts";
import { readTwinPerson } from "./twin-session.ts";
import { findTwinIdentity } from "./twin-identities.ts";
import { probeMemberId } from "./probe-door.ts";
import { signInInUse, sessionPerson } from "./signin.ts";
import { testIdentityOn, fromThisMachine } from "./test-opening.ts";
import { bindInvitation } from "./invitations.ts";
import { forwarded } from "../test-hooks/hooks.ts";

/** What reading the caller needs of a request: a gate asks before any route, so with no database. */
export type CallerCtx = Pick<import("../router.ts").Ctx, "requestId" | "twin"> & {
  req: import("./signin.ts").Asked & Parameters<typeof fromThisMachine>[0];
  db?: import("../db/database.ts").Queryable;
};
/** Who reached Moonshine (resolveCaller below says what each field means). */
export type Caller = {
  via: "session" | "app-token" | "public" | null;
  userId: string | null;
  email: string | null;
  inGroup: boolean;
  probeMemberId: string | null;
  administrator?: boolean;
};

const bound = new Set();

const one = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** True on the twin when a request came through an edge: the test switch is on a hosted build. */
export function twinOnHostedBuild(ctx: CallerCtx) {
  return ctx.twin === true && ctx.req.headers[EDGE_AUTH_VIA_HEADER] !== undefined;
}

/**
 * @returns administrator: true only for a session of the sign-in connector whose account is the installation's administrator.
 * via null = nothing usable arrived (no edge, no twin session). userId is set only for via "session".
 * inGroup is false only for a twin fixture identity marked outside the group.
 * probeMemberId: an app-token caller that passed the probe door's header conditions (probe-door.ts);
 * the row conditions are checked when the row is read (person.ts).
 */
export async function resolveCaller(ctx: CallerCtx): Promise<Caller> {
  // A started server: the sign-in connector of the settings is the only source of an identity; the test identity
  // (twin) only behind the four guards of test-opening.ts.
  if (signInInUse()) {
    if (
      ctx.twin === true &&
      testIdentityOn() &&
      fromThisMachine(ctx.req) &&
      !forwarded(ctx.req) &&
      readTwinPerson(ctx.req)
    )
      return twinCaller(ctx);
    const p = await sessionPerson(ctx.req);
    if (!p) return { via: null, userId: null, email: null, inGroup: false, probeMemberId: null };
    // The first request of an account with a database at hand: an invitation of its e-mail (a pending member row) becomes
    // its member row (invitations.ts). Once per account per process. A write on any request, GET included, kept as
    // housekeeping: it binds only the caller's own invitation, which the caller's next request would bind anyway; a page of
    // another site gains nothing from it (no outside call, no cost, no other person's data).
    if (ctx.db && p.email && !bound.has(p.id)) {
      await bindInvitation(ctx.db, { accountId: p.id, email: p.email });
      bound.add(p.id);
    }
    // administrator: the sign-in connector's own word about this session's account (the first account of an installation),
    // read on the server from the session; no header and no body of a request can set it.
    return {
      via: VIA_SESSION,
      userId: p.id,
      email: p.email,
      inGroup: true,
      probeMemberId: null,
      administrator: p.administrator === true
    };
  }
  // No sign-in connector handed over: an in-process router of a test (no start). The test's own headers.
  return legacyCaller(ctx);
}

async function twinCaller(ctx: CallerCtx): Promise<Caller> {
  if (twinOnHostedBuild(ctx)) {
    console.error(
      `[identity] req=${ctx.requestId} APP_TWIN=1 on a request that came through the edge: identity refused`
    );
    throw new ApiError("unavailable", "the test switch is on for a hosted build: identity is refused");
  }
  const id = readTwinPerson(ctx.req);
  if (!id) return { via: null, userId: null, email: null, inGroup: false, probeMemberId: null };
  const fixture = await findTwinIdentity(id);
  return {
    via: VIA_SESSION,
    userId: id,
    email: fixture?.email ?? null,
    inGroup: fixture ? fixture.inGroup : true,
    probeMemberId: null
  };
}

async function legacyCaller(ctx: CallerCtx): Promise<Caller> {
  if (ctx.twin === true) {
    if (twinOnHostedBuild(ctx)) {
      console.error(
        `[identity] req=${ctx.requestId} APP_TWIN=1 on a request that came through the edge: identity refused`
      );
      throw new ApiError("unavailable", "the test switch is on for a hosted build: identity is refused");
    }
    const id = readTwinPerson(ctx.req);
    if (!id) return { via: null, userId: null, email: null, inGroup: false, probeMemberId: null };
    const fixture = await findTwinIdentity(id);
    return {
      via: VIA_SESSION,
      userId: id,
      email: fixture?.email ?? null,
      inGroup: fixture ? fixture.inGroup : true,
      probeMemberId: null
    };
  }
  const viaRaw = one(ctx.req.headers[EDGE_AUTH_VIA_HEADER]);
  const via = EDGE_VIA_VALUES.find(v => v === viaRaw) ?? null;
  const userId = via === VIA_SESSION ? one(ctx.req.headers[EDGE_USER_ID_HEADER]) || null : null;
  const email = userId ? one(ctx.req.headers[EDGE_USER_EMAIL_HEADER]) || null : null;
  const probe = via === VIA_APP_TOKEN ? probeMemberId(ctx.req, ctx.requestId) : null;
  return { via, userId, email, inGroup: userId !== null, probeMemberId: probe };
}
