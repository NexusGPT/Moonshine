# The Sign-in connector (kind `sign-in`)

A Sign-in connector is the folder `connectors/sign-in/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`sign-in: <name>`). Its contract is `server/connectors/contracts/sign-in.ts` (zod shapes); this guide is written from it.

start() says how a person signs in (the app's own form, or a redirect); signIn() checks an e-mail and a password; personOf() answers the person of a session.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### start()

how a person signs in: the app's own form, or a redirect to an outside sign-in page.

- input: `{ returnTo: text }`
- answer: `{ kind: "form" } | { kind: "redirect", url: text }`

### signIn()

check an e-mail and a password; answers the person and a session, or ok false with a reason.

- input: `{ email: text, password: text }`
- answer: `{ ok: true, person: { id: text, email: text, name: text }, session: text } | { ok: false, reason: text }`

### personOf()

the person of a session, or null.

- input: `{ session: text }`
- answer: `{ id: text, email: text, name: text } or null`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## The Nexus sign-in

`sign-in: nexus` is for a copy hosted on Nexus, where the platform signs people in before a request reaches the app and says in headers who they are. The app believes those headers only when `MOONSHINE_BEHIND_NEXUS_EDGE=1` is set on the server; without it nobody is signed in. Set it only when every request comes through Nexus: anyone who can reach the app another way could write those headers and sign in as someone else. `APP_PUBLIC_URL` is the address people are sent to.

## Prove it

`pnpm run test:connector sign-in <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/sign-in/` is the smallest connector that passes: copy it to start.
