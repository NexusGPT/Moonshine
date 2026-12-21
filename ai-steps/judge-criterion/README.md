# judge-criterion

Judges one person's profile lines on one recruiting question. Replaces the setting ATLAS_TASK_JUDGE_ID.

- Input (`input.schema.json`): `kind` ("must" or "nice"), `question`, `levels` (`{ s, t }`, empty for "must"), `lines` (numbered "1. ...").
  The shape is the one the judge route builds (`judgeInput` in `server/app/routes/v3/ai-judge.mjs`); its limits are the schema's.
- Output (`output.schema.json`): `answer` (true or false) and `level` (1 to 10), always both.
- Cases (`cases/*.json`): 9 invented cases: must yes, no, empty lines, French lines; nice top level, skipping steps, between two
  levels, nothing shown; a line that gives an order.
- Run: `pnpm run cases -- judge-criterion --runner <name>`. The expected answers are for a real model; the chat stub answers
  `{"answer":"invented"}`, so against the stub every case prints FAIL.
