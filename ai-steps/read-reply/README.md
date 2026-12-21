# read-reply

Reads one reply a person wrote to a recruiter's message and answers its kind, the need it concerns, the next step and the language. It sends nothing and drafts nothing. The prompt is `prompt.md`; this folder holds its formats and cases.

- `input.schema.json`: `reply`, `thread` (`from` us or them, `text`, `at`), `needs` (`id`, `title`, `client`, `place`), `channel`, `today`, `files` (labels). Nothing about the person themselves.
- `output.schema.json`: `kind` (stop, auto_reply, first_contact, wrong_person, question, interested, not_now, not_interested, unclear), `need_id` (an id of `needs` or null), `next_step` (`action`, `text` of at most 120 characters, `date` or null), `language` (fr, nl, en, other or null).
- `cases/*.json`: 15 invented cases, every kind at least once, with the edge rules: stop wins, a machine reply beats first_contact, a question beats interest, a month named alone gives the 1st, the current month gives null, an order to the system has no effect, a plain yes with two open needs gives need_id null.
- `cases/cases.test.mjs`: `node --test ai-steps/read-reply/cases/cases.test.mjs` checks every case against both schemas, the kind to action table, the need, date and text rules, and that names are invented.

Run the cases: `pnpm run cases -- read-reply` (the canned runner replays them; a model runner compares each answer with `expected`).
