/* The company-logos connector "people-search-lookup": a company's logo is the picture of its page in the
   people-search tool (lib/lookup.ts). Contract: server/connectors/contracts/company-logos.ts.

   create({ settings?, env, key?, execute?, fetchPicture? }) -> { label, connect: { test }, find }
     The tool:  execute given (tests: a stand-in) -> that function;
                else, loaded with no settings (the kind's contract tests), the recorded invented replies
                (recorded/replies.json): nothing leaves this machine, and `via` says the answer is a recorded one;
                else the live tool (lib/live.ts) with the key typed on Connections or the environment's, the ids from the
                environment. A connected key means it runs; with none, find() throws not-connected and asks nothing.
     connect.test({ key? })  recorded: failed, with the reason in words (no call). Live: ONE lookup of an invented name
                (one credit).
     find({ company, site? })  -> { picture: { type, base64 } | null, via }. `site` is not read: the site's icon is the
                connector "site" of this kind. */

import { refuseWhenOff } from "../../_lib/paid-switch.ts";
import { findLogo, callTool, ACTIONS } from "./lib/lookup.ts";
import { recordedTool } from "./lib/recorded.ts";
import { liveTool } from "./lib/live.ts";
import { ConnectorError, codeOf } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { KEY_VAR } from "../../_lib/nexus-client/config.ts";

export const LABEL = "Company pages";
export const NO_KEY = `no key of the tool: type it on Connections, or set ${KEY_VAR} on the server`;
export const RECORDED_REASON = "no live tool is set on this server: logos come from the recorded invented replies";
const TEST_QUERY = "Brivane";
const REASON: { [code: string]: string } = {
  refused: "the tool refused the key or the request",
  "rate-limited": "the tool asks to wait before the next call",
  unavailable: "the tool did not answer in time"
};

export default function create({
  settings = null,
  env = process.env,
  key: kept = null,
  execute,
  fetchPicture
}: import("../../../server/connectors/contracts/_shapes.ts").Given & {
  execute?: import("./lib/lookup.ts").Execute;
  fetchPicture?: (url: string) => Promise<Buffer | null>;
} = {}) {
  const live = typeof execute === "function" || settings != null;
  const toolOf = (typed: string | null = kept) => {
    if (typeof execute === "function") return { execute, fetchPicture: fetchPicture ?? (async () => null) };
    if (!live) return recordedTool();
    refuseWhenOff(env, "MS_LOGOS_LOOKUP_LIVE");
    const { key } = keyFor({ typed, env: env[KEY_VAR] });
    if (!key) throw new ConnectorError("not-connected", NO_KEY);
    return liveTool({ ...env, [KEY_VAR]: key });
  };
  return {
    label: LABEL,
    connect: {
      async test({
        key
      }: {
        key?: string;
      } = {}): Promise<{ state: "connected" } | { state: "failed"; reason: string }> {
        if (!live) return { state: "failed", reason: RECORDED_REASON };
        try {
          await callTool(toolOf(key).execute, ACTIONS.lookup, { query: TEST_QUERY });
          return { state: "connected" };
        } catch (e) {
          const code = codeOf(e);
          if (code === "not-connected") return { state: "failed", reason: NO_KEY };
          return {
            state: "failed",
            reason: (typeof code === "string" ? REASON[code] : undefined) ?? REASON.unavailable
          };
        }
      }
    },
    async find(input: { company?: unknown; site?: unknown } | null | undefined) {
      const company = typeof input?.company === "string" ? input.company.trim() : "";
      if (!company) throw new ConnectorError("invalid");
      const out = await findLogo({ company }, toolOf());
      return live ? out : { ...out, via: `${out.via} (recorded invented replies)` };
    }
  };
}
