#!/usr/bin/env node
/* npm run setup:nexus-ai [-- --dry-run] [-- --model-name <name> --model-provider <provider>]
   (also: node scripts/setup-nexus-ai.mjs)
   Makes one Nexus AI task per step folder of ai-steps/ (its prompt.md, input.schema.json and output.schema.json, read
   by the core's readStep), then prints the lines to set: NEXUS_TASK_<STEP>=<id> in the server's environment and the
   ai_steps lines of moonshine.settings.yaml. A step whose NEXUS_TASK_<STEP> is already set is kept, not made again.
   The model of the tasks: the two flags, else connector_settings.ai-steps.nexus.model_name and model_provider of the
   settings file; without them the command stops in words. --dry-run prints each body's field names and sizes and
   sends nothing. Needs NEXUS_BASE_URL and NEXUS_API_KEY (never printed).
   The create route: POST <NEXUS_BASE_URL>/api/public/v1/skills/tasks, header "api-key", the body of bodyOf() -> { data: { id } }. */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { readStep, promptText } from "../../../server/ai/step.mjs";
import { readSettings } from "../../../server/settings/load.mjs";
import { KEY_VAR, BASE_VAR, PROVIDERS, taskVar, settingOf, callTasks, unwrap } from "./client.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const STEPS = path.join(ROOT, "ai-steps");

const FILES = ["prompt.md", "input.schema.json", "output.schema.json"];

/** One task per step folder of ai-steps/ (a folder with a prompt.md), in name order. A folder without its two schemas
    is listed with missing: [the files]; its task is not made (makeTasks stops before any call). */
export function planTasks() {
  return readdirSync(STEPS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(STEPS, d.name, "prompt.md")))
    .map((d) => d.name).sort()
    .map((name) => {
      const base = { step: name, name: `moonshine-${name}`, variable: taskVar(name), folder: `ai-steps/${name}/` };
      const missing = FILES.filter((f) => !existsSync(path.join(STEPS, name, f)));
      if (missing.length) return { ...base, prompt: promptText(readFileSync(path.join(STEPS, name, "prompt.md"), "utf8")), inputSchema: null, outputSchema: null, cases: 0, missing };
      const s = readStep(name);
      return { ...base, prompt: s.prompt, inputSchema: s.inputSchema, outputSchema: s.outputSchema, cases: s.cases.length, missing: [] };
    });
}

/** The lines to set: the environment's, then the settings file's. made: [{ step, variable, id }] */
export function settingLines(made) {
  return [
    "# in the environment of the server:",
    ...made.map((t) => `${t.variable}=${t.id}`),
    "# in moonshine.settings.yaml (the steps to run on Nexus):",
    "ai_steps:",
    ...made.map((t) => `  ${t.step}: { runner: nexus }`),
  ];
}

const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const filled = (v) => (typeof v === "string" ? v.trim() : "");

/** The field map the service takes for a schema: its "properties", every nested level kept; {} when it has none. */
export const fieldMap = (schema) => (isMap(schema?.properties) ? structuredClone(schema.properties) : {});

/** The creation body of one task. model: { modelName, modelProvider }. */
export function bodyOf(t, model) {
  return {
    name: t.name,
    kind: "GENERATIVE",
    description: `The AI step ${t.step}, made from ${t.folder}`,
    modelName: model.modelName,
    modelProvider: model.modelProvider,
    prompt: t.prompt,
    inputFormat: "json",
    outputFormat: "json",
    generation: { jsonInputSchema: fieldMap(t.inputSchema), jsonOutputSchema: fieldMap(t.outputSchema) },
  };
}

/** The value of a flag: "--flag value" or "--flag=value"; "" when it is absent. */
function flagOf(argv, flag) {
  const i = argv.findIndex((a) => a === flag || a.startsWith(flag + "="));
  if (i < 0) return "";
  return filled(argv[i] === flag ? argv[i + 1] : argv[i].slice(flag.length + 1));
}

const MODEL_SENTENCE = `the model of the tasks is not set: give --model-name <name> and --model-provider <${PROVIDERS.join(" | ")}>, or set model_name and model_provider under connector_settings: ai-steps: nexus: in moonshine.settings.yaml`;

/** The model of the tasks: the two flags, else the settings file's connector_settings.ai-steps.nexus. Never a name of the
    code. -> { modelName, modelProvider } with "" for a part that is not set. */
