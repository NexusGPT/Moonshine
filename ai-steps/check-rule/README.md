# check-rule: check a rule

The step reads a recruiter's criterion text and invents test profiles: `must_match` (a correct rule passes them) and `must_not_match` (a correct rule rejects them). The app runs the rules of "write a rule" on them and shows what a rule missed or leaked. It replaces the setting ATLAS_TASK_FORMULA_CASES_ID.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `{ text, kind (must, nice or null), name, today }`, nothing else |
| `output.schema.json` | `{ must_match, must_not_match }`, at most 12 each, every item `{ label, profile }`; a profile has positions, skills, languages, education (school null), location, headline, summary and no personal trait |
| `cases/*.json` | 7 invented cases: years boundary, another language with an exclusion, degree and city (nice), two requirements with kind null, nothing showable, a judgement only, an instruction hidden in the text |
| `cases/folder.test.mjs` | `node --test ai-steps/check-rule/cases/folder.test.mjs`: formats valid, every case fits them, labels unique, no year after today |

Checks: `node scripts/cases.mjs --check-folder check-rule`; `pnpm run cases -- check-rule --runner <name>`.
The expected outputs are the reference answers; a real model's answer is compared in the live-cases todo, the stub only proves the plumbing.
