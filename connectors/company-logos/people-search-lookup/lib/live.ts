/* The live people-search tool, reached through the shared tool client (connectors/_lib/nexus-client). Each tool call costs
   one credit of the account.
   No test runs this file's calls: the tests use recorded/replies.json or a stand-in function.

   liveTool(env) -> { execute({ action, input }), fetchPicture(url) }
     execute       one action of the tool "linkedin" (its tool id and sign-in id: the environment names of
                   connectors/_lib/nexus-client/config.ts); answers the vendor's reply.
     fetchPicture  the picture at an https address: its bytes, or null (over MAX_BYTES, or no public host). */

import { executeTool } from "../../../_lib/nexus-client/execute-tool.ts";
import { makeReader } from "../../site/lib/reader.ts";
import { MAX_BYTES } from "./lookup.ts";

export const TOOL = "linkedin";

/** The address comes from the vendor's answer, so it is read as a stranger's: public hosts only, at most MAX_BYTES. */
const reader = makeReader();
export const fetchPictureLive = async (url: string) => (await reader.follow(url, MAX_BYTES, "image/*"))?.body ?? null;

export function liveTool(
  env: import("../../../../server/connectors/contracts/_shapes.ts").Env
): import("./lookup.ts").Tool {
  return {
    execute: ({ action, input }) => executeTool(TOOL, action, input, { timeoutMs: 30000 }, env),
    fetchPicture: fetchPictureLive
  };
}
