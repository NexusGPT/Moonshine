/* executeTool(tool, action, input) — run ONE action of a connected tool and return
   result[0] (the first element of the tool's result list; a result that is not a list
   is returned as it is).
   Route: POST /tools/:toolId/execute, body { action, input, credentialId } (live CLI
   1.15.1: `nexus external-tool execute --help` "Execute a tool action directly";
   SDK call `this.http.request("POST", `/tools/${toolId}/execute`, { body })` with body
   { action, input, credentialId }). Tool id and credential id come from TOOL_ENV.
   An envelope that says success is NOT trusted alone: a `result.os[]` entry with
   k "error", or a result string "Pipedream action failed: …" / "Pipedream action
   returned an error: …" / "The action completed but returned no data", is a refusal
   carrying that real reason.
   Every send is a dry run (docs/CONSTRAINTS.md): an action whose key names a send,
   an invitation or an InMail is refused here before any call. */

import { isRecord, records } from "../outside.mjs";
import { callNexus, unwrap } from "./client.mjs";
import { requireEnv, toolEnvVars } from "./config.mjs";
import { NexusAdapterError } from "./errors.mjs";

const LOG = "[app:nexus]";
export const SEND_ACTION_RE = /(^|[-_.:])(send|invite|invitation|inmail)([-_.:]|$)/i;
const STRING_FAILURE_RE =
  /^(Pipedream action failed:|Pipedream action returned an error:|The action completed but returned no data)/;

/** @param {string} tool @param {string} action @param {object} [input] @param {{ timeoutMs?: number }} [opts]
    @param {Record<string, string | undefined>} [env] */
export async function executeTool(tool, action, input = {}, { timeoutMs = 120000 } = {}, env = process.env) {
  const { tool: toolVar, credential: credentialVar } = toolEnvVars(tool);
  if (typeof action !== "string" || action.trim() === "")
    throw new NexusAdapterError("invalid", "A tool action key is required");
  if (SEND_ACTION_RE.test(action)) {
    throw new NexusAdapterError(
      "refused",
      `Not sent: dry run. The action "${action}" sends to a person and every send is a dry run`
    );
  }
  const toolId = requireEnv(toolVar, env);
  const credentialId = requireEnv(credentialVar, env);
  const label = `the ${tool} action "${action}"`;
  const body = await callNexus(
    `/tools/${encodeURIComponent(toolId)}/execute`,
    { method: "POST", body: { action, input, credentialId }, timeoutMs, label },
    env
  );
  const answer = unwrap(body);
  const data = isRecord(answer) ? answer : {};
  if (data.success === false) {
    const reason = typeof data.error === "string" ? data.error : JSON.stringify(data.error ?? data);
    console.error(`${LOG} ${label}: the tool answered success false: ${reason.slice(0, 2000)}`);
    throw new NexusAdapterError("refused", `The tool refused ${label}: ${reason}`, { nexusBody: body });
  }
  const result = data.result;
  const osErrors = records(isRecord(result) ? result.os : null).filter(o => o.k === "error");
  if (osErrors.length > 0) {
    const reason = osErrors
      .map(({ err }) =>
        typeof err === "string"
          ? err
          : (isRecord(err) ? [err.name, err.message].filter(Boolean).join(": ") : "") || JSON.stringify(err)
      )
      .join("; ");
    console.error(`${LOG} ${label}: the tool reported an error: ${JSON.stringify(osErrors).slice(0, 2000)}`);
    throw new NexusAdapterError("refused", `The tool refused ${label}: ${reason}`, { nexusBody: body });
  }
  if (typeof result === "string" && STRING_FAILURE_RE.test(result)) {
    console.error(`${LOG} ${label}: the tool reported a failure: ${result.slice(0, 2000)}`);
    throw new NexusAdapterError("refused", `The tool refused ${label}: ${result}`, { nexusBody: body });
  }
  if (result === undefined) {
    throw new NexusAdapterError("internal", `Nexus answered ${label} without a result`, { nexusBody: body });
  }
  return Array.isArray(result) ? result[0] : result;
}
