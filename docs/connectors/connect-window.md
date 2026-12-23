# The Connect window each connector draws

Every connector ships the window a person uses to connect it: its boxes, a Connect button, a sign-in, whatever the connector needs.

## Where it lives and how it is served

- The file: `connectors/<kind>/<name>/connect-window.js` (the fixtures: `server/connectors/fixtures/<kind>/connect-window.js`).
- The server serves it at `/connectors/<kind>/<name>/connect-window.js`, for the connector in use and for every other connector of the installation an administrator may pick.
- An administrator can open the window of a connector that is not in use. Its test runs beside the one in use, and the connector takes over only when the test passes.
- The Connections page loads it into the kit's pop-up frame (`public/app/_kit/connect-kit.js`): the page behind is darkened and blurred.

## What it is

An ES module whose default export is `mount(kit, ctx)`:

- `kit`: the building blocks of `public/app/_kit/connect-kit.js`, drawn for this window. A key-only connector's window is a few lines of them, and every window keeps one look.
  - `frame({ title, brand, onClose })`: the pop-up. It adds the services to choose from (never a sample or "off": "Stop using it" goes back to those), a close button and "Stop using it" by itself.
  - `keyBox({ label, last4, help })`: one key. A kept key shows only its last 4 characters.
  - `fields(list, { last4 })`: several boxes, for a service that needs an address, a user or a model as well. `missing()` names the first empty one, `typed()` says whether anything was typed, `values()` gives them by name. Once the service is set up, here or on the server, the boxes are empty: left so, what is set up is tested; one filled asks for all of them. `fresh: true` asks for new values only, whatever is set up. `beside: true` on a field draws it on the line of the box before it.
  - `pick(question, options, onPick)`: one question first, its answers as tiles with a logo (`{ label, logo }`, the logo as SVG paths). Use it when the answer decides which boxes to draw.
  - `pack(values)`: several values as the one key the server keeps sealed. The connector opens it with `unpack` of `connectors/_lib/packed-key.ts`.
  - `testButton(onTest)`: the main button. It reads Connect, then Try again beside Cancel after a failure.
  - `stateLine(state, words)`: the state in words. `set("missing", words)` says what is still to be typed; `say(words, good)` writes your own words, green or red.
  - `good(text)`: what works now, with a tick. `action(text, onPress, leads)`: another button, black when it leads. `row(...els)`: buttons side by side.
  - `cost(text)`: one line above the button that says what a use of the service costs. A key is all a paid service needs: once it is connected, it may be used.
  - `help: { words, url }` on a box draws "Where do I find this?" under it. With `action`, the words and a button to that page stand above the box: for what a person has to do there first.
- `ctx.state`: the connector's state as the core knows it (`{ state, last4, account, reason }`).
- `ctx.kept`: true when it is set up already, here or on the server, so it can be tested as it is.
- `ctx.brand`: the brand styles of the settings (`{ name, colour, accent }`).
- `ctx.call(path, body)`: the only way to reach the server. It calls `/api/v3/connections/<kind>/<name>/<path>`; the core forwards it to the connector's connect functions (`connect.test` and the others the connector defines).
- `ctx.done(answer)`: `{ result: "connected" }` ends the window, `{ result: "failed", reason }` leaves it open to try again, `{ result: "closed" }` says the person closed it.

The window may call only `/api/v3/connections/<kind>/<name>/*`. It names no other route: the contract test `window-calls` fails when it does.

## Who runs its code

The window's code runs in the page of the person who installs the connector, with that person's session. Install only a connector whose window you have read.

## Proof

The contract tests of every kind check the window: `connect-window: missing` when the file is not there; `window-calls` when the window names another route. `pnpm run test:connector crm fixture` passes on the fixture's window, which is under 30 lines and uses the kit only.
