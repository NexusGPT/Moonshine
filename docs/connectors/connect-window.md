# The Connect window each connector draws

Every connector ships the window a person uses to connect it: a key box, a Test button, a sign-in, whatever the connector needs.

## Where it lives and how it is served

- The file: `connectors/<kind>/<name>/connect-window.js` (the fixtures: `server/connectors/fixtures/<kind>/connect-window.js`).
- The server serves it at `/connectors/<kind>/<name>/connect-window.js`.
- The Connections page loads it into the kit's pop-up frame (`public/app/_kit/connect-kit.js`): the page behind is darkened and blurred.

## What it is

An ES module whose default export is `mount(kit, ctx)`:

- `kit`: the building blocks of `public/app/_kit/connect-kit.js`: `frame()`, `keyBox()` (shows only the last 4 characters of a key), `testButton()`, `stateLine()`. A key-only connector's window is a few lines of them, and every window keeps one look.
- `ctx.state`: the connector's state as the core knows it (`{ state, last4 }`).
- `ctx.brand`: the brand styles of the settings (`{ name, colour, accent }`).
- `ctx.call(path, body)`: the only way to reach the server. It calls `/api/v3/connections/<kind>/<name>/<path>`; the core forwards it to the connector's connect functions (`connect.test` and the others the connector defines).
- `ctx.done(answer)`: the window answers once, with `{ result: "connected" }`, `{ result: "failed", reason }` or `{ result: "closed" }`.

The window may call only `/api/v3/connections/<kind>/<name>/*`. It names no other route: the contract test `window-calls` fails when it does.

## Who runs its code

The window's code runs in the page of the person who installs the connector, with that person's session. Install only a connector whose window you have read.

## Proof

The contract tests of every kind check the window: `connect-window: missing` when the file is not there; `window-calls` when the window names another route. `pnpm run test:connector -- crm fixture` passes on the fixture's window, which is under 30 lines and uses the kit only.
