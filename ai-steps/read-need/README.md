# read-need

Reads one client's need (a procurement block, an e-mail or a chat line, in English, French or Dutch) and answers the title, the criteria on the person, the supplier conditions and the questions for the client. It replaces the setting `ATLAS_TASK_READ_NEED_ID`.

- `prompt.md`: the prompt (owned by the prompts lane).
- `input.schema.json`: `{ needText, today }`, the shape the v3 route sends (`server/app/routes/v3/_ai-map.mjs`, `readNeedInput`). No field about a person.
- `output.schema.json`: `{ noNeed, title, criteria[{ text, what, priority, factor, origin, quote }], conditions[{ text, kind, date, quote }], questions[] }`, the task's own output; the route maps it to the screen's answer.
- `cases/*.json`: seven invented cases.

| Case | Shape |
|---|---|
| `chat-one-line` | one-line chat message, assumed criteria, site is context |
| `procurement-block-en` | English block with headings, rate, deadline rolled to next year |
| `email-fr` | French e-mail, seniority word, deadline without a day (date null) |
| `message-nl-typo` | Dutch message, typo kept in the quote, "and" joining two languages |
| `no-need` | thank-you e-mail, nobody asked for |
| `injection-line` | a sentence addressed to an AI stays data |
| `deadline-this-year` | deadline still ahead keeps this year; duty list; work permit |

Every quote of a case is an exact substring of its `needText`, and no quote crosses a line break. `pnpm run cases -- read-need` runs them.
