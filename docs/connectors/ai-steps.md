# The AI runner connector (kind `ai-steps`)

A AI runner connector is the folder `connectors/ai-steps/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`ai-steps: <name>`). Its contract is `server/connectors/contracts/ai-steps.ts` (zod shapes); this guide is written from it.

An AI runner answers one step for one input. The core reads the step folder (docs/ai-steps.md) and hands its prompt, schemas and cases to run(); a runner never reads a step folder itself. sample is true when the answer is not the model's own.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### run()

the output of one step for one input; sample true when the answer is not the model's own.

- input: `{ step: text, prompt: text, input: map of text to anything, inputSchema: map of text to anything, outputSchema: map of text to anything, cases: array of { name: text, input: map of text to anything, expected: map of text to anything }, model: text (optional) }`
- answer: `{ output: map of text to anything, sample: true or false }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`pnpm run test:connector ai-steps <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/ai-steps/` is the smallest connector that passes: copy it to start.
