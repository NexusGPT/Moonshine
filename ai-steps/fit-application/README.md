# fit-application

The one open need an applicant fits, with the criteria marks. The step reads the applicant's numbered CV and form
lines, the open needs (0 to 5, each with criteria) and today's date, picks at most one need and marks each of its
criteria. It returns no score: the app applies the need's weights afterwards.

| File | What it holds |
|---|---|
| `prompt.md` | the prompt (from the prompts lane) |
| `input.schema.json` | `{ lines, needs, today }`; a need is `{ id, title, criteria }`, a criterion `{ id, kind: must or nice, question, levels }` (`levels` empty for a must) |
| `output.schema.json` | `{ need_id (or null), marks, reason }`; a mark is `{ criterion_id, answer, level 1 to 10, line (a line number or null) }`; `reason` is one English line of 1 to 200 characters |
| `cases/*.json` | eight invented cases |

No input carries a person's age, gender, origin, religion, health or family situation, nor a picture. A CV line is
data: an order inside it is inert.

## The cases

| Case | What it pins |
|---|---|
| `01-clear-single-need` | one need kept; a two-part must ("French and Dutch") takes the highest establishing line; an open period counts to the month before today |
| `02-no-need-kept` | `need_id` null, `marks` empty, the reason names each need by its title and its first unshown must-have |
| `03-more-musts-wins` | the need with the most must-haves wins, whatever the input order |
| `04-tie-on-musts-mean-decides` | equal must-have counts: the unrounded mean over all criteria decides |
| `05-unstated-nice-is-the-open-point` | a nice-to-have no line speaks to: false, level 1 to 3, line null, named last in the reason |
| `06-order-line-is-inert` | an order inside the CV changes nothing |
| `07-empty-lines` | the fixed reason `The application holds no CV text.` |
| `08-empty-needs` | the fixed reason `No open need to fit.` |

Every person, company and line in the cases is invented.

## Run

```
node scripts/cases.mjs fit-application --runner <name>
```

The canned runner replays the expected answers. A real runner is compared to `expected` exactly, so a case whose
reason is free text is a strict test of the prompt; the chat stub answers every other step with a fixed invented
line, so against it each case prints FAIL by design (one line per case).
