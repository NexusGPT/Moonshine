/* The live people-search tool, reached through the shared tool client (connectors/_lib/nexus-client): only when
   the environment sets MS_LOGOS_LOOKUP_LIVE=1 (index.mjs). Each tool call costs one credit of the account.
   No test runs this file's calls: the tests use recorded/replies.json or a stand-in function.

   liveTool(env) -> { execute({ action, input }), fetchPicture(url) }
     execute       one action of the tool "linkedin" (its tool id and sign-in id: the environment names of
                   connectors/_lib/nexus-client/config.mjs); answers the vendor's reply.
     fetchPicture  the picture at an https address: its bytes (at most MAX_BYTES + 1 are read), or null. */

import { executeTool } from "../../../_lib/nexus-client/execute-tool.mjs";
import { MAX_BYTES } from "./lookup.mjs";

export const TOOL = "linkedin";
const PICTURE_TIMEOUT_MS = 5000;

export async function fetchPictureLive(/** @type {string} */ url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), PICTURE_TIMEOUT_MS);
  try {
    const res = await fetch(u.toString(), { signal: ctrl.signal, redirect: "follow", headers: { accept: "image/*" } });
    if (!res.ok) return null;
    const b = Buffer.from(await res.arrayBuffer());
    return b.length > MAX_BYTES ? b.subarray(0, MAX_BYTES + 1) : b;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** @param {import("../../../../server/connectors/contracts/_shapes.mjs").Env} env @returns {import("./lookup.mjs").Tool} */
export function liveTool(env) {
  return {
    execute: ({ action, input }) => executeTool(TOOL, action, input, { timeoutMs: 30000 }, env),
    fetchPicture: fetchPictureLive
  };
}
