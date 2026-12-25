# The Connect window each connector draws

Every connector ships the window a person uses to connect it: its boxes, a Connect button, a sign-in, whatever the connector needs.

## Where it lives and how it is served

- The file: `connectors/<kind>/<name>/connect-window.js` (the fixtures: `server/connectors/fixtures/<kind>/connect-window.js`).
- The server serves it at `/connectors/<kind>/<name>/connect-window.js`, for the connector in use and for every other connector of the installation an administrator may pick.
- An administrator can open the window of a connector that is not in use. Its test runs beside the one in use, and the connector takes over only when the test passes.
- The Connections page loads it into the kit's pop-up frame (`public/app/_kit/connect-kit.js`): the page behind is darkened and blurred. The kit's second file, `connect-kit-answers.js`, holds what a window shows once the service has answered; a test of a window that uses `failed` or `connected` runs both files, in this order.

## What it is

An ES module whose default export is `mount(kit, ctx)`:

- `kit`: the building blocks of `public/app/_kit/connect-kit.js`, drawn for this window. A key-only connector's window is a few lines of them, and every window keeps one look.
  - `frame({ title, brand, onClose, wide })`: the pop-up. It adds the services to choose from (never a sample or "off": "Stop using it" goes back to those), a close button and "Stop using it" by itself. `wide: true` makes room for steps beside the boxes: put the steps in `frame.body` (`prepend`), and the boxes, the button and the result in `frame.side`. In a window that is not wide, `side` is the body.
  - `steps({ title, who, whoElse, list })`: what to do at the service, every step at once (see "Steps" below).
  - `keyBox({ label, last4, help, step })`: one key. A kept key shows only its last 4 characters.
  - `fields(list, { last4 })`: several boxes, for a service that needs an address, a user or a model as well. `missing()` names the first empty one, `typed()` says whether anything was typed, `values()` gives them by name. Once the service is set up, here or on the server, the boxes are empty: left so, what is set up is tested; one filled asks for all of them. `fresh: true` asks for new values only, whatever is set up. `beside: true` on a field draws it on the line of the box before it.
  - `step` on a box is the number of the step that fills it. The same round number stands before the step and before the box.
  - `pick(question, options, onPick)`: one question first, its answers as tiles with a logo (`{ label, logo }`, the logo as SVG paths; without one, the first letter). Use it when the answer decides which boxes to draw.
  - `pack(values)`: several values as the one key the server keeps sealed. The connector opens it with `unpack` of `connectors/_lib/packed-key.ts`.
  - `testButton(onTest)`: the main button. It reads Connect, then Try again beside Cancel after a failure. A window with steps or with `failed` has no Cancel: the × closes it.
  - `failed({ service, steps, boxes, marks, stillMissing })` and `connected(answer, { again, choice, hidden })`: what the service answered (see "What the test answered" below).
  - `stateLine(state, words)`: the state in words. `set("missing", words)` says what is still to be typed; `say(words, good)` writes your own words, green or red.
  - `good(text)`: what works now, with a tick. `action(text, onPress, leads)`: another button, black when it leads. `row(...els)`: buttons side by side.
  - `cost(text)`: one line above the button that says what a use of the service costs. A key is all a paid service needs: once it is connected, it may be used.
  - `help: { words, url }` on a box draws "Where do I find this?" under it. With `action`, the words and a button to that page stand above the box: for what a person has to do there first.
