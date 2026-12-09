# The CRM connector (kind `crm`)

A CRM connector is the folder `connectors/crm/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`crm: <name>`). Its contract is `server/connectors/contracts/crm.mjs` (zod shapes); this guide is written from it.

The core reaches the CRM only through this contract. A CRM that offers saved views answers views(); the People page then offers them. Every record a CRM connector answers is the shape below: a field the contract does not name is a wrong shape.

## The folder

- `index.mjs`: its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## Keys, address, recorded replies

- `create()` is handed `key`: the key typed on Connections (it wins), else the environment's `MOONSHINE_KEY_CRM_<NAME>` (upper case, every other sign `_`), else null. A key accepted by `connect.test({ key })` reaches every function below at once (the server calls `create()` again with it) and after a restart (docs/guides/write-a-connector.md).
- The CRM's address and any other value that is not a secret: `connector_settings.crm.<name>` of the settings file, handed to `create()` as `own`.
- With no key (or no address), the connector answers from recorded replies in its folder and calls nothing; set `connect.needsKey: false` so the card does not wait for a key. Example: `connectors/crm/folio/` (an invented HTTP CRM, its replies in `recorded/replies.json`, its tests in `folio.test.mjs`).

## The functions

Words of the shapes: `day` is text `YYYY-MM-DD`; `time` is text that starts `YYYY-MM-DDThh:mm`; `cursor` is non-empty text the connector chooses (the CRM's own page cursor will do): the core passes it back as `after` for the next page, and `null` says there is no next page. A record has exactly the fields shown: drop every other field of the CRM.

### listNeeds()

the needs of the CRM, a page at a time (after: the next of the page before).

- input: `{ state: "open" or "all" (optional), after: text (optional) }`
- answer: `{ items: array of { id: text, title: text, client: { id: text, name: text } or null, state: "open" or "won" or "lost" or "closed", openedOn: day or null, owner: text or null, description: text or null }, next: cursor or null }`

### getNeed()

one need by its id; an unknown id throws ConnectorError not-found.

- input: `{ id: text }`
- answer: `{ id: text, title: text, client: { id: text, name: text } or null, state: "open" or "won" or "lost" or "closed", openedOn: day or null, owner: text or null, description: text or null }`

### listPeople()

the people of the CRM, a page at a time; query filters by name.

- input: `{ query: text (optional), after: text (optional) }`
- answer: `{ items: array of { id: text, name: text, headline: text or null, email: text or null, location: text or null, skills: array of text, positions: array of { title: text, company: text or null, from: day or null, to: day or null }, history: array of { at: time, kind: text, text: text } }, next: cursor or null }`

### getPerson()

one person by id, with the history of the CRM; an unknown id throws ConnectorError not-found.

- input: `{ id: text }`
- answer: `{ id: text, name: text, headline: text or null, email: text or null, location: text or null, skills: array of text, positions: array of { title: text, company: text or null, from: day or null, to: day or null }, history: array of { at: time, kind: text, text: text } }`

### listClients()

the clients of the CRM; own: the client is the agency's own.

- input: `{ after: text (optional) }`
- answer: `{ items: array of { id: text, name: text, site: text or null, own: true or false }, next: cursor or null }`

### views() (optional)

optional: the saved views of the CRM the People page may offer.

- input: `{  }`
- answer: `array of { id: text, label: text }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.mjs`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`npm run test:connector -- crm <name>` prints one line per test, then `all pass` and the settings line to set. It loads the connector with an empty environment and no key: it runs on the recorded replies, whatever the shell holds. `node scripts/check-invented.mjs connectors/crm/<name>` checks that every name in the folder's JSON files is in `sample/invented-names.json`. The fixture `server/connectors/fixtures/crm/` is the smallest connector that passes: copy it to start.
