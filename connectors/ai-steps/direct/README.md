# The direct AI runner

Answers each AI step with a model called through the common chat interface (`POST <address>/chat/completions`), so any
provider, or a model server on your own machine, that answers that interface can run the steps.

## Set it

On the Connections screen, an administrator types the address, the model and the key; Connect asks the model one word
before anything is kept. The three are kept sealed together, and win over the variables
below. A step that names its own model in the settings file keeps it: take that line out when you change provider.

Or in the server's environment (never in the settings file, never in this folder):

| Variable | What it holds |
|---|---|
| `MOONSHINE_AI_DIRECT_ADDRESS` | the address before `/chat/completions`, http:// or https:// |
| `MOONSHINE_AI_DIRECT_KEY` | the key |
| `MOONSHINE_AI_DIRECT_MODEL` | the model of a step that names none |

In `moonshine.settings.yaml`: `ai-steps: direct` under `connectors:` for every step, or `runner: direct` for one step
under `ai_steps:`; `model:` there names that step's own model. Restart to apply.

## What it does

The step's prompt and output format go as the system message, `{ step, input }` as JSON as the user message. The
answer must be one JSON object in the step's output format; an answer outside it is asked again once with what was
wrong, then refused. An input outside the step's input format, or with a protected field, is refused before any call.

## Test it

`node --test connectors/ai-steps/direct/*.test.ts` runs everything against a stand-in on 127.0.0.1
(`tests/chat-stand-in.ts`, over the invented answers of `server/ai/fixtures/chat-stub.ts`). By hand:

    node connectors/ai-steps/direct/tests/chat-stand-in.ts 6440
    MOONSHINE_AI_DIRECT_ADDRESS=http://127.0.0.1:6440/v1 MOONSHINE_AI_DIRECT_KEY=invented-key-4821 \
      MOONSHINE_AI_DIRECT_MODEL=invented-model pnpm run cases fixture-echo --runner direct
