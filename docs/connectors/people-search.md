# The People search connector (kind `people-search`)

A People search connector is the folder `connectors/people-search/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`people-search: <name>`). Its contract is `server/connectors/contracts/people-search.mjs` (zod shapes); this guide is written from it.

What a connector may keep of a raw record is the shape below and nothing else: never a gender, a birth date or an age (the test "private-part" fails when an answer carries one, and the strict shape refuses the field). search() takes the values of the seven sections of "Select manually" (ind, func, level, csize, ctype, loc, lang), as the kept page file public/app/ui/lists.js lists them; the test "section-values" sends the first value of each section and expects people back. cost() answers the cost of an action in the connector's own unit word; the screen shows that word.

## The folder

- `index.mjs`: its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### search()

people for the chosen values of the seven sections and the keywords; next: the next page number or null.

- input: `{ sections: { ind: array of text (optional), func: array of text (optional), level: array of text (optional), csize: array of text (optional), ctype: array of text (optional), loc: array of text (optional), lang: array of text (optional) }, keywords: text (optional), page: whole number (optional) }`
- answer: `{ people: array of { id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { … }, education: array of { … }, skills: array of text, languages: array of { … } }, total: whole number or null, next: whole number or null }`

### getProfile()

the full profile of one person found by search(); an unknown id throws ConnectorError not-found.

- input: `{ id: text }`
- answer: `{ id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { title: text, company: text or null, from: text or null, to: text or null }, education: array of { school: text, degree: text or null, field: text or null }, skills: array of text, languages: array of { name: text, level: text or null } }`

### cost() (optional)

optional: what one action costs, in the connector's own unit word (credits, calls).

- input: `{ action: "search" or "profile" or "similar" }`
- answer: `{ amount: number, unit: text }`

### similar() (optional)

optional: people similar to one profile.

- input: `{ id: text }`
- answer: `{ people: array of { id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { … }, education: array of { … }, skills: array of text, languages: array of { … } } }`

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.mjs`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## prism

`connectors/people-search/prism/` searches with the service Prism, which takes one plain-English sentence and answers profiles ranked against it.

- search() makes one sentence of the keywords and the values of the sections, and starts a fast search (it answers in the same request; up to 100 seconds). Only exact matches go to the service's own fields: Locations to `requirements.locations`, Industries to `preferences.industries`, and Seniority and Company headcount to `preferences.seniority` and `preferences.company_size` where a value is one of the service's own. It asks for one page of the core (100 people; `APP_PRISM_PAGE_SIZE` sets 1 to 100) and never for e-mails. The next page asks the service for more results of the search before.
- getProfile() is the service's refresh: it uses credits. similar() takes an id this connector found (`per_` and 24 hex characters); any other id is refused with no call. There is no cost(): the rate per person is in the account's agreement with the service.
- The paid switch: `APP_PRISM_LIVE=1` lets search(), getProfile() and similar() call the service; any other value calls nothing and answers not-connected. The Connect window's test reads the balance, which uses no credits.
- The key: typed on Connections, else the file named by `APP_PRISM_KEY_FILE` (default `~/.app-secrets/prism.key`), else `APP_PRISM_API_KEY`. `APP_PRISM_BASE` sets the address (tests point it at a stand-in).
- A person keeps the contract's fields only: the picture, the e-mail, the match score and reason, the intent band and the feedback are dropped.

## Prove it

`npm run test:connector -- people-search <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/people-search/` is the smallest connector that passes: copy it to start.
