/* An AI step is a folder (docs/ai-steps.md):
     prompt.md            the prompt, in words; a head comment <!-- ... --> is for the person who edits it and is dropped (promptText)
     input.schema.json    the JSON schema of the input (no protected field: server/connectors/lint-inputs.mjs)
     output.schema.json   the JSON schema of the output
     cases/*.json         { input, expected } (an optional "note"), one file per case; the canned runner replays them
   The nine steps live in ai-steps/<step>/; the fixture steps of the tests in server/ai/fixtures/<step>/.

   readStep(name) -> { name, dir, prompt, inputSchema, outputSchema, cases: [{ name, input, expected }] }  or throws StepError
   runStep(name, input, { settings, runner }) -> { output, sample }  through the runner the settings name for the step;
     an output that does not hold in the step's own output.schema.json throws StepError with its first fault */

/** @import { Settings } from "../settings/schema.mjs" */
/** @import { AiStepsConnector, RunInput } from "../connectors/contracts/ai-steps.mjs" */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadSettings } from "../settings/load.mjs";
import { inUse, loadConnector } from "../connectors/registry.mjs";
import { runOutput } from "../connectors/contracts/ai-steps.mjs";
import { lintJsonSchema } from "../connectors/lint-inputs.mjs";
import { validate } from "../../scripts/lib/json-schema.mjs";

export class StepError extends Error {
  constructor(/** @type {string} */ step, /** @type {string} */ reason) {
    super(`AI step ${step}: ${reason}`);
    this.name = "StepError";
    this.step = step;
  }
}

export function stepDir(/** @type {string} */ name) {
  for (const d of [path.join(ROOT, "ai-steps", name), path.join(ROOT, "server/ai/fixtures", name)])
    if (existsSync(d)) return d;
  return null;
}

export function readStep(/** @type {string} */ name) {
  if (!/^[a-z0-9-]{1,40}$/.test(String(name))) throw new StepError(name, "a step name is a to z, 0 to 9 and dashes");
  const dir = stepDir(name);
  if (!dir) throw new StepError(name, "no folder ai-steps/" + name + "/");
  return readStepDir(dir, name);
}

/** The prompt of a prompt.md: the file without its head comments (<!-- ... --> before the first word, for the person who edits
    the file) and the blank lines after them. A comment never reaches a runner or a model. */
export const promptText = (/** @type {string} */ raw) => String(raw).replace(/^﻿?(?:\s*<!--[\s\S]*?-->)+\s*/, "");

/** A step folder at any path (a scratch copy too), read as readStep reads ai-steps/<name>/. */
export function readStepDir(/** @type {string} */ dir, name = path.basename(dir)) {
  if (!existsSync(dir)) throw new StepError(name, `no folder ${dir}`);
  const read = (/** @type {string} */ f) => {
    const p = path.join(dir, f);
    if (!existsSync(p)) throw new StepError(name, `no ${f} in its folder`);
    return readFileSync(p, "utf8");
  };
  const json = (/** @type {string} */ f) => {
    try {
      return JSON.parse(read(f));
    } catch (e) {
      if (e instanceof StepError) throw e;
      throw new StepError(name, `${f} is not JSON: ${e instanceof Error ? e.message : e}`);
    }
  };
  const prompt = promptText(read("prompt.md"));
  const inputSchema = json("input.schema.json");
  const outputSchema = json("output.schema.json");
  const protectedFields = lintJsonSchema(inputSchema, [], { pictures: true });
  if (protectedFields.length)
    throw new StepError(
      name,
      `input.schema.json has a protected field (${protectedFields.join(", ")}): no AI input carries age, gender, origin, religion, health, family situation or a person's picture`
    );
  const cdir = path.join(dir, "cases");
  const cases = existsSync(cdir)
    ? readdirSync(cdir)
        .filter(f => f.endsWith(".json"))
        .sort()
        .map(f => {
          let c;
          try {
            c = JSON.parse(readFileSync(path.join(cdir, f), "utf8"));
          } catch (e) {
            throw new StepError(name, `cases/${f} is not JSON: ${e instanceof Error ? e.message : e}`);
          }
          if (!c || typeof c.input !== "object" || typeof c.expected !== "object")
            throw new StepError(name, `cases/${f} needs an input and an expected object`);
          return { name: f.replace(/\.json$/, ""), input: c.input, expected: c.expected };
        })
    : [];
  return { name, dir, prompt, inputSchema, outputSchema, cases };
}

/** The runner of a step: --runner, else ai_steps.<step>.runner of the settings, else connectors.ai-steps.
    @param {string} step @param {Settings | null | undefined} settings @param {string} [override] */
export function runnerOf(step, settings, override) {
  return override || settings?.ai_steps?.[step]?.runner || settings?.connectors?.["ai-steps"] || "canned";
}

/** @param {string} name @param {RunInput["input"]} input @param {{ settings?: Settings | null, runner?: string, connector?: Pick<AiStepsConnector, "run"> }} [opts] */
export async function runStep(name, input, { settings = loadSettings(), runner, connector } = {}) {
  const step = readStep(name);
  const which = runnerOf(name, settings, runner);
  const c =
    connector ?? ((await inUse("ai-steps", which)) ?? (await loadConnector("ai-steps", which, { settings }))).connector;
  const out = await c.run({
    step: name,
    prompt: step.prompt,
    input,
    inputSchema: step.inputSchema,
    outputSchema: step.outputSchema,
    cases: step.cases,
    ...(settings?.ai_steps?.[name]?.model ? { model: settings.ai_steps[name].model } : {})
  });
  const p = runOutput.safeParse(out);
  if (!p.success) throw new StepError(name, `the runner ${which} answered a wrong shape: ${p.error.issues[0].message}`);
  const faults = validate(p.data.output, step.outputSchema);
  if (faults.length)
    throw new StepError(
      name,
      `the answer of the runner ${which} does not hold in its format (output.schema.json): ${faults[0]}`
    );
  return p.data;
}
