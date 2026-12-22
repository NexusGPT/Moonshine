/* The recorded replies of the people-search tool (recorded/replies.json: invented data, written by hand in the
   tool's reply shape). The connector answers from them when no live tool is set, so the contract tests and a
   fresh install run with nothing leaving this machine.

   recordedTool(file?) -> { execute({ action, input }), fetchPicture(url) }
     execute    Companies_Lookup { query }: the reply kept for the query (lower case), else a reply with no companies;
                Get_Company_Details_V2 { id }: the reply kept for the id, else a refusal 404.
     fetchPicture  the bytes kept for the address, else null. */

import { readFileSync } from "node:fs";
import { ACTIONS } from "./lookup.mjs";

const FILE = new URL("../recorded/replies.json", import.meta.url);
const NONE = Object.freeze({ success: true, statusCode: 200, message: "ok", errors: null, data: { companies: [] } });
const NOT_FOUND = Object.freeze({ success: false, statusCode: 404, message: "not found", errors: null, data: null });

/** @param {URL} [file] @returns {import("./lookup.mjs").Tool} */
export function recordedTool(file = FILE) {
  const r = JSON.parse(readFileSync(file, "utf8"));
  const copy = (/** @type {unknown} */ x) => JSON.parse(JSON.stringify(x));
  return {
    async execute({ action, input }) {
      if (action === ACTIONS.lookup) return copy(r.lookups?.[String(input?.query ?? "").toLowerCase()] ?? NONE);
      if (action === ACTIONS.details) return copy(r.details?.[String(input?.id ?? "")] ?? NOT_FOUND);
      return copy(NOT_FOUND);
    },
    async fetchPicture(url) {
      const b = r.pictures?.[url];
      return typeof b === "string" ? Buffer.from(b, "base64") : null;
    }
  };
}
