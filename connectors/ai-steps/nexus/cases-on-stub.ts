#!/usr/bin/env node
/* node connectors/ai-steps/nexus/cases-on-stub.ts <step>
   Runs `pnpm run cases <step> --runner nexus` (scripts/cases.mjs) with the Nexus runner against the task API
   stand-in server/ai/fixtures/task-api-stub.mjs on 127.0.0.1 (port 0), so the runner is proved with no outside call.
   The stand-in answers one invented output per task: the expected output of the step's first case. So the first
   case passes and a case that expects another output fails: the lines show the runner's pass and FAIL paths.
   The key given to the run is an invented word; nothing of the environment is printed. Exit: the cases' exit. */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startTaskApiStub } from "../../../server/ai/fixtures/task-api-stub.mjs";
import { readStep } from "../../../server/ai/step.ts";
import { taskVar } from "./client.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const step = process.argv[2];
if (!step) {
  console.log("usage: node connectors/ai-steps/nexus/cases-on-stub.ts <step>");
  process.exit(2);
}

const id = `task-${step}`;
const api = await startTaskApiStub({ answers: { [id]: readStep(step).cases[0]?.expected ?? {} } });
const env = { ...process.env, NEXUS_BASE_URL: api.url, NEXUS_API_KEY: "invented-stand-in-key", [taskVar(step)]: id };
const code = await new Promise<number | null>(resolve => {
  const p = spawn(process.execPath, [path.join(ROOT, "scripts/cases.mjs"), step, "--runner", "nexus"], {
    cwd: ROOT,
    env,
    stdio: "inherit"
  });
  p.on("close", resolve);
});
await api.close();
process.exitCode = code ?? 1;
