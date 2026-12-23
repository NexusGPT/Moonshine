# The File reading connector (kind `file-reading`)

A File reading connector is the folder `connectors/file-reading/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`file-reading: <name>`). Its contract is `server/connectors/contracts/file-reading.ts` (zod shapes); this guide is written from it.

read() turns one file into text. The file comes as base64; the connector keeps nothing.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### read()

the text of one file; pages: the number of pages, or null when the type has none.

- input: `{ name: text, type: "pdf" or "docx" or "txt", base64: text }`
- answer: `{ text: text, pages: whole number or null }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`pnpm run test:connector file-reading <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/file-reading/` is the smallest connector that passes: copy it to start.
