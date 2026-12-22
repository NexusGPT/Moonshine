/* executeFirmTool({ toolId, action, input, credentialId }): run ONE action of a tool of the FIRM's organisation
   (today: the firm's CRM tool) through callFirmNexus, and return the tool's `result` object.
   Request: the same as executeTool (execute-tool.mjs) for the first organisation: POST /tools/:toolId/execute,
   body { action, input, credentialId }; only the key and the address differ (firm-client.mjs).
   An envelope that says success is NOT trusted alone. Each of these is `unavailable`, and nothing is returned:
     the envelope is not success | `result` is a string | `result` is missing | result.os holds an entry with k "error". Every error
   thrown for a tool status carries that status in the field `toolStatus` (a number, nothing else of the body), so that the
   engine tells 429 (wait and ask again) from 422 (CRM refuses everything, e.g. its monthly call quota) or 403 (stop).
   Logging: ONE line per call, "[app:nexus-firm] <action>: <class>", only on a failure. No body, no input and no
   result is ever logged (the client runs quiet). Error texts carry the class, never a body.
   An action that names a send, an invitation or an InMail is refused before any call (every send is a dry run). */

import { isRecord, records } from "../../../../_lib/outside.mjs";
import { callFirmNexus } from "./tool-client.mjs";
import { unwrap } from "../../../../_lib/nexus-client/client.mjs";
import { NexusAdapterError } from "../../../../_lib/nexus-client/errors.mjs";
import { SEND_ACTION_RE } from "../../../../_lib/nexus-client/execute-tool.mjs";

const LOG = "[app:nexus-firm]";
const SAFE_ACTION_RE = /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/;

/** The outcome classes a log line or an error may name. */
export const FIRM_TOOL_CLASSES = Object.freeze([
  "not-set-up",
  "unreachable",
  "http-error",
  "not-found",
  "refused",
  "rate-limited",
  "envelope-not-success",
  "result-text",
  "result-missing",
  "result-os-error"
]);

/** The error of a call the tool endpoint refused for pace (its HTTP 429): code `unavailable`, `rateLimited` true, a fixed message. */
export function rateLimitedError() {
  return Object.assign(
    new NexusAdapterError(
      "unavailable",
      "The firm's tool refused this call for pace (rate-limited): wait, then ask again"
    ),
    { rateLimited: true, toolStatus: 429 }
  );
}

/** The class a log line names and the error executeFirmTool throws when the tool endpoint answered `toolStatus` (a number)
    inside a Nexus failure of HTTP `nexusStatus`. The error carries `toolStatus`; no body text. Nothing is logged here. */
export function toolStatusFailure(/** @type {number} */ toolStatus, /** @type {string} */ action, nexusStatus = 502) {
  /** @type {string} */
  let cls;
  /** @type {NexusAdapterError} */
  let err;
  if (toolStatus === 404) {
    cls = "not-found";
    err = new NexusAdapterError("not-found", "The firm's tool does not hold this record");
  } else if (toolStatus === 401 || toolStatus === 403) {
    cls = "refused";
    err = new NexusAdapterError("refused", "The firm's tool refused this action");
  } else if (toolStatus === 429) {
    cls = "rate-limited";
    err = rateLimitedError();
  } else {
    cls = "http-error";
    err = new NexusAdapterError(
      "unavailable",
      `The firm's tool did not answer the action ${action} (http-error ${Number(nexusStatus) || 502})`
    );
  }
  Object.assign(err, { toolStatus });
  return { cls, err };
}

/** Logs "<action>: <class>" and returns the unavailable error. `action` already passed SAFE_ACTION_RE. @param {string} [message] */
const fail = (/** @type {string} */ action, /** @type {string} */ cls, message) => {
  console.error(`${LOG} ${action}: ${cls}`);
  return new NexusAdapterError(
    "unavailable",
    message ?? `The firm's tool did not answer the action ${action} (${cls})`
  );
};

/** The tool endpoint's HTTP status inside a Nexus failure body, or null. Only the number leaves this function. */
/** @param {unknown} body */
export function toolEndpointStatus(body) {
  const err = isRecord(body) ? body.error : null;
  if (!isRecord(err) || err.code !== "EXTERNAL_TOOL_EXECUTION_FAILED" || typeof err.message !== "string") return null;
  const m = /Tool endpoint responded with HTTP (\d{3})\b/.exec(err.message);
  return m ? Number(m[1]) : null;
}

/** @param {{ toolId?: string, action?: string, input?: object, credentialId?: string }} [request] @param {{ timeoutMs?: number }} [options] @param {{ [name: string]: string | undefined }} [env] */
export async function executeFirmTool(
  { toolId, action, input = {}, credentialId } = {},
  { timeoutMs = 60000 } = {},
  env = process.env
) {
  if (typeof action !== "string" || !SAFE_ACTION_RE.test(action))
    throw new NexusAdapterError("invalid", "A tool action key is required");
  if (SEND_ACTION_RE.test(action))
    throw new NexusAdapterError(
      "refused",
      `Not sent: dry run. The action "${action}" sends to a person and every send is a dry run`
    );
  if (typeof toolId !== "string" || !toolId.trim())
    throw fail(action, "not-set-up", "The firm's tool is not set up: no tool id");
  if (typeof credentialId !== "string" || !credentialId.trim())
    throw fail(action, "not-set-up", "The firm's tool is not set up: no credential id");

  let body;
  try {
    body = await callFirmNexus(
      `/tools/${encodeURIComponent(toolId)}/execute`,
      {
        method: "POST",
        body: { action, input, credentialId },
        timeoutMs,
        label: `the firm's tool action "${action}"`,
        quiet: true
      },
      env
    );
  } catch (e) {
    const m = isRecord(e) ? String(e.message ?? "") : "";
    if (
      /^The firm's Nexus is not set up/.test(m) ||
      /^Nexus is not configured: the environment variable [A-Z0-9_]+ is not set$/.test(m)
    ) {
      throw fail(action, "not-set-up", m); /* names a variable, never a value */
    }
    const nexusBody = isRecord(e) ? e.nexusBody : undefined;
    const nexusStatus = isRecord(e) && typeof e.nexusStatus === "number" ? e.nexusStatus : undefined;
    const toolStatus = toolEndpointStatus(nexusBody);
    if (toolStatus !== null) {
      const { cls, err } = toolStatusFailure(toolStatus, action, nexusStatus);
      console.error(`${LOG} ${action}: ${cls}`);
      throw err;
    }
    if (isRecord(nexusBody) && nexusBody.success === false) throw fail(action, "envelope-not-success");
    if (nexusStatus)
      throw fail(
        action,
        "http-error",
        `The firm's tool did not answer the action ${action} (http-error ${nexusStatus})`
      );
    throw fail(action, "unreachable");
  }
  const data = unwrap(body);
  if (!isRecord(data) || data.success !== true) throw fail(action, "envelope-not-success");
  const result = data.result;
  if (typeof result === "string") throw fail(action, "result-text");
  if (result === undefined || result === null) throw fail(action, "result-missing");
  if (isRecord(result) && records(result.os).some(o => o.k === "error")) throw fail(action, "result-os-error");
  return result;
}
