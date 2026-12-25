/* The Nexus AI runner: it runs one AI step as one Nexus AI task. The task of each step is made once from the step's
   folder by `pnpm run setup:nexus-ai` (setup.ts), which prints the NEXUS_TASK_<STEP> lines to set; then run() sends
   only the input: POST <NEXUS_BASE_URL>/api/public/v1/skills/tasks/<id>/execute { input }, header "api-key" (the
   stand-in: server/ai/fixtures/task-api-stub.ts), and answers the task's output with sample: false. A model named
   for the step in the settings file (ai_steps.<step>.model) goes in modelOverride { modelName, modelProvider }, the
   provider from connector_settings.ai-steps.nexus.model_provider. The address comes from the environment (client.ts);
   the key is the one typed in Connections, else the environment's; connect.test({ key }) tries it on GET /skills/tasks?limit=1.
   A step folder is never read here. */

import { NEXUS_LOGO } from "../../_lib/logos.ts";
import { isDeepStrictEqual } from "node:util";
import { ConnectorError, codeOf } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { runInput } from "../../../server/connectors/contracts/ai-steps.ts";
import { KEY_VAR, BASE_VAR, PROVIDERS, taskVar, settingOf, callTasks, unwrap, statusOf } from "./client.ts";

import type { Given, Own, Json } from "../../../server/connectors/contracts/_shapes.ts";
import type { RunInput } from "../../../server/connectors/contracts/ai-steps.ts";

export { taskVar };

const isMap = (v: Json | undefined): v is { [key: string]: Json } =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** The task's answer as a map: `data.output` (or `output`), a JSON text of an object read as that object. */
export function outputOf(body: Json) {
  const data = unwrap(body);
  let out = isMap(data) && data.output != null ? data.output : isMap(body) ? body.output : undefined;
  if (typeof out === "string") {
    try {
      out = JSON.parse(out);
    } catch {
      throw new ConnectorError("refused", "the task answered a text that is not JSON");
    }
  }
  if (!isMap(out)) throw new ConnectorError("refused", "the task answered no output object");
  return out;
}

/** Loaded with no settings (the kind's contract tests: pnpm run test:connector ai-steps <name>), the runner answers
    from the request's own cases, the first one when none has this input, and no call leaves the machine. */
function recordedAnswer({ input, cases }: RunInput) {
  const hit = cases.find(c => isDeepStrictEqual(c.input, input)) ?? cases[0];
  return { output: hit ? hit.expected : {}, sample: true };
}

/** The modelOverride of one run: the step's model and the provider of the connector's settings. */
export function modelOverrideOf(model: string, own: Own = {}) {
  const provider = typeof own?.model_provider === "string" ? own.model_provider.trim() : "";
  if (!provider)
    throw new ConnectorError(
      "invalid",
      "a model is named for this step but no provider: set connector_settings.ai-steps.nexus.model_provider in the settings file"
    );
  if (!PROVIDERS.includes(provider))
    throw new ConnectorError("invalid", `the model provider must be one of ${PROVIDERS.join(", ")}`);
  return { modelName: model, modelProvider: provider };
}

export default function create({ settings, own = {}, env = process.env, key = null }: Given = {}) {
  const recorded = settings === null;
  const need = (name: string) => {
    const v = settingOf(env, name);
    if (!v)
      throw new ConnectorError(
        "not-connected",
        `the Nexus runner is not set up: the environment variable ${name} is not set`
      );
    return v;
  };
  return {
    label: "Nexus AI tasks",
    logo: NEXUS_LOGO,
    connect: {
      test: async ({ key: tried }: { key?: string } = {}) => {
        const k = keyFor({ typed: tried ?? key, env: env?.[KEY_VAR] }).key;
        if (!k) return { state: "failed", reason: `no key: type it here or set ${KEY_VAR}` };
        const base = settingOf(env, BASE_VAR);
        if (!base) return { state: "failed", reason: `no address of the task API: set ${BASE_VAR}` };
        try {
          await callTasks({ base, key: k }, "GET", "/skills/tasks?limit=1", undefined, {
            timeoutMs: 10000,
            what: "the test"
          });
        } catch (e) {
          if (statusOf(e) === 401 || statusOf(e) === 403)
            return {
              state: "failed",
              reason: "the task API refused the key: check that it is the organisation's key, whole"
            };
          if (codeOf(e) === "not-found")
            return { state: "failed", reason: `the task API was not found at this address: check ${BASE_VAR}` };
          if (codeOf(e) === "refused") return { state: "failed", reason: "the task API refused the test" };
          if (codeOf(e) === "rate-limited")
            return { state: "failed", reason: "the task API asks to wait before the next call" };
          return { state: "failed", reason: "the task API did not answer" };
        }
        return { state: "connected" };
      }
    },
    run: async (req: RunInput) => {
      const p = runInput.safeParse(req);
      if (!p.success)
        throw new ConnectorError(
          "invalid",
          `run(): ${p.error.issues[0].path.join(".") || "the input"}: ${p.error.issues[0].message}`
        );
      if (recorded) return recordedAnswer(p.data);
      const { step, input, model } = p.data;
      const using = keyFor({ typed: key }).key ?? need(KEY_VAR);
      const base = need(BASE_VAR);
      const id = settingOf(env, taskVar(step));
      if (!id)
        throw new ConnectorError(
          "not-connected",
          `no Nexus task for the step ${step}: set ${taskVar(step)} (pnpm run setup:nexus-ai prints it)`
        );
      const sent = { input, ...(model ? { modelOverride: modelOverrideOf(model, own) } : {}) };
      const { body } = await callTasks(
        { base, key: using },
        "POST",
        `/skills/tasks/${encodeURIComponent(id)}/execute`,
        sent,
        {
          what: `the step ${step}`
        }
      );
      return { output: outputOf(body), sample: false };
    }
  };
}
