# check-keywords

Reviews the core of a people search term by term: keep, or drop with one reason. It replaces the setting `ATLAS_TASK_CORE_CHECK_ID` (the seed's core-check task); the route that calls it is `server/app/routes/v3/_ai-core-check.mjs`.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `{ text, specialty: { fr, nl, en, from? }, terms: [{ term, langs }] }`: at most 39 terms, `langs` drawn from fr, nl, en |
| `output.schema.json` | `{ verdicts: [{ keep, term, reason }] }`: reason is one of ok, protected, not_written, other_specialty, ambiguous, unnamed_tool, sector_wide, generic |
| `cases/*.json` | seven invented cases: French, Dutch and English texts, a protected trait with an order hidden in the text, an abbreviation another role owns, a single-language specialty and an empty core |

Rules the cases keep: one verdict per given term, in the given order, the term copied exactly; `keep` is true exactly when `reason` is `ok`. The step never answers an `add` list (the route reads one when it is present, and keeps working without it). No input holds a person's age, gender, origin, religion, health or family situation: a trait written in the text is only a term to drop as `protected`.

The cases' answers are what the prompt should give; the prompt itself runs on a real model in the live cases todo. With the stand-in chat model every case prints FAIL: it answers one fixed sentence.
