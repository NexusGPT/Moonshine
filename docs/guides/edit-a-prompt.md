# Edit a prompt

Every AI step is a folder `ai-steps/<step>/`. There are twelve: `read-need`, `write-keywords`, `check-keywords`, `judge-profile`, `write-message`, `judge-criterion`, `read-search`, `write-reasons`, `write-rule`, `check-rule`, `read-reply`, `fit-application`.

## The folder of a step

| File | What it holds |
|---|---|
| `prompt.md` | the prompt, in words |
| `input.schema.json` | the JSON schema of the input |
| `output.schema.json` | the JSON schema of the output |
| `cases/*.json` | one case per file: `{ "input": {...}, "expected": {...} }` |

Check a folder without running anything: `node scripts/cases.mjs --check-folder <step>` prints one line per format and per case, then for example `read-need: folder ok, 7 of 7 cases hold`. The full rules are in [docs/ai-steps.md](../ai-steps.md).

## Change a prompt

1. Edit `ai-steps/<step>/prompt.md`.
2. Run the step's cases:

   ```bash
   pnpm run cases -- <step>
   ```

3. Read one line per case, `pass` or `FAIL` with the expected and the answered output, then `<n> of <m> pass`. The command exits 1 when one case fails.

## The runner

The settings file names the runner of each step under `ai_steps:`. Today every step uses `canned`: it calls no model and replays the step's own cases. With `canned`, `pnpm run cases` runs nothing and says so, one line per case. An answer from `canned` for an input that is not a case is a sample answer, and the screen labels it as one. The runners `nexus` and `direct` in `connectors/ai-steps/` call a model and need your own key: `pnpm run cases -- <step> --runner direct`.

## Rules

- No input format carries a person's age, gender, origin, religion, health or family situation. `node server/connectors/lint-inputs.mjs ai-steps` checks it, and `pnpm run cases` stops on one.
- A case holds invented data only.
