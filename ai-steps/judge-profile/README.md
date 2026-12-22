# judge-profile

Reads one person's profile, as lines of text, against the criteria of one need. Answers a status for every criterion (`met`, `likely`, `not met`, `not stated`) with the profile line behind it, up to 5 traits, 8 factor marks (0 to 4 or null) and a reason line. It replaces the setting `ATLAS_TASK_JUDGE_PROFILE_ID`.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `asOf`, `needTitle`, `criteria` (`id`, `text`, `priority`, `factor` or null), `profileLines`. The shape `server/app/jobs/search-score/judge.mjs` and the score-person route send. No age, gender, origin or picture. |
| `output.schema.json` | `marks`, `traits`, `factorMarks` (exactly 8, fixed order), `reasonLine`; the shape of `judgeProfileOutputSchema` in `src/contracts/ai-tasks.mjs` |
| `cases/*.json` | 10 invented cases: 5 are the prompt's worked examples, plus an order given inside a profile line, a sparse profile, an expired certificate, work described in other words and a named product with a short time |

A JSON schema cannot say that every criterion id is marked exactly once, that a copied line is a whole input line, or that a text is at most 4 or 20 words. The app checks the first (`marksCoverCriteria`); the cases hold all three.

Check: `node scripts/cases.mjs --check-folder judge-profile`; run: `pnpm run cases judge-profile --runner direct`.