- `ctx.state`: the connector's state as the core knows it (`{ state, last4, account, reason }`), with what its last test found: `code`, `missing`, `read`, `mark`, `retryAfter`, `testAccount`, `hidden`; for a CRM also `leaves`, what goes once this one is copied (`former`, another CRM whose people leave; `sample`, the sample): `connected` says it above "Copy now"; `group` (`{ id, label }`), the only people of it that are copied now; and `copied: false` while nobody of it is in the lists. Give it to `failed(...).set` and the window opens on the same mark.
- `ctx.kept`: true when it is set up already, here or on the server, so it can be tested as it is.
- `ctx.brand`: the brand styles of the settings (`{ name, colour, accent }`).
- `ctx.call(path, body)`: the only way to reach the server. It calls `/api/v3/connections/<kind>/<name>/<path>`; the core forwards it to the connector's connect functions (`connect.test` and the others the connector defines). For a CRM with `groups()` (docs/connectors/crm.md) the core answers two calls itself: `groups` gives `{ groups: [{ id, label, people }], group }`, and `group` with `{ id }` keeps which one is copied, `null` for everybody.
- `ctx.done(answer)`: `{ result: "connected" }` ends the window, with `next: "copy"` when the person pressed "Copy now" (and `told: true` when the window said above it that the sample leaves: without it, the copy never deletes the sample), `{ result: "failed", reason }` leaves it open to try again, `{ result: "closed" }` says the person closed it.

The window may call only `/api/v3/connections/<kind>/<name>/*`. It names no other route: the contract test `window-calls` fails when it does.

What was typed stays in the boxes after a failure, and while the person looks at another service of the list. It is kept in the page's memory only, and closing the window forgets it. A window that asks a question first with `pick` keeps nothing for a visit.

## Steps

A service that takes more than one act to connect describes them as data. The window shows them all, numbered, beside the boxes they fill:

```js
const frame = kit.frame({ title: "Connect your CRM", wide: true, onClose: () => ctx.done({ result: "closed" }) });
const steps = kit.steps({
  title: "Connect your CRM",
  who: "For an administrator of the service",
  whoElse: "or someone who may make keys",
  list: [
    { acts: [{ open: "Open the service", url: "https://example.com" }, { go: ["Settings", "Keys"] }] },
    {
      section: "Permissions",
      acts: [{ press: "Add a permission" }, { copy: "contacts.read", permission: true }, { press: "Save" }]
    },
    { acts: [{ press: "Show" }] }
  ]
});
const key = kit.keyBox({ label: "Key", last4: ctx.state.last4, step: 3 });
frame.body.prepend(steps.el);
frame.side.append(key.el, test.el);
```

| Act | On screen | In the copied text |
|---|---|---|
| `{ open, url }` | a link, in a new tab | its words, then the address |
| `{ go: [...] }` | the names of the menus, chevrons between them | Go to ... |
| `{ press }` | a pointer before the label | Press "..." |
| `{ tick }` | a ticked square before the label | Tick "..." |
| `{ copy, label, permission }` | the text with a copy button, exactly as the service writes it | the text; a permission has a line of its own |
| `{ say }` | a few plain words | the same words |

- Write the names as the service writes them. The shape says the verb, so no sentence repeats it.
- `who` starts with "For a ...": it stands first, so a person sees at once whether to go on. `whoElse` and each step's `section` are in the copied text only.
- "Copy these steps" copies the title, who can do them, the steps, the permissions and the links. The text is made from this data alone: it never holds what was typed in a box.
- Where the browser refuses the clipboard, the text is selected and the window says "Copy it by hand".
- `mark(step, item)` marks a step red, and one of its permissions or named acts; `mark()` clears every mark. `read(permissions)` gives a green check to those the test could read. `stepOf(permission)` is the number of its step, `text()` the copied text.
- Beside steps, pressing Connect with an empty box marks that box and sends nothing: no sentence is needed.
- A member, who types no key, sees no step.

## What the test answered

A window with steps shows a failure where it is to be fixed, and stays open on the account it reached:

```js
const failed = kit.failed({
  service: "Invented CRM",
  steps,
  boxes: key,
  marks: {
    address: { box: "address", words: "This address is not one of theirs." },
    "run-as": { step: 5, item: "Run As", words: "Fill in Run As in step 5." }
  },
  stillMissing: "Invented CRM can take a few minutes to apply it."
});
const test = kit.testButton(async () => {
  const typed = key.value();
  const answer = await ctx.call("test", typed ? { key: typed } : {});
  if (answer.state === "connected") reached(answer);
  else failed.set(answer);
});
frame.body.prepend(steps.el);
frame.side.append(key.el, failed.el, test.el);
const whole = [...frame.body.children];
function reached(answer) {
  const panel = kit.connected(answer, { again: () => frame.body.replaceChildren(...whole) });
  frame.body.replaceChildren(panel.el);
  panel.focus();
}
failed.set(ctx.state);
if (ctx.state.state === "connected") reached(ctx.state);
```