export function modelOf({ argv = [], settings = null } = {}) {
  const own = settings?.connector_settings?.["ai-steps"]?.nexus ?? {};
  return {
    modelName: flagOf(argv, "--model-name") || filled(own.model_name),
    modelProvider: flagOf(argv, "--model-provider") || filled(own.model_provider),
  };
}

/** Throws ConnectorError invalid, in words, when a part of the model is missing or the provider is not one the service takes. */
export function checkModel(model) {
  if (!model?.modelName || !model?.modelProvider) throw new ConnectorError("invalid", MODEL_SENTENCE);
  if (!PROVIDERS.includes(model.modelProvider)) throw new ConnectorError("invalid", `the model provider must be one of ${PROVIDERS.join(", ")}`);
}

/** One line per field of a body: its name and its size (characters of a text, fields and characters of a map). */
export function bodyLines(body) {
  const size = (v) => (typeof v === "string" ? `${v.length} characters` : isMap(v) ? `${Object.keys(v).length} fields, ${JSON.stringify(v).length} characters` : `${JSON.stringify(v).length} characters`);
  const lines = [];
  for (const [k, v] of Object.entries(body)) {
    if (k === "generation") for (const [g, gv] of Object.entries(v)) lines.push(`generation.${g} (${size(gv)})`);
    else lines.push(v ? `${k} (${size(v)})` : `${k} (not set)`);
  }
  return lines;
}

const idOf = (b) => [b?.id, b?.task?.id, unwrap(b)?.id, unwrap(b)?.task?.id].find((v) => typeof v === "string" && v.trim()) ?? null;

/** Makes the tasks not set yet; answers [{ step, variable, id, kept }]. model: { modelName, modelProvider }. */
export async function makeTasks({ env = process.env, plan = planTasks(), model = {}, log = () => {} } = {}) {
  const key = settingOf(env, KEY_VAR);
  const base = settingOf(env, BASE_VAR);
  for (const [name, v] of [[KEY_VAR, key], [BASE_VAR, base]]) if (!v) throw new ConnectorError("not-connected", `the environment variable ${name} is not set`);
  checkModel(model);
  const unready = plan.filter((t) => t.missing?.length && !settingOf(env, t.variable));
  if (unready.length) throw new ConnectorError("invalid", `a step folder is not complete, no task made: ${unready.map((t) => `${t.folder} has no ${t.missing.join(", ")}`).join("; ")}`);
  const made = [];
  for (const t of plan) {
    const kept = settingOf(env, t.variable);
    if (kept) { made.push({ step: t.step, variable: t.variable, id: kept, kept: true }); log(`kept task ${t.name}: ${t.variable} is set`); continue; }
    const { body } = await callTasks({ base, key }, "POST", "/skills/tasks", bodyOf(t, model), { timeoutMs: 30000, what: `the task ${t.name}` });
    const id = idOf(body);
    if (!id) throw new ConnectorError("refused", `the task API made ${t.name} but answered no id`);
    made.push({ step: t.step, variable: t.variable, id, kept: false });
    log(`made task ${t.name}: ${id}`);
  }
  return made;
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const plan = planTasks();
  const model = modelOf({ argv, settings: readSettings().settings });
  if (argv.includes("--dry-run")) {
    for (const t of plan) {
      console.log(`would make task ${t.name} from ${t.folder} (${t.missing.length ? `not ready: no ${t.missing.join(", ")}` : `prompt ${t.prompt.length} characters, ${t.cases} cases`})`);
      console.log(`  body: ${bodyLines(bodyOf(t, model)).join(", ")}`);
    }
    console.log(`${plan.length} tasks, one per step folder; nothing sent (dry run). The lines to set after the real run:`);
    for (const l of settingLines(plan.map((t) => ({ ...t, id: "<the id made>" })))) console.log(l);
    try { checkModel(model); } catch (e) { console.log(`before the real run: ${e.message}`); }
    return 0;
  }
  try {
    const made = await makeTasks({ env, plan, model, log: (l) => console.log(l) });
    console.log(`${made.length} tasks, one per step folder. Set these lines, then restart:`);
    for (const l of settingLines(made)) console.log(l);
    return 0;
  } catch (e) {
    console.log(`set-up stopped: ${e?.code ? e.code + ": " : ""}${e?.message ?? e}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
