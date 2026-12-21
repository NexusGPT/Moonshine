# write-keywords

Turns one job description into the first LinkedIn search of a need: place, languages, keyword groups (French, Dutch, English), past and current companies, schools, fields of study, years, notes. It replaces the setting ATLAS_TASK_NEED_TO_SEARCH_ID (R-005).

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `{ title: text or null, text, languageList }`: what read-need and the typed-sentence search send. No protected field, no picture |
| `output.schema.json` | `plan` first, then `noSearch`, `location`, `languages`, `keywords`, `pastCompanies`, `currentCompanies`, `schools`, `fieldsOfStudy`, `years`, `notes` |
| `cases/*.json` | 8 invented cases: a chat line, a Dutch procurement block, a mixed client email, no role, an instruction inside the text, a protected wish, a bilingual text with a language outside the list, a mobile developer in Ghent with two languages |

Every `from` of a case's expected output is copied from its input text; every keyword term has at most 3 words; every language is a member of `languageList`. People and companies are invented (sample/invented-names.json).
Run: `pnpm run cases -- write-keywords`.
