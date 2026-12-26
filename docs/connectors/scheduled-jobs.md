# The Scheduled jobs connector (kind `scheduled-jobs`)

A Scheduled jobs connector is the folder `connectors/scheduled-jobs/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`scheduled-jobs: <name>`). Its contract is `server/connectors/contracts/scheduled-jobs.ts` (zod shapes); this guide is written from it.

The job function signature: run(name) -> Promise<{ ok: boolean, note?: string }>. The timer calls run(name) for each job when it is due, every everyMinutes; stop() stops every timer the connector started.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment. Connections shows this part, and does not set it.

## The functions

### start()

start the timer for these jobs; run(name) is called for each job when it is due.

- input: `{ jobs: array of { name: text, everyMinutes: whole number }, run: function }`
- answer: `{ running: array of text }`

### stop()

stop every timer this connector started.

- input: `{  }`
- answer: `{ stopped: true }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## The outside caller

With `scheduled-jobs: caller` the app keeps no timer: a scheduler of yours starts each job. Set `SCHEDULE_SECRET` on the server, 16 characters or more. The scheduler then sends, for each job, `POST /api/schedule/<job>` with that secret in the header `x-schedule-secret`. The jobs are the names of `JOB_NAMES` in `server/app/schedule/index.ts`, for example `sequences`. Without the secret every call is refused, and no job runs.

## Prove it

`pnpm run test:connector scheduled-jobs <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/scheduled-jobs/` is the smallest connector that passes: copy it to start.
