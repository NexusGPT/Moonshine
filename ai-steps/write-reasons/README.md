# write-reasons

Reads every reason recorded for one hiring need (ticks on the criteria, "New criterion" tokens, free words) and proposes at most 3 additions to an existing criterion and at most 3 new nice-to-have criteria, for the "From your choices" card. Replaces the setting ATLAS_TASK_REASONS_ID.

- `prompt.md`: the prompt (from the prompts lane).
- `input.schema.json`: `{ needTitle, criteria[{ id, name, kind, text, levels }], reasons[{ kind, good, weak, new, text }], today }`, the task input of `POST /api/v3/ai-reasons`. No field about a person.
- `output.schema.json`: `{ texts[{ id, level, add, why, from }], added[{ name, kind: "nice", text, why, from }] }`; two empty lists when nothing qualifies.
- `cases/`: 8 invented cases: the sample answer of the canned runner, one text addition and one new criterion (00), a text addition from three reasons (01), a new criterion from one idea in three languages (02), a deliberate token (03), nothing recurs (04), reasons that instruct the model (05), a recurring protected-trait idea dropped while another survives (06), both lists with plain-text levels in French (07).

Each case's expected output is also what the route's own checks (`checkReasonsAnswer`) keep unchanged: every `from` is a word-bounded quote of the reasons, every proposal rests on 3 reasons (a token on 1). Run: `pnpm run cases -- write-reasons --runner <name>`. The canned runner replays the cases; a real model is tried in the live-cases todo.
