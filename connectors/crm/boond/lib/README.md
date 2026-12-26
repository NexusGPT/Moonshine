# The real CRM adapter

Five functions on the firm's CRM tool. It has the same functions as the sample adapter (`connectors/crm/sample/lib`), and a harness for the same contract test (`tests/harness-real.ts`). Every row it returns has `sample: false`. It stores nothing in the database.

## How it is chosen

An installation uses this CRM as it does any other: `crm: boond` in the settings file, or a pick on Connections. The connector is `../index.ts`. It reads through `connector/reads.ts` and `v3/`, waits as not connected until `CRM_TOOL_ID`, `CRM_CREDENTIAL_ID` and a key are there, and changes the CRM only with `CRM_WRITES=1`.

`CRM_MODE=real` is an older way that is still read: the server then reads the CRM through this tool, whatever connector is chosen. Leave it unset.

## The adapter

No screen calls this adapter today: only its tests do. The rest of this page is about it.

- `createCrmAdapter({ execute, now, writes, units, findNeed })`, from `index.ts`.
  - `execute(action, input)` runs one action of the CRM tool and resolves to the tool's `result` (JSON:API: `{ meta: { totals: { rows } }, data, included }`). If `execute` is missing, every function answers `unavailable` and makes no call.
  - `writes: true` is needed before `createAction` or `deleteAction` can run. Without it, `writeInterviewRecord` and `undoRecord` answer `unavailable` and make no call.
- `createCrmPort({ db })` of `select.ts` makes it for the tests, from three settings:
  - `CRM_MODE`: `sample` is the default. `real` selects this adapter.
  - `CRM_WRITES`: `1` turns writes on.
  - `CRM_UNITS`: optional JSON, for example `{"<unit>": {"perimeterPoles": <id>}}`.
- The server wires the tool once with `wireCrmExecute(fn)`. Until then, real mode boots and answers `unavailable`.
- `decodeCrmRecordId` reads both record id forms. Its output is `{ id, at }`.

## Limits on every call

- Each search asks for one page, of at most 50 rows (`MAX_ROWS`). `call.ts` enforces this whatever the caller passes.
- An answer with an `errors` list, or with no `data`, gives a `CrmAdapterError`, never part of a row:
  - status 404 gives `not-found`; a get answers null instead;
  - 401, 403 or 5xx gives `unavailable`;
  - 409 or 422 gives `refused`;
  - anything else gives `internal`.
- A row that breaks the contract schema gives `internal`.
- Log lines name the action and a status or a code from a fixed list. They never hold an input, an answer body or an error text.

## Record ids

| Thing | Form | Why |
|---|---|---|
| Person | `candidate:<CRM id>` or `resource:<CRM id>` | CRM numbers resources and candidates separately, so `7` can be both. The kind keeps them apart. |
| Interview record | `bra1.` + base64url of `{ a: action id, p: person key, at: recordedAt }` | The pipeline undo reads `{ id: p, at }` from it. The adapter's undo re-reads the action from CRM and trusts nothing else in the id. |
| A Moonshine id (no prefix) | not a CRM id | `getRecord` answers null and `writeInterviewRecord` answers `not-found`, with no call. |

## Mapping

| Function | CRM action and input | Contract field ← CRM value |
|---|---|---|
| `listBench({ unit })` | `searchResources { resourceStates: 1 (Bench), page: 1, maxResults: 50 }`, plus the unit's perimeter from `units` (for example `perimeterPoles`). Without a perimeter, rows are kept when their pole name (else agency name) equals the unit. | id ← `resource:` + `data[].id` · name ← `attributes.firstName` + `" "` + `attributes.lastName` · unit ← the unit asked (else the pole or agency name from `included`) · benchEnd ← `attributes.realAvailability`, else `attributes.availability`, when it starts with `YYYY-MM-DD`, else null · lastInterview ← null · sample ← false. Order: soonest bench end first. |
| `listPastCandidates({ text })` | `searchCandidates { keywords: text, keywordsType: "fullName", returnMoreData: "previousAction", sort: "updateDate", order: "desc", page: 1, maxResults: 50 }`. An empty text sends no keywords: the 50 candidates updated last. | id ← `candidate:` + id · name as above · unit ← pole name, else agency name, from `included` · benchEnd ← null · lastInterview ← day of `attributes.previousAction.startDate` when its `typeOf` is 12, 40 or 45 (1st, 2nd or 3rd Interview), else null. Order: latest interview first. |
| `getRecord(personId)` | `getCandidate { id }` or `getResource { id }`, then `getCandidateActions { id }` or `getResourceActions { id }` | Person fields as above · interviewNotes ← `text` of the latest action of an interview type · recordedAt ← its `startDate` as ISO UTC · lastInterview ← that day. No interview action: notes and recordedAt are null. |
| `writeInterviewRecord({ personId, needId, notes })` | `findNeed(needId)` (reads Moonshine, injected), then `getCandidate` or `getResource` (the person must exist), then `createAction { data: { type: "action", attributes: { typeOf, startDate: now to the second, text: notes }, relationships: { dependsOn: { data: { id, type: "candidate" or "resource" } } } } }` | recordId ← built from `data.id` of the answer · recordedAt ← the `startDate` sent · sample ← false. typeOf: candidate 12 (1st Interview), resource 4 (Note). |
| `undoRecord(recordId)` | `getAction { id }` (the action must depend on the person), then the person's actions (it must be the latest interview), then `deleteAction { id }` | Not-found when it is gone or replaced · refused after `CRM_UNDO_MINUTES` (5) of the action's `startDate` as CRM holds it · otherwise `{ ok: true }`. |

