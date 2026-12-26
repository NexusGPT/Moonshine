# The Company logos connector (kind `company-logos`)

A Company logos connector is the folder `connectors/company-logos/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`company-logos: <name>`). Its contract is `server/connectors/contracts/company-logos.ts` (zod shapes); this guide is written from it.

find() answers the picture of a company, or null; via says in words where it came from.

## The default

`site` asks each company's own web site for its icon, from your server, so that site sees a request from it. It is on from the first start, with no key. It reads public web sites only, and a company with no known site is not asked for.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### find()

the logo of one company (picture null when none is found); via: where it came from, in words.

- input: `{ company: text, site: text or null (optional) }`
- answer: `{ picture: { type: "png" or "svg" or "webp" or "jpg", base64: text } or null, via: text }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`pnpm run test:connector company-logos <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/company-logos/` is the smallest connector that passes: copy it to start.
