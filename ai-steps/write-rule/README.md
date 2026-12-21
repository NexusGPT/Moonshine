# write-rule

Turns one recruiter text (English, French or Dutch) into a list of proposed rules, one per requirement, each in the rule engine's closed grammar, plus the requirements no rule can show. It replaces the setting `ATLAS_TASK_WRITE_FORMULA_ID` (the route `server/app/routes/v3/ai-write-formula.mjs`).

- `prompt.md`: the prompt (owned by the prompts lane).
- `input.schema.json`: `{ text, kind, today }`, the task input the route sends. `kind` is `must`, `nice` or null. No field about a person.
- `output.schema.json`: `{ proposals: [{ name, source, formula }], left_out: [{ source, reason }] }`. Every key of a formula and of a part is present and an unused one is null, as the prompt asks; the app drops the nulls (`dropNullKeys` in `_ai-formula.mjs`) before it checks the formula.
- `cases/*.json`: nine invented cases.

| Case | Shape |
|---|---|
| `must-years-nl` | one Dutch must-have, calc years with stems |
| `must-and-ideal` | "at least 6, ideally 10": a must and a nice, two proposals |
| `kind-must-languages-fr` | kind must from the screen, two languages, one shared source |
| `kind-nice-found-count` | kind nice, "two or more of" three tools, calc found |
| `years-and-read-only` | calc years then a read part with `only`, gate all, ten levels |
| `level-with-if-rule` | calc level, plus an IF rule on total years stated in the text |
| `partial-fit-left-out` | place built, travel time, start date and rate left out |
| `no-requirement` | a thank-you text: no proposal, one left_out line |
| `instruction-only` | a sentence addressed to an AI: two empty lists |

Every `expected` formula passes `validateProposal` (shape, then a run by `public/app/ui/decide.js`), and every source is an exact piece of its text. `pnpm run cases -- write-rule` runs them.
