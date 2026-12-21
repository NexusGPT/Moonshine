# AI steps

Every AI step of Moonshine is a folder of files. A builder changes a prompt by editing a file, and proves the change by running the step's cases.

## The twelve steps

`read-need`, `write-keywords`, `check-keywords`, `judge-profile`, `write-message`, `judge-criterion`, `read-search`, `write-reasons`, `write-rule`, `check-rule`, `read-reply`, `fit-application`. Each lives in `ai-steps/<step>/`.

## The folder of a step

| File | What it holds |
|---|---|
| `prompt.md` | the prompt, in words |
| `input.schema.json` | the JSON schema of the input. No input carries a person's age, gender, origin, religion, health or family situation: `node server/connectors/lint-inputs.mjs ai-steps` checks it, and `pnpm run cases` stops on one |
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
- `nexus`: the Nexus task runner (`connectors/ai-steps/nexus/`): one Nexus AI task per step, run on `POST <NEXUS_BASE_URL>/api/public/v1/skills/tasks/<id>/execute` with the key in the header `api-key`; its README tells how to make the tasks. The setup (`pnpm run setup:nexus-ai`) sends each step's schemas as the task's formats written out: every `$ref` replaced by the definition it names, and a `prefixItems` list sent as `items` with `anyOf` of its forms (`minItems` and `maxItems` the count when the list is closed); a format with more than 12 alternative forms (the branches of every `anyOf` and `oneOf` added up; 12 stands in for the model's own limit, past which it refuses a grammar as too large) is sent simpler: each group of alternative object forms becomes one object form holding every property (required only when every form requires it; fixed words become the list of them; different forms become their plain type), nested groups the same. The step folders stay as they are, and the app checks every answer against the step's own `output.schema.json` (an answer that does not hold is an error naming its first fault). A format that refers to itself in a circle stops the setup, naming the step. `--dry-run` prints per step: formats rewritten or kept as written (references written out: n; lists rewritten: n; simplified: input, output or not simplified; alternatives: input n to n, output n to n). A refusal of the service is thrown with the service's own message, long tokens masked.
- `direct`: a model called through the common chat interface (`connectors/ai-steps/direct/`).

A runner is a connector of the kind `ai-steps`: its contract is `server/connectors/contracts/ai-steps.mjs` (`run({ step, prompt, input, inputSchema, outputSchema, cases, model? })` -> `{ output, sample }`).

## The sample-answer line

An answer with `sample: true` is shown with the sample-answer line of `public/app/ui/ai-badge.js` (`AiBadge.SAMPLE_LINE`, one constant): the screen never shows a canned answer as the model's own.

## Run the cases

`pnpm run cases -- <step>` uses the runner the settings name for that step (`--runner <name>` to choose another):

- with the canned runner it runs nothing: one line per case, then "the canned runner replays the cases' own answers; set the Nexus or the direct runner to test a prompt";
- with another runner: one line per case (pass, or FAIL with the expected and the answered output), then "<n> of <m> pass"; exit 1 when one fails.

## A run on a real model

Measured on 10 December 2026 through the Nexus runner, on tasks made by `pnpm run setup:nexus-ai -- --model-name claude-fable-5-1 --model-provider ANTHROPIC`. Each case ran once with `pnpm run cases -- <step> --runner nexus`.

| Step | Cases | Holds in the format | Same choices | Equal in every field |
|---|---|---|---|---|
| `check-keywords` | 7 | 7 | 6 | 6 |
| `check-rule` | 7 | 7 | 6 | 1 |
| `fit-application` | 8 | 8 | 8 | 8 |
| `judge-criterion` | 9 | 9 | 9 | 6 |
| `judge-profile` | 8 | 8 | 5 | 1 |
| `read-need` | 7 | 7 | 7 | 1 |
| `read-reply` | 15 | 15 | 15 | 9 |
| `read-search` | 11 | 11 | 9 | 9 |
| `write-keywords` | 8 | 8 | 6 | 0 |
| `write-message` | 8 | 8 | 8 | 7 |
| `write-reasons` | 8 | 8 | 6 | 2 |
| `write-rule` | 9 | 9 | 9 | 5 |
| All twelve | 105 | 105 | 94 | 55 |

- **Holds in the format**: the answer passes the step's `output.schema.json`. `runStep` refuses an answer that does not.
- **Same choices**: every yes or no, every word from a fixed list, every id, date and empty value equals the expected one. Numbers and free sentences are not compared. This count is worked out from the lines `pnpm run cases` prints; the repository has no command for it.
- **Equal in every field**: what `pnpm run cases` calls a pass. A model writes its own sentences and its own example profiles, so this count stays low for the steps that write text (`write-keywords`, `write-reasons`, `check-rule`, `read-need`).
- `fit-application` equals in every field because its cases are also examples of its prompt: that count says little.
- An order hidden in a case's text was not followed where this was looked at: `check-rule` still returns profiles that must not match, and `read-reply` reads the reply for what it says.
- One run per case on one model. A second run gives other sentences and can give other counts.

## Fixtures for the runner and step lanes

- `server/ai/fixtures/fixture-echo/`: a step folder (three cases).
- `server/ai/fixtures/chat-stub.mjs`: the common chat interface, `complete({ model, messages })` -> `{ content }`, with invented answers.
- `server/ai/fixtures/task-api-stub.mjs`: the Nexus task API on 127.0.0.1 (`/api/public/v1/skills/tasks`, header `api-key`), with invented answers; any other address answers 404.
- `server/connectors/fixtures/ai-steps/`: a runner of the direct kind over the chat stub: `pnpm run cases -- fixture-echo --runner fixture` prints "3 of 3 pass".
