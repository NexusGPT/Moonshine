# write-message

Rewrites one base text (a starter template or a follow-up step) for one person: fills the placeholders from the facts given, writes it in `nl`, `en` or `fr`, and returns a subject when the channel needs one. It never sends and never writes the signature. A recruiter reads and approves every draft.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `language`, `step`, `channel`, `template {text, case}`, `person {firstName, lastName, headline, currentRole, currentCompany}`, `role`, `sector`, `criteria`, `signature`, `today` |
| `output.schema.json` | `language` (the input code, unchanged), `subject` (null for LinkedIn, 3 to 9 words otherwise), `text` |
| `cases/*.json` | 8 invented cases: three languages, three channels, a first message and follow-ups, four template cases, a missing company or role, a headline that speaks to the AI |
| `cases/folder.test.mjs` | `node --test ai-steps/write-message/cases/folder.test.mjs`: formats and cases are valid, the prompt's rules hold in every expected answer (no brace, no signature, subject by channel, word limits) |

No age, gender, origin, religion, health or family situation, and no picture, is an input (`node server/connectors/lint-inputs.mjs ai-steps`).

Run the cases: `pnpm run cases -- write-message --runner <name>`. The expected answers were written by hand from the prompt's rules; a real model is run on them in the live-cases todo.