## The not-set-up message

When the firm's tool client says a setting is missing, it throws `unavailable` with a message that starts "The firm's CRM tool is not set up" or "The firm's Nexus is not set up". That message names variables only, so `call.ts` passes it on as it is, cut to 300 characters. The v3 routes show it as the `reason`, so a screen can say which setting is missing. Any other failure keeps the fixed words.

## Search by name only

`listPastCandidates` sends `text` as a FULL NAME (`keywordsType: "fullName"`). It is meant for a name. Live, 4 Dec 17:13, a job phrase as `text` gave 0 rows, as expected. A search by job or skill words is the v3 read `people` (`v3/people.ts`), which sends `q` as CRM `keywords` with no name filter.

## Assumptions: what each one rests on and what would confirm it

| # | Assumption | Confirmed by |
|---|---|---|
| A1 | The unit is the CRM **pole**, else the **agency**, named in `included` with `attributes.name`. **Live, 4 Dec 17:13:** the Bench read (23 rows) included only `resource` and `agency` rows, 1 agency name, no pole; `pole` was null on 50 of 50 needs too. So in this CRM the unit comes from the agency, and every bench row carries the same one: a unit filter by name gives the whole bench or nothing. | Which CRM value (an agency, a business-unit perimeter id) separates the firm's units. Then set `CRM_UNITS`. |
| A2 | benchEnd is `realAvailability` or `availability`, as a date. **Confirmed live, 4 Dec 17:13:** both hold a date on 23 of 23 bench rows. | Confirmed. |
| A3 | `returnMoreData: "previousAction"` adds `attributes.previousAction` with `typeOf` and `startDate`. This field is not in the shape. | One `searchCandidates` answer with that parameter. |
| A4 | An action has `attributes.typeOf`, `startDate` and `text`, and `relationships.dependsOn`. Same for `createAction` input and output. There is no action shape file. | One `getCandidateActions` answer and the `getActionsDefault` answer. |
| A5 | CRM keeps the `startDate` we send, to the second, so `getRecord().recordedAt` equals the write's `recordedAt`. | A write on a test person, then a read. |
| A6 | A resource interview is written as type 4 "Note". The resource action list has no interview type. | The installation says which resource action type means an interview. |
| A7 | **Corrected by the live read, 4 Dec 17:13:** for an id that does not exist, the Nexus route answers an ERROR, not a `result` with errors (code EXTERNAL_TOOL_EXECUTION_FAILED, "Tool endpoint responded with HTTP 404"). The firm's tool client throws that as code `not-found`, and a 401 or 403 of the tool endpoint as `refused`. `call.ts` maps `not-found` to the adapter's `not-found` (a get answers null), and `refused` and every other failure to `unavailable` with the fixed words. A `result` with `errors[0].status: "404"` is still read as not-found. | Confirmed for the error form; the fake tool throws it by default (`state.notFoundAs`). |
| A8 | "Past candidates" are every candidate matched by name, with no state filter. | Owner choice: filter on the candidate states 1st, 2nd or 3rd Interview, On Project, and others? |
| A9 | The adapter does not create a CRM candidate for a person CRM does not hold (only `createAction` is allowed). |

## Tests

- Contract tests: `pnpm run test:connector crm boond`.
- Tests of this adapter only: `node --test connectors/crm/boond/lib/tests/real.test.ts`.
- Fixtures are in `tests/fake-crm.ts`. Every name, unit and date in them is invented.
