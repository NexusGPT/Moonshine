/* The live call of the similar-people tool through Nexus: POST <base>/api/public/v1/tools/<toolId>/execute, body
   { action, input, credentialId }, header api-key (the shared client connectors/_lib/nexus-client/client.mjs, which
   scrubs every key from its logs and errors).

   toolCall({ key, base, env }) -> execute({ toolId, action, input, credentialId }) -> the tool's `result`
     (the vendor's { success, statusCode, message, errors, data }).
   A failure throws an error read by classify.mjs codeOfThrow, built as the firm's tool call builds it: the tool
   endpoint's status in `toolStatus` (429 also `rateLimited`); any other Nexus status as "(http-error <status>)" in
   the message; no answer at all: "(unreachable)". No message carries the key, the input or the vendor's words. */

import { isRecord } from "../../../_lib/outside.mjs";
import { NexusAdapterError } from "../../../_lib/nexus-client/errors.mjs";
import { callNexusWith, unwrap } from "../../../_lib/nexus-client/client.mjs";

const LOG = "[people-search/nexus-similar]";
const TOOL_FAILED = /Tool endpoint responded with HTTP (\d{3})\b/;

/** @param {string} action @param {string} what @param {{ toolStatus?: number, rateLimited?: boolean }} [extra] */
const failure = (action, what, extra = {}) =>
  Object.assign(new Error(`The firm's tool did not answer the action ${action} (${what})`), extra);

/** @param {{ key: string, base: string, env?: Record<string, string | undefined>, timeoutMs?: number }} server
    @returns {import("./index.mjs").Execute} */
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
      const nexus = e instanceof NexusAdapterError ? e : null;
      const err = isRecord(nexus?.nexusBody) ? nexus.nexusBody.error : null;
      const m =
        isRecord(err) && err.code === "EXTERNAL_TOOL_EXECUTION_FAILED"
          ? TOOL_FAILED.exec(String(err.message ?? ""))
          : null;
      if (m) {
        const toolStatus = Number(m[1]);
        console.error(`${LOG} ${action}: tool status ${toolStatus}`);
        throw failure(action, `tool status ${toolStatus}`, {
          toolStatus,
          ...(toolStatus === 429 ? { rateLimited: true } : {})
        });
      }
      if (nexus?.nexusStatus) {
        console.error(`${LOG} ${action}: http-error ${nexus.nexusStatus}`);
        throw failure(action, `http-error ${nexus.nexusStatus}`);
      }
      console.error(`${LOG} ${action}: unreachable`);
      throw failure(action, "unreachable");
    }
    const data = unwrap(body);
    if (!isRecord(data) || data.success !== true || data.result == null || typeof data.result !== "object") {
      console.error(`${LOG} ${action}: envelope-not-success`);
      throw failure(action, "envelope-not-success");
    }
    return data.result;
  };
}
