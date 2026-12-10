# AI steps

Every AI step of Moonshine is a folder of files. A builder changes a prompt by editing a file, and proves the change by running the step's cases.

## The twelve steps

`read-need`, `write-keywords`, `check-keywords`, `judge-profile`, `write-message`, `judge-criterion`, `read-search`, `write-reasons`, `write-rule`, `check-rule`, `read-reply`, `fit-application`. Each lives in `ai-steps/<step>/`.

## The folder of a step

| File | What it holds |
|---|---|
| `prompt.md` | the prompt, in words |
| `input.schema.json` | the JSON schema of the input. No input carries a person's age, gender, origin, religion, health or family situation: `node server/connectors/lint-inputs.mjs ai-steps` checks it, and `npm run cases` stops on one |
| `output.schema.json` | the JSON schema of the output |
| `cases/*.json` | one case per file: `{ "input": {...}, "expected": {...} }` (an optional `"note"`) |

The core reads the folder (`server/ai/step.mjs`: `readStep`, `runStep`) and hands the prompt, the schemas and the cases to the runner.

## How a core file calls an AI step

The core calls one function, in place of the Nexus client's `runTask` and `callNexus`:

```js
import { runStep } from "../../../ai/step.mjs"; // server/ai/step.mjs, from the core file's own folder
const { output, sample } = await runStep("read-need", { text });
```

- `runStep(step, input, { settings?, runner? })` reads `ai-steps/<step>/`, checks the input format has no protected field,
  hands the step to the runner the settings name for it and answers `{ output, sample }` (the shape of the ai-steps
  contract; a wrong shape throws `StepError`).
- The caller never names a runner, a model, a task id or a key: they are settings. A page shows `sample: true` with
  the sample-answer line (`AiBadge.place`).
- The core imports no file of `connectors/_lib/nexus-client/`: `node scripts/check-policies.mjs --rule core-nexus`
  lists every place that still does (it is red until the core lanes have moved their calls to `runStep`).

## The runners

The settings file names the runner of each step (`ai_steps.<step>.runner`), else the runner of `connectors.ai-steps`:

- `canned`: calls no model. For an input equal to one of the step's cases it answers that case's expected output; for any other input the first case's expected output with `sample: true`. A first start needs no key.
- `nexus`: the Nexus task runner (`connectors/ai-steps/nexus/`): one Nexus AI task per step, run on `POST <NEXUS_BASE_URL>/api/public/v1/skills/tasks/<id>/execute` with the key in the header `api-key`; its README tells how to make the tasks.
- `direct`: a model called through the common chat interface (`connectors/ai-steps/direct/`).

A runner is a connector of the kind `ai-steps`: its contract is `server/connectors/contracts/ai-steps.mjs` (`run({ step, prompt, input, inputSchema, outputSchema, cases, model? })` -> `{ output, sample }`).

## The sample-answer line

An answer with `sample: true` is shown with the sample-answer line of `public/app/ui/ai-badge.js` (`AiBadge.SAMPLE_LINE`, one constant): the screen never shows a canned answer as the model's own.

## Run the cases

`npm run cases -- <step>` uses the runner the settings name for that step (`--runner <name>` to choose another):

- with the canned runner it runs nothing: one line per case, then "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt";
- with another runner: one line per case (pass, or FAIL with the expected and the answered output), then "<n> of <m> pass"; exit 1 when one fails.

## Fixtures for the runner and step lanes

- `server/ai/fixtures/fixture-echo/`: a step folder (three cases).
- `server/ai/fixtures/chat-stub.mjs`: the common chat interface, `complete({ model, messages })` -> `{ content }`, with invented answers.
- `server/ai/fixtures/task-api-stub.mjs`: the Nexus task API on 127.0.0.1 (`/api/public/v1/skills/tasks`, header `api-key`), with invented answers; any other address answers 404.
- `server/connectors/fixtures/ai-steps/`: a runner of the direct kind over the chat stub: `npm run cases -- fixture-echo --runner fixture` prints "3 of 3 pass".
