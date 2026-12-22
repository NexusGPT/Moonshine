/* runTask(name, input, { schema }) — run ONE Nexus AI task and return its parsed output.
   Route: POST /skills/tasks/:taskId/execute, body { input } (live CLI 1.15.1,
   `nexus task execute --print-contract`: "SkillsExecuteTask — POST
   /public/v1/skills/tasks/:taskId/execute"). The task id comes from the variable named
   in TASK_ENV. The output sits at data.output (or output) and may be a JSON string.
   With `schema` (a zod schema: the caller passes readNeedOutputSchema,
   judgeProfileOutputSchema, …) the output is parsed by it; an output outside it is
   `internal`, with the schema's issues in the message. */

import { isRecord } from "../outside.mjs";
import { callNexus, unwrap } from "./client.mjs";
import { requireEnv, taskEnvVar } from "./config.mjs";
import { NexusAdapterError } from "./errors.mjs";

const LOG = "[app:nexus]";

/** @param {string} name @param {unknown} input @param {{ schema?: import("zod").ZodType, timeoutMs?: number }} [opts]
    @param {Record<string, string | undefined>} [env] */
export async function runTask(name, input, { schema, timeoutMs = 120000 } = {}, env = process.env) {
  const taskId = requireEnv(taskEnvVar(name), env);
  const label = `the AI task "${name}"`;
  const body = await callNexus(
    `/skills/tasks/${encodeURIComponent(taskId)}/execute`,
    { method: "POST", body: { input }, timeoutMs, label },
    env
  );
  const data = unwrap(body);
  let output = (isRecord(data) ? data.output : null) ?? (isRecord(body) ? body.output : null);
  if (output === undefined || output === null) {
    console.error(`${LOG} ${label}: the answer holds no output: ${JSON.stringify(body).slice(0, 500)}`);
    throw new NexusAdapterError("internal", `Nexus answered ${label} without an output`, { nexusBody: body });
  }
  if (typeof output === "string") {
    const text = output;
    try {
      output = JSON.parse(text);
    } catch {
      console.error(`${LOG} ${label}: the output is not JSON: ${text.slice(0, 500)}`);
      throw new NexusAdapterError("internal", `The output of ${label} is not JSON`, { nexusBody: body });
    }
  }
  if (!schema) return output;
  const checked = schema.safeParse(output);
  if (!checked.success) {
    const issues = checked.error.issues.map(i => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    console.error(`${LOG} ${label}: the output is outside its schema: ${issues}`);
    throw new NexusAdapterError("internal", `The output of ${label} is outside its schema: ${issues}`, {
      nexusBody: body
    });
  }
  return checked.data;
}
