/* The live call of the similar-people tool through Nexus: POST <base>/api/public/v1/tools/<toolId>/execute, body
   { action, input, credentialId }, header api-key (the shared client connectors/_lib/nexus-client/client.mjs, which
   scrubs every key from its logs and errors).

   toolCall({ key, base, env }) -> execute({ toolId, action, input, credentialId }) -> the tool's `result`
     (the vendor's { success, statusCode, message, errors, data }).
   A failure throws an error read by classify.mjs codeOfThrow, built as the firm's tool call builds it: the tool
   endpoint's status in `toolStatus` (429 also `rateLimited`); any other Nexus status as "(http-error <status>)" in
   the message; no answer at all: "(unreachable)". No message carries the key, the input or the vendor's words. */

import { callNexusWith, unwrap } from "../../../_lib/nexus-client/client.mjs";

const LOG = "[people-search/nexus-similar]";
const TOOL_FAILED = /Tool endpoint responded with HTTP (\d{3})\b/;

const failure = (action, what, extra = {}) =>
  Object.assign(new Error(`The firm's tool did not answer the action ${action} (${what})`), extra);

export function toolCall({ key, base, env = process.env, timeoutMs = 60000 }) {
  return async function execute({ toolId, action, input = {}, credentialId }) {
    let body;
    try {
      body = await callNexusWith({ key, base, env, tag: "similar" }, `/tools/${encodeURIComponent(toolId)}/execute`, {
        method: "POST",
        body: { action, input, credentialId },
        timeoutMs,
        label: `the tool action "${action}"`,
        quiet: true
      });
    } catch (e) {
      const err = e?.nexusBody && typeof e.nexusBody === "object" ? e.nexusBody.error : null;
      const m =
        err && err.code === "EXTERNAL_TOOL_EXECUTION_FAILED" ? TOOL_FAILED.exec(String(err.message ?? "")) : null;
      if (m) {
        const toolStatus = Number(m[1]);
        console.error(`${LOG} ${action}: tool status ${toolStatus}`);
        throw failure(action, `tool status ${toolStatus}`, {
          toolStatus,
          ...(toolStatus === 429 ? { rateLimited: true } : {})
        });
      }
      if (e?.nexusStatus) {
        console.error(`${LOG} ${action}: http-error ${e.nexusStatus}`);
        throw failure(action, `http-error ${e.nexusStatus}`);
      }
      console.error(`${LOG} ${action}: unreachable`);
      throw failure(action, "unreachable");
    }
    const data = unwrap(body);
    if (
      !data ||
      typeof data !== "object" ||
      data.success !== true ||
      data.result == null ||
      typeof data.result !== "object"
    ) {
      console.error(`${LOG} ${action}: envelope-not-success`);
      throw failure(action, "envelope-not-success");
    }
    return data.result;
  };
}
