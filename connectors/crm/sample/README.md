# The sample CRM (connectors/crm/sample/)

A CRM connector (docs/connectors/crm.md) over invented files. It needs no key, makes no outside call and writes no file: it is the CRM a new install starts with, and the one the journeys run on.

Choose it in `moonshine.settings.yaml`, under `connectors:`:

```yaml
crm: sample
```

## What it reads

| File | What it holds |
|---|---|
| `sample/roster.json` (the repository's) | the 10 invented people: id, name, headline, e-mail, place |
| `data/people.json` | the CRM's part of each of them: consultant or candidate, the day a consultant is free, skills, jobs |
| `data/clients.json` | the clients, each with its contacts (role mailboxes) and its requests (the needs) |
| `data/positionings.json` | a person put forward on a need: proposed, interview, placed or refused |
| `data/actions.json` | calls, mails, meetings and notes about a person |

Every name, company, e-mail and text is invented (`node scripts/check-invented.mjs connectors/crm/sample`). No file has a gender, a birth date, an age or a picture.

## What it answers

- The five functions of the contract: `listNeeds`, `getNeed`, `listPeople` (query: every word of the name, case and accents ignored), `getPerson` (the history: positionings and actions, newest first), `listClients`. Pages of 50, `next` is the cursor of the next page.
- `views()`: Consultants, On the bench, Free within 60 days, In a need, Not contacted (owner's answer on question 28). `viewPeople({ id })` answers the people of one view on the day of the call (the rules are at the top of `views.mjs`).
- `writeInterviewRecord({ personId, needId, notes })`: an interview record kept in memory until the server stops; `getPerson` shows it first. `undoRecord(recordId)` takes it back within 5 minutes.
- `connect.test()`: `connected` when the files read, else `failed` with the file that did not.

`lib/` is the older sample adapter on the database (`crm_record`); another connector still imports it, and this connector does not use it.

## Test it

```sh
pnpm run test:connector -- crm sample          # the kind's contract tests: ends with "all pass"
node --test connectors/crm/sample/sample.test.mjs
node scripts/check-invented.mjs connectors/crm/sample
```

No database and no network are needed.
