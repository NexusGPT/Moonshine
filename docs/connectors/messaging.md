# The Messaging connector (kind `messaging`)

A Messaging connector is the folder `connectors/messaging/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`messaging: <name>`). Its contract is `server/connectors/contracts/messaging.mjs` (zod shapes); this guide is written from it.

A messaging connector sends nothing for real until the person turns real sending on: by default send() answers state "dry-run". channels() lists the channels the connector sends on.

## The folder

- `index.mjs`: its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### send()

send one message; answers dry-run when real sending is off.

- input: `{ channel: text, to: text, text: text, account: text (optional) }`: account, the provider's id of the sender's own account (the `connection` row of the member) when the caller knows it
- answer: `{ id: text, state: "sent" or "dry-run" }`

### listThreads()

the conversations, newest first.

- input: `{ since: text (optional) }`
- answer: `{ threads: array of { id: text, with: text, channel: text, last: { … } } }`

### channels() (optional)

optional: the channels this connector sends on (email, a network's messages).

- input: `{  }`
- answer: `array of { id: text, label: text }`

### live() (optional)

optional: whether a send goes for real now (real sending is on); a connector without it sends dry runs only. The sequences job reads it once a run: with real sending off a dry run moves a person to the next step, with it on only a real send does.

- input: `{  }`
- answer: `{ live: true or false }`

### repliedSince() (optional)

optional: whether the person `to` wrote back on this channel since a time; `not-connected` when the connector has no key or no sign-in yet. Before a later step of a sequence the sequences job asks it, from the first real send to the person on: a reply stops the person; a connector without it, or a check that throws, holds the step.

- input: `{ channel: text, to: text, since: time as YYYY-MM-DDThh:mm, account: text (optional) }`
- answer: `{ replied: true or false }`

### connectedWith() (optional)

optional: whether the person `to` is a connection of the account on the network now (an invitation accepted), and whether an invitation of the account to them waits (invited); `not-connected` when the connector has no key or no sign-in yet. A step of a sequence that waits for an accepted invitation goes only once it answers true; a connector without it, or one that answers false, keeps the step waiting (asked once a day). Before an invitation goes for real, the sequences job asks it too: a person already connected gets no invitation (the step counts as done and accepted), one already invited gets none again (the step counts as sent).

- input: `{ to: text, account: text (optional) }`
- answer: `{ connected: true or false, invited: true or false (optional) }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.mjs`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-yet`: the person cannot get this yet (on a network: not a connection): the same send may work later
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`npm run test:connector -- messaging <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/messaging/` is the smallest connector that passes: copy it to start.
