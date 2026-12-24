/* An AI step is a folder (docs/ai-steps.md):
     prompt.md            the prompt, in words; a head comment <!-- ... --> is for the person who edits it and is dropped (promptText)
     input.schema.json    the JSON schema of the input (no protected field: server/connectors/lint-inputs.ts)
     output.schema.json   the JSON schema of the output
     cases/*.json         { input, expected } (an optional "note"), one file per case; the canned runner replays them
   The nine steps live in ai-steps/<step>/; the fixture steps of the tests in server/ai/fixtures/<step>/.

   readStep(name) -> { name, dir, prompt, inputSchema, outputSchema, cases: [{ name, input, expected }] }  or throws StepError
   runStep(name, input, { settings, runner }) -> { output, sample }  through the runner the settings name for the step;
     an output that does not hold in the step's own output.schema.json throws StepError with its first fault; a runner
     that waits for its key, or a sample one without the sample agency, throws ConnectorError "not-connected" */

import type { Settings } from "../settings/schema.ts";
import type { AiStepsConnector, RunInput } from "../connectors/contracts/ai-steps.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadSettings } from "../settings/load.ts";
import { inUse, tryConnector } from "../connectors/registry.ts";
import { runOutput } from "../connectors/contracts/ai-steps.ts";
import { lintJsonSchema } from "../connectors/lint-inputs.ts";
import { validate } from "../../scripts/lib/json-schema.ts";

export class StepError extends Error {
  step: string;
  constructor(step: string, reason: string) {
    super(`AI step ${step}: ${reason}`);
    this.name = "StepError";
    this.step = step;
  }
}

export function stepDir(name: string) {
  for (const d of [path.join(ROOT, "ai-steps", name), path.join(ROOT, "server/ai/fixtures", name)])
    if (existsSync(d)) return d;
  return null;
}

export function readStep(name: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(String(name))) throw new StepError(name, "a step name is a to z, 0 to 9 and dashes");
  const dir = stepDir(name);
  if (!dir) throw new StepError(name, "no folder ai-steps/" + name + "/");
  return readStepDir(dir, name);
}

/** The prompt of a prompt.md: the file without its head comments (<!-- ... --> before the first word, for the person who edits
    the file) and the blank lines after them. A comment never reaches a runner or a model. */
export const promptText = (raw: string) => String(raw).replace(/^﻿?(?:\s*<!--[\s\S]*?-->)+\s*/, "");

/** A step folder at any path (a scratch copy too), read as readStep reads ai-steps/<name>/. */
export function readStepDir(dir: string, name = path.basename(dir)) {
  if (!existsSync(dir)) throw new StepError(name, `no folder ${dir}`);
  const read = (f: string) => {
    const p = path.join(dir, f);
    if (!existsSync(p)) throw new StepError(name, `no ${f} in its folder`);
    return readFileSync(p, "utf8");
  };
  const json = (f: string) => {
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

/** The runner of a step: --runner, else ai_steps.<step>.runner of the settings, else connectors.ai-steps. */
export function runnerOf(step: string, settings: Settings | null | undefined, override?: string) {
  return override || settings?.ai_steps?.[step]?.runner || settings?.connectors?.["ai-steps"] || "canned";
}

/** The runner of that name: the AI connector in use, else another one, loaded with what the connectors of this process were loaded
    with, so that it too refuses to answer while no AI is connected (server/connectors/gate.ts). */
async function runnerNamed(which: string, settings: Settings | null): Promise<Pick<AiStepsConnector, "run">> {
  const used = await inUse("ai-steps", which);
  const { loaded, problem }: Awaited<ReturnType<typeof tryConnector>> = used
    ? { loaded: used }
    : await tryConnector("ai-steps", which, settings ? { settings } : {});
  if (!loaded || !("run" in loaded.connector)) throw new Error(problem ?? `${which} is not an AI runner`);
  return loaded.connector;
}

export async function runStep(
  name: string,
  input: RunInput["input"],
  {
    settings = loadSettings(),
    runner,
    connector
  }: { settings?: Settings | null; runner?: string; connector?: Pick<AiStepsConnector, "run"> } = {}
) {
  const step = readStep(name);
  const which = runnerOf(name, settings, runner);
  const c = connector ?? (await runnerNamed(which, settings));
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
