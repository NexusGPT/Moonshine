/* The company-logos connector "people-search-lookup": a company's logo is the picture of its page in the
   people-search tool (lib/lookup.mjs). Contract: server/connectors/contracts/company-logos.mjs.

   create({ settings?, env, execute?, fetchPicture? }) -> { label, connect: { test }, find }
     The tool:  execute given (tests: a stand-in) -> that function;
                else env.MS_LOGOS_LOOKUP_LIVE === "1" -> the live tool (lib/live.mjs; its key and ids come from the
                environment, never from this folder);
                else, loaded with no settings (the kind's contract tests), the recorded invented replies
                (recorded/replies.json): nothing leaves this machine, and `via` says the answer is a recorded one;
                else (the server loads it with its settings and the switch is off) find() throws the typed
                not-connected error that says how to switch it on, and nothing is asked.
     connect.test({ key? })  recorded: failed, with the reason in words (no call). Live: ONE lookup of an invented name
                (one credit); a typed key wins over the environment's (server/connectors/keys.mjs).
     find({ company, site? })  -> { picture: { type, base64 } | null, via }. `site` is not read: the site's icon is the
                connector "site" of this kind. */

import { findLogo, callTool, ACTIONS } from "./lib/lookup.mjs";
import { recordedTool } from "./lib/recorded.mjs";
import { liveTool } from "./lib/live.mjs";
import { ConnectorError, codeOf } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";

export const LABEL = "Company pages";
export const LIVE_VAR = "MS_LOGOS_LOOKUP_LIVE";
export const SWITCH_OFF = `the paid switch of this logo lookup is off on this server: set ${LIVE_VAR} to 1 to let it spend credits; nothing was asked`;
export const RECORDED_REASON = "no live tool is set on this server: logos come from the recorded invented replies";
const TEST_QUERY = "Brivane";
/** @type {{ [code: string]: string }} */
const REASON = {
  refused: "the tool refused the key or the request",
  "rate-limited": "the tool asks to wait before the next call",
  unavailable: "the tool did not answer in time"
};

/** @param {import("../../../server/connectors/contracts/_shapes.mjs").Given & { execute?: import("./lib/lookup.mjs").Execute, fetchPicture?: (url: string) => Promise<Buffer | null> }} [given] */
export default function create({ settings = null, env = process.env, execute, fetchPicture } = {}) {
  const live = typeof execute === "function" || env?.[LIVE_VAR] === "1";
  /* the server loads every connector with its settings: there, a switch that is off answers not-connected, never the recorded replies */
  const off = !live && settings != null;
  const toolOf = (e = env) =>
    typeof execute === "function"
      ? { execute, fetchPicture: fetchPicture ?? (async () => null) }
      : live
        ? liveTool(e)
        : recordedTool();
  const tool = toolOf();
  return {
    label: LABEL,
    connect: {
      /** @param {{ key?: string }} [given] @returns {Promise<{ state: "connected" } | { state: "failed", reason: string }>} */
      async test({ key } = {}) {
        if (!live) return { state: "failed", reason: RECORDED_REASON };
        const k = keyFor({ typed: key, env: env?.NEXUS_API_KEY });
        const t =
          k.source === "connections" && typeof execute !== "function" ? toolOf({ ...env, NEXUS_API_KEY: k.key }) : tool;
        try {
          await callTool(t.execute, ACTIONS.lookup, { query: TEST_QUERY });
          return { state: "connected" };
        } catch (e) {
          const code = codeOf(e);
          return {
            state: "failed",
            reason: (typeof code === "string" ? REASON[code] : undefined) ?? REASON.unavailable
          };
        }
      }
    },
    async find(/** @type {{ company?: unknown, site?: unknown } | null | undefined} */ input) {
      const company = typeof input?.company === "string" ? input.company.trim() : "";
      if (!company) throw new ConnectorError("invalid");
      if (off) throw new ConnectorError("not-connected", SWITCH_OFF);
      const out = await findLogo({ company }, tool);
      return live ? out : { ...out, via: `${out.via} (recorded invented replies)` };
    }
  };
}