`failed` reads the answer's `code`, `missing`, `read`, `retryAfter` and `mark`, never its `reason`. It draws one sentence and one icon above the button:

| The answer | What is marked | Sentence |
|---|---|---|
| `refused` | the box, its text selected | ... refused this key. |
| `refused` with `missing` | those permissions and their step; the ones in `read` get a check | Missing: the first in the order of the steps, and how many more |
| `unavailable` | nothing | ... did not answer. |
| `rate-limited` | nothing; with `retryAfter` the button counts down | ... asks to wait. |
| a `mark` the window declares in `marks` | its box (by name), or its step and one of its acts | its `words` |
| anything else | nothing | The test did not finish. |

- Red is something of the person's to fix. Amber is a wait: it marks nothing of theirs.
- A `mark` wins over the code. `saved-key` needs no declaration: the box is emptied, "The saved key cannot be read."
- A permission is found by its whole name, or by the part before a colon: "Contact: Title" marks the line "Contact: Read".
- `stillMissing` is for a service that takes a moment to give a permission. It is said in place of "Missing: ..." when what is missing was already missing at the test before. The mark stays.
- What was typed stays in the boxes.
- `failed.set(ctx.state)` draws the failure the window opens on. A state that is no failure draws nothing.

`connected` shows the service's logo, the account's name, "Test account" only when the answer has `testAccount: true`, and "Copy now", which has the focus. It says nothing the service did not say: no name when there is none, and no word that an account is the real one. Opened on a service in use, it also has "Use another key", which calls `again`. A member gets no button.

A passed test may name in `hidden` what the service keeps from the key. `connected` then shows a warning above "Copy now", which stays. Give it your words by name: what is lost, and what to do. A name with no words reads "... hides ... from this key." A member is not told.

```js
const hidden = { "Opt-out": "Invented CRM hides Opt-out, so nobody will show as opted out. Show it to this key, then copy again." };
kit.connected(answer, { again, hidden });
```

`choice` asks, above "Copy now", which people of the CRM to copy: everybody, chosen at first, or one group. Give it the words of your service and the two calls:

```js
const choice = {
  title: "People to copy",
  all: "Everybody",
  one: "One group",
  hint: "Pick a group if your people include client contacts.",
  pick: "Pick a group",
  reading: "Reading your groups",
  none: "Invented CRM has no group.",
  narrower: "People outside this group leave Moonshine, except those in a need or a conversation.",
  noAnswer: "Invented CRM did not answer.",
  permissionHint: "Add it to the key in Invented CRM, then try again.",
  read: () => ctx.call("groups", {}),
  save: id => ctx.call("group", { id })
};
```

- It opens on `answer.group`, the group in use. The groups are read only once "One group" is pressed, or when one is in use.
- "Copy now" keeps the choice first. With no group picked it marks the box and copies nothing. A group that is alone is picked by itself.
- A missing permission is named with its copy button and `permissionHint`; a service that is silent says `noAnswer`. Both have "Try again", and everybody can still be copied.
- `narrower` shows above the button when another group than the one in use is picked and people of this CRM are in the lists.

Such a window closes only from the panel's button or the ×. "Copy now" answers `{ result: "connected", next: "copy" }`: the page that opened the window starts the copy and shows how it goes. After the ×, the service stays connected and nothing is copied.

## Who runs its code

The window's code runs in the page of the person who installs the connector, with that person's session. Install only a connector whose window you have read.

## Proof

The contract tests of every kind check the window: `connect-window: missing` when the file is not there; `window-calls` when the window names another route. `pnpm run test:connector crm fixture` passes on the fixture's window, which is under 30 lines and uses the kit only.
