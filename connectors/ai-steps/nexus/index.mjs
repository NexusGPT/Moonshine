/* The Nexus AI runner: it runs one AI step as one Nexus AI task. The task of each step is made once from the step's
   folder by `npm run setup:nexus-ai` (setup.mjs), which prints the NEXUS_TASK_<STEP> lines to set; then run() sends
   only the input: POST <NEXUS_BASE_URL>/v1/tasks/<id>/run { input } (the stand-in: server/ai/fixtures/task-api-stub.mjs)
   and answers the task's output with sample: false. The settings and the key come from the environment (client.mjs);
   the key typed in Connections is tested by connect.test({ key }). A step folder is never read here. */

import { isDeepStrictEqual } from "node:util";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { runInput } from "../../../server/connectors/contracts/ai-steps.mjs";
import { KEY_VAR, BASE_VAR, taskVar, settingOf, callTasks } from "./client.mjs";

export { taskVar };

const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The task's answer as a map: `output` (or `data.output`), a JSON text of an object read as that object. */
export function outputOf(body) {
  let out = isMap(body) ? (body.output ?? (isMap(body.data) ? body.data.output : undefined)) : undefined;
  if (typeof out === "string") {
    try { out = JSON.parse(out); } catch { throw new ConnectorError("refused", "the task answered a text that is not JSON"); }
  }
  if (!isMap(out)) throw new ConnectorError("refused", "the task answered no output object");
  return out;
}

/** Loaded with no settings (the kind's contract tests: npm run test:connector -- ai-steps <name>), the runner answers
    from the request's own cases, the first one when none has this input, and no call leaves the machine. */
function recordedAnswer({ input, cases }) {
  const hit = cases.find((c) => isDeepStrictEqual(c.input, input)) ?? cases[0];
  return { output: hit ? hit.expected : {}, sample: true };
}

export default function create({ settings, env = process.env } = {}) {
  const recorded = settings === null;
  const need = (name) => {
    const v = settingOf(env, name);
    if (!v) throw new ConnectorError("not-connected", `the Nexus runner is not set up: the environment variable ${name} is not set`);
    return v;
  };
  return {
    label: "Nexus AI tasks",
    connect: {
      test: async ({ key } = {}) => {
        const k = keyFor({ typed: key, env: env?.[KEY_VAR] }).key;
        if (!k) return { state: "failed", reason: `no key: type it here or set ${KEY_VAR}` };
        const base = settingOf(env, BASE_VAR);
        if (!base) return { state: "failed", reason: `no address of the task API: set ${BASE_VAR}` };
        try {
          await callTasks({ base, key: k }, "GET", "/v1/tasks", undefined, { timeoutMs: 10000, what: "the test" });
        } catch (e) {
          if (e?.code === "not-found") return { state: "connected" };
          if (e?.code === "refused") return { state: "failed", reason: "the task API refused the key" };
          if (e?.code === "rate-limited") return { state: "failed", reason: "the task API asks to wait before the next call" };
          return { state: "failed", reason: "the task API did not answer" };
        }
        return { state: "connected" };
      },
    },
    run: async (req) => {
      const p = runInput.safeParse(req);
      if (!p.success) throw new ConnectorError("invalid", `run(): ${p.error.issues[0].path.join(".") || "the input"}: ${p.error.issues[0].message}`);
      if (recorded) return recordedAnswer(p.data);
      const { step, input, model } = p.data;
      const key = need(KEY_VAR);
      const base = need(BASE_VAR);
      const id = settingOf(env, taskVar(step));
      if (!id) throw new ConnectorError("not-connected", `no Nexus task for the step ${step}: set ${taskVar(step)} (npm run setup:nexus-ai prints it)`);
      const { body } = await callTasks({ base, key }, "POST", `/v1/tasks/${encodeURIComponent(id)}/run`, { input, ...(model ? { model } : {}) }, { what: `the step ${step}` });
      return { output: outputOf(body), sample: false };
    },
  };
}
