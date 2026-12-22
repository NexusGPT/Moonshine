# The Typing suggestions connector (kind `typing-suggestions`)

A Typing suggestions connector is the folder `connectors/typing-suggestions/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`typing-suggestions: <name>`). Its contract is `server/connectors/contracts/typing-suggestions.ts` (zod shapes); this guide is written from it.

suggest() answers up to ten words for the text typed in a field.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### suggest()

up to ten suggestions for the text typed in a field.

- input: `{ field: text, text: text }`
- answer: `{ suggestions: array of text }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`pnpm run test:connector typing-suggestions <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/typing-suggestions/` is the smallest connector that passes: copy it to start.
