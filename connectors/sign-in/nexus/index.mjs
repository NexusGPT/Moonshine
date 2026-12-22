/* The Nexus sign-in (kind "sign-in", name "nexus"): a copy hosted on Nexus, where the Nexus edge signs people in
   before a request reaches the app and writes who they are in three headers (lib/edge.mjs, the seed's edge-header
   identity). The app keeps no account, no password and no session of its own. Contract:
   server/connectors/contracts/sign-in.mjs (guide docs/connectors/sign-in.md).

   create({ env }) answers the connector:
     start({ returnTo })          -> { kind: "redirect", url } to the app's public address (APP_PUBLIC_URL), where the
                                     edge asks for a sign-in; without that address { kind: "form" }, whose signIn says
                                     where to sign in
     signIn({ email, password })  -> { ok: false, reason }: no password is checked here
     personOf({ session })        -> null: the session is the edge's, the app holds none
     sessionOf(nodeHeaders)       -> { id, email, name, administrator: false } | null: the person the edge names
                                     (server/app/identity/signin.mjs reads every request's person through it)
     connect.test({ key? })       -> connected when the copy is marked as behind the edge; no key is needed

   The edge headers are trusted only when MOONSHINE_BEHIND_NEXUS_EDGE is "1": a copy reached without the edge would
   take whatever headers a caller typed, so until the switch says otherwise nobody is signed in (never open by absence).
   Set it only on a copy every request of which comes through the Nexus edge. */

import { personOfHeaders } from "./lib/edge.mjs";

export const BEHIND_EDGE_VAR = "MOONSHINE_BEHIND_NEXUS_EDGE";
/** The app's public address (server/app/usecases/connections/constants.mjs PUBLIC_URL_VAR). */
export const PUBLIC_URL_VAR = "APP_PUBLIC_URL";
export const PASSWORD_REASON =
  "this copy is hosted on Nexus: sign in through Nexus at this app's own address; no password is checked here";
export const OFF_EDGE_REASON = `this copy is not marked as behind the Nexus edge: set ${BEHIND_EDGE_VAR}=1 on a copy every request of which comes through the edge, then restart`;

/** @import { Given, Env } from "../../../server/connectors/contracts/_shapes.mjs" */

const behindEdge = (/** @type {Env | undefined} */ env) => String(env?.[BEHIND_EDGE_VAR] ?? "").trim() === "1";

/** The public address as an origin, or null when unset or not an http(s) address. */
function publicOrigin(/** @type {Env | undefined} */ env) {
  const raw = typeof env?.[PUBLIC_URL_VAR] === "string" ? env[PUBLIC_URL_VAR].trim() : "";
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** @param {Given} [given] */
export default function create({ env = process.env } = {}) {
  return {
    label: "Nexus sign-in",

    connect: {
      /** @returns {Promise<import("../../../server/connectors/contracts/_shapes.mjs").ConnectTestOutput>} */
      async test() {
        return behindEdge(env) ? { state: "connected" } : { state: "failed", reason: OFF_EDGE_REASON };
      }
    },

    async start(/** @type {{ returnTo?: unknown }} */ { returnTo }) {
      const origin = publicOrigin(env);
      if (!origin) return { kind: "form" };
      let url;
      try {
        url = new URL(String(returnTo ?? "/"), origin);
      } catch {
        url = null;
      }
      // Never another site: a returnTo such as "//elsewhere" resolves to another origin and is dropped.
      return { kind: "redirect", url: url && url.origin === origin ? url.href : origin + "/" };
    },

    async signIn() {
      return { ok: false, reason: PASSWORD_REASON };
    },

    async personOf() {
      return null;
    },

    async sessionOf(/** @type {import("node:http").IncomingHttpHeaders | null | undefined} */ nodeHeaders) {
      if (!behindEdge(env)) return null;
      const p = personOfHeaders(nodeHeaders);
      return p ? { ...p, administrator: false } : null;
    }
  };
}
