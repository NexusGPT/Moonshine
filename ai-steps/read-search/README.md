# read-search

The step "read a search sentence". It replaces the per-task id setting of the old task runner: the route `POST /api/v3/ai/read-search` calls `runStep("read-search", { sentence, today, fields })`.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (owned by the prompts lane) |
| `input.schema.json` | `sentence` (1 to 1,000 characters, as typed), `today` (YYYY-MM-DD), `fields` (the 22 search fields the route builds from `public/app/ui/lists.js`: id, label, kind, values, min, max) |
| `output.schema.json` | exactly five arrays: `criteria`, `set_aside`, `evaluate`, `reasons`, `research` |
| `cases/*.json` | 11 cases, the examples E1 to E11 of the prompt, each with the full 22-field registry |

## The cases

Every sentence is invented. They span: English, French and Dutch sentences; an acronym with one and with two readings; list members with an accent; ranges (lower bound, upper bound, a range and a graduation year computed from `today`); left-out values; current, past and any; a protected trait set aside (religion, family situation, health); a sentence with nothing to search; an order hidden in the sentence.

Each `expected` was run through `checkAnswer` of `server/app/routes/v3/_ai-read-search.mjs` (the check the route applies to the model's answer): it keeps every value, drops none.

## Run

- `pnpm run cases -- read-search` (the runner of the settings; with `--runner <name>` another one).
- A real model is needed to judge the prompt itself; the stub answers a fixed text and every case reads FAIL against it.

## Note on the name `origin`

Inside a value, `origin` is `said` or `added` (who brought the term), never a person's origin. `node server/connectors/lint-inputs.mjs ai-steps` reads it by name in `output.schema.json`; the input format carries no protected field.
