# Write a connector

A connector is a folder `connectors/<kind>/<name>/`. The settings file picks one connector per kind. The core never calls an outside service itself: it calls the kind's contract, and your connector answers it.

## The kinds

`crm`, `people-search`, `messaging`, `file-reading`, `typing-suggestions`, `company-logos`, `sign-in`, `scheduled-jobs`, `ai-steps`, `email`.

For each kind:

- the contract: `server/connectors/contracts/<kind>.ts` (the functions and the exact shape of each answer);
- the guide: `docs/connectors/<kind>.md`, for example [docs/connectors/crm.md](../connectors/crm.md);
- the contract tests: `server/connectors/contract-tests/<kind>.test.ts`;
- an invented example that passes them: `server/connectors/fixtures/<kind>/`.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label`, `connect.test({ key })` and the functions of the contract.
- `connect-window.js`: the Connect window of the Connections screen, drawn by your connector ([docs/connectors/connect-window.md](../connectors/connect-window.md)).
- A key is never in the folder. It comes from the environment or from the Connections screen.
- Recorded replies (for a connector that calls an outside service): files in your folder, written by hand in the service's own shape, that the connector answers from when it has no key. Two examples to copy: `connectors/crm/sample/` (invented files, no outside service) and `connectors/crm/folio/` (an invented HTTP API with its recorded replies in `recorded/replies.json`).

## Where a connector gets its key and its address

- `create({ settings, own, env, db, key, typedKey })` is called at start, and again when a new key is typed (below). `settings` is the whole settings file (null in the contract tests); `own` is your connector's own settings, `connector_settings.<kind>.<name>` of the settings file, or `{}`.
- Your own settings (the address of the service, a page size): in the settings file, under your kind and name. No secret goes there: a name like `key`, `token`, `secret` or `password` is refused by the settings check.

  ```yaml
  connector_settings:
    crm:
      folio:
        address: https://folio.example.test
  ```

- `key`: the key to use. A key typed on the Connections screen wins; else the environment's `MOONSHINE_KEY_<KIND>_<NAME>` (upper case, every other sign `_`; for `crm/folio`: `MOONSHINE_KEY_CRM_FOLIO`); else null. `env` holds the same: when a key is typed, `env.MOONSHINE_KEY_<KIND>_<NAME>` is that key, so a connector that reads its key from `env` gets it too. `typedKey()` answers the typed key, or is null.
- A key typed in the Connect window and accepted by `connect.test({ key })` is kept sealed on the server, shown on the screen by its last 4 characters only, and never sent back to a browser. The server then calls your `create()` again with it, at once: every function of the contract (`listPeople`, ...) uses it from the next call, with no restart, and again after a restart.
- An environment variable of your own (Folio: `MOONSHINE_FOLIO_URL`) still works; prefer `own` for a value that is not a secret.
- `connect.needsKey`: the row of Connections says "Waiting for its key" when the window draws a key box and there is no key. Set `connect: { needsKey: false, ... }` when the connector does its real work without one. Set `connect: { needsKey: true, ... }` when it needs a key and its window has no key box (a folder copied from `connectors/crm/sample/`): the row then says "Waiting for its key", its window gets a key box from the kit, and the key typed there reaches the connector. A plain `true` says that a key is needed, not that it is missing: once a key is there, the connector counts as ready. A connector that answers recorded replies without a key, that needs more than a key (an address, an id set on the server), or that also reads a key of its own (a setting of the server it names), sets `needsKey` to a function that answers true while something is missing, with no outside call: the row then never says "Connected" over invented replies, nor waits for a key the server already gives it.
- While a connector waits, a running server refuses each call of its contract with `not-connected`, whoever asks (`server/connectors/gate.ts`). It does the same for a connector with `sample: true` when the installation does not hold the sample agency, and for a key typed on Connections that does not open on this server: the environment's key never takes its place. `connect` is not refused. The contract tests are not affected: they load your connector alone, with no settings and no database, and it answers its recorded replies.
- `connect.test()` with no key, while the connector waits: answer `failed` with a `reason` that names what is missing, and call nothing. When a key alone would not be enough, the Connect window shows that sentence instead of asking for the key.
- `off: true`: the connector does nothing (the `off` e-mail and typing-suggestions connectors). Its row on Connections says "Off", never "Connected".
- `sample: true`: the connector is a stand-in (invented data, nothing sent, no AI). On an installation that holds the sample agency, a tag in the top bar of every screen says which parts are not real, and its row on Connections says "Sample data", never "Connected". On one that works on its own data there is no tag, and its row says "Not connected", without the connector's label.
- `logo`: its logo as an SVG shape, `{ box, paths: [[colour, shape]] }`, drawn on its row and in the list of services. Without one, the list draws the first letter of its label.
- `preferred`: the reasons this service is the one to start with, one short sentence each, true and checkable. It is then listed first with the word "Preferred", its window opens where nothing real is in use yet, and that window shows the reasons. The others stay one press away. At most one connector of a kind has it.
- `alsoConnects`: other kinds this service's key serves too, for example `["messaging"]`. Connecting it connects the connector of the same name there, where no other service is in use.
- `example: true`: the connector shows how one is written; Connections lists it after the services a firm may really use.
- `noAccount: true`: the connector reaches no outside account (the sample people search, the dry run), so a person has none of their own to connect: its row says the connector's state, and never asks the person to connect an account.

## With no key, no outside call

A connector loaded with no settings of its own and no key answers every function of its contract from its recorded replies, and calls nothing. The contract tests load it with an empty environment and no key: a key or an address in the shell never makes them call the live service. A live call needs every value it uses (key and address); with one missing, the connector answers from the recorded replies, or `connect.test` answers `failed` with the value that is missing.

## A CRM connector in five steps

1. Make the folder and copy the invented example into it:

   ```bash
   mkdir -p connectors/crm/my-crm
   cp server/connectors/fixtures/crm/index.mjs server/connectors/fixtures/crm/connect-window.js connectors/crm/my-crm/
   ```

2. In `connectors/crm/my-crm/index.mjs`, change the import of `ConnectorError` to `../../../server/connectors/errors.ts`.
3. Replace the invented lists with calls to your CRM: `listNeeds`, `getNeed`, `listPeople`, `getPerson`, `listClients`, and `views` if your CRM has saved views. Set `label` to the words the screens show. Turn your CRM's fields into the contract's: a day is `YYYY-MM-DD`, a time `YYYY-MM-DDThh:mm`, a field the contract does not name is dropped ([docs/connectors/crm.md](../connectors/crm.md) has every shape). Your CRM's page cursor is the answer's `next` and comes back as `after`. For the recorded replies, put each reply in a file of your folder keyed by its request, and answer from it when there is no key (`connectors/crm/folio/index.ts`, function `get`).
4. Run the contract tests until they pass:

   ```bash
   pnpm run test:connector crm my-crm
   ```

   Each test prints `pass` or `FAIL` with the function and the shape it expected. Green ends with `all pass` and the line to set.
5. In `moonshine.settings.yaml`, under `connectors:`, set `crm: my-crm`. Check the file with `node server/settings/check.ts` (it prints `settings: ok`), then restart.

   To try it on another settings file, name the file in `MOONSHINE_SETTINGS` (absolute, or from the repository's root): `MOONSHINE_SETTINGS=/path/settings-mine.yaml node server/settings/check.ts`. `MOONSHINE_SETTINGS=/path/settings-mine.yaml node server/server.ts --check` loads the connectors, prints `connector crm/my-crm loaded: <label>` and one such line for each other kind, and stops; the plain start prints the same lines. On a started server, `GET /connectors/crm/my-crm/connect-window.js` answers 200 when the settings chose `my-crm`, or when its folder is in `connectors/crm/`.

Then, in the app: sign in as the administrator, open Setup › Connections, press Connect on "Your CRM", type the key in the window that opens and press Connect. When the row says Connected, press "Copy now" under it: it shows how many people were read so far, then a green check once everything was read. The History beside it holds the time of the copy and, per object (people, clients, needs), how many lines were read, written and failed. People then lists your CRM's people. What the copy writes and when it marks a line removed: [docs/connectors/crm.md, "The copy"](../connectors/crm.md#the-copy).

You changed no file outside your folder and the settings file.

## Your own tests

One file beside the connector, for example `connectors/crm/my-crm/my-crm.test.ts`, run with `node --test connectors/crm/my-crm/my-crm.test.ts` (name the file: `node --test` on a folder does not find the tests on every Node). Export a `createX({ key, base, fetch, ... })` beside the default `create` so a test passes a `fetch` that throws: the test then proves no call leaves. `server/connectors/protected.ts` `protectedPaths(answer)` lists any gender, birth date or age in an answer.

## Rules

- A product's name stays inside its connector folder. The core and the screens say "CRM".
- A failure throws `ConnectorError` with the words of `server/connectors/errors.ts`. The screens never show a raw message of a connector.
- Test data in your folder is invented, and says so in its first lines. Every person and company name in its JSON files is one of `sample/invented-names.json` (add plainly made-up names there). `node scripts/check-invented.ts connectors/<kind>/<name>` checks it: it reads the fields `name`, `firstName`, `lastName`, `company`, `employer`, `client`, `organisation`, `organization` at any depth, so give your recorded replies those field names where the service has them, or the check reads nothing.
- No answer carries a person's gender, birth date or age; the contract test `private-part` checks it.
