# The Nexus AI runner

Runs each AI step as one Nexus AI task. Every call goes to the service's public API, `<NEXUS_BASE_URL>/api/public/v1`,
with the key in the header `api-key` (the same rules as the shared client in `connectors/_lib/nexus-client/client.mjs`).

| What | Address | Body |
|---|---|---|
| run one step | `POST /api/public/v1/skills/tasks/<task id>/execute` | `{ input }`, and `modelOverride: { modelName, modelProvider }` when the step names a model |
| make one task (set-up) | `POST /api/public/v1/skills/tasks` | see "Make the tasks" |
| test the key (Connections) | `GET /api/public/v1/skills/tasks?limit=1` | none |

The output of a run is read at `data.output` (or `output`); a JSON text is read as the object it holds. The answer must
be an object.

## Set it

In the server's environment (never in the settings file, never in this folder):

| Variable | What it holds |
|---|---|
| `NEXUS_BASE_URL` | the address of the service, the part before `/api` |
| `NEXUS_API_KEY` | the organisation's key; a key typed on Connections wins over it |
| `NEXUS_TASK_<STEP>` | the id of the task of one step (`NEXUS_TASK_READ_NEED`, ...), printed by the set-up |

In `moonshine.settings.yaml`: `ai-steps: nexus` under `connectors:`, or `runner: nexus` for one step under `ai_steps:`.
The model of the tasks, and its provider for a step that names its own `model:`:

    connector_settings:
      ai-steps:
        nexus:
          model_name: <the model's name>
          model_provider: ANTHROPIC     # or OPEN_AI, GOOGLE_AI, KIMI, JEV

A step's `model:` is sent as `modelOverride { modelName, modelProvider }` with that provider; a step without one runs on
its task's own model. Restart to apply.

## Make the tasks

`pnpm run setup:nexus-ai` makes one task per step folder of `ai-steps/` and prints the lines to set. The model comes
from `--model-name <name> --model-provider <provider>`, else from the settings above; without it the command stops in
words. A step whose `NEXUS_TASK_<STEP>` is set is kept. Each creation body:

- `name` (`moonshine-<step>`), `kind: "GENERATIVE"`, `description`, `modelName`, `modelProvider`;
- `prompt`: the step's `prompt.md`, at the root of the body;
- `inputFormat: "json"`, `outputFormat: "json"`;
- `generation: { jsonInputSchema, jsonOutputSchema }`: the `properties` of the step's `input.schema.json` and
  `output.schema.json`, as a flat map of fields with every nested level kept.

`pnpm run setup:nexus-ai -- --dry-run` sends nothing and prints each body's field names and sizes (never the key).

## Test it

`node --test connectors/ai-steps/nexus/nexus.test.mjs` runs everything against the stand-in
`server/ai/fixtures/task-api-stub.mjs` on 127.0.0.1, which answers the addresses above and 404 on any other.
`node connectors/ai-steps/nexus/cases-on-stub.mjs <step>` runs one step's cases on the stand-in.
