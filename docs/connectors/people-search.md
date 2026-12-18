# The People search connector (kind `people-search`)

A People search connector is the folder `connectors/people-search/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`people-search: <name>`). Its contract is `server/connectors/contracts/people-search.mjs` (zod shapes); this guide is written from it.

What a connector may keep of a raw record is the shape below and nothing else: never a gender, a birth date or an age (the test "private-part" fails when an answer carries one, and the strict shape refuses the field). search() takes the values of the seven sections of "Select manually" (ind, func, level, csize, ctype, loc, lang), as the kept page file public/app/ui/lists.js lists them; the test "section-values" sends the first value of each section and expects people back. cost() answers the cost of an action in the connector's own unit word; the screen shows that word. searchCriteria(), optional, takes a need's criteria themselves, for a connector that searches better from them than from the seven sections.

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

### searchCriteria() (optional)

optional: people for a need's criteria themselves, by page, as search() answers them; notSearched: the criteria the connector could not use, with why; filtered: the rows of this page its own checks left out; leftOutBy: of these, the people each check left out, as not met (the profile says otherwise) and not shown (the profile does not say), in the recruiter's words (a person who missed two checks counts on both).

- input: `{ criteria: { titles: array of text, skills: array of text, locations: array of text, companies: array of text, languages: array of text, industries: array of text, keywords: array of text, yearsMin: whole number or null, fields: { <field id>: { inc: array of text, exc: array of text, range: [number or null, number or null] or null, when: text (optional), employer: { concept: text } (optional), groups: array of array of text (optional) } } (optional) }, page: whole number (optional) }`
- answer: `{ people: array of { … }, total: whole number or null, next: whole number or null, notSearched: array of { id: text, label: text, values: array of text (optional), reason: text } (optional), filtered: whole number (optional), leftOutBy: array of { label: text, notMet: whole number, notShown: whole number } (optional) }`

The criteria are the ones the search route cleans (criteriaOf of `server/app/routes/v3/people-search.mjs`). A connector that has searchCriteria() is asked through it for a need's search and for a run (`server/app/found/people-connector.mjs` searchPageOf); a connector without it is asked through search() with the seven sections and one keyword text made of the criteria, as always. The screens show notSearched as "Not used by this search", filtered in the run's counts and leftOutBy one line a check in its Details, and say why a run that kept nobody did, whichever connector answered them. The contract test runs it when the connector has it.

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.mjs`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `busy`: the outside service is busy: the same call may work in a moment
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

A run (`server/app/routes/v3/people-run.mjs`) reads pages until next is null, its max, or its budget of calls that keep nobody new: a page with nobody is not the end. `busy` is a wait, not a failure: the run stays running (`waiting` and `retryAt` in its answer) and no page is asked again before `retryAt` (the error's `retryAfter` seconds when the connector sets it); the 10th `busy` answer in a row (`RUN_WAITS`) fails the run in plain words. Throw `busy` only when nothing was started or charged.

## prism

`connectors/people-search/prism/` searches with the service Prism, which takes one plain-English sentence and answers profiles ranked against it.

- search() makes one sentence of the keywords and the values of the sections, and starts a fast search (it answers in the same request; up to 100 seconds). Locations go to `requirements.locations`, Industries to `preferences.industries`, Seniority to `preferences.seniority` where a value is one of the service's own, and every Company headcount to `preferences.company_size`, as the service's bucket that holds its smallest size. A place of LinkedIn's list is sent as the words a profile's place holds: "Antwerp Area, Belgium" as Antwerp. It asks for 25 people a page (the service's default; `APP_PRISM_PAGE_SIZE` sets 1 to 100) and never for e-mails. The next page asks the service for more results of the search before. A search of the chain still running, too many searches running on the account and too many requests are `busy`, with the service's Retry-After: a run waits and asks again.
- searchCriteria() sends a need's criteria as the service's own filters, each with the meaning the recruiter set. Requirements (every person returned is checked against each; a profile that does not show one leaves the person out, the service's default): Locations; Job titles, with their timing (current or any; past is any, with the same titles left out of the current job); left-out titles; Companies with their timing (current, past or any; past companies alone as past); left-out companies; Spoken languages, each one required, with no level; Years of experience; Schools as universities; Degrees. Preferences (they rank people and leave nobody out): Skills (as a requirement the service would ask for every one), Industries, Seniority and Company sizes. The keywords are in the sentence, with every value sent. notSearched names what has no field at the service (postal code, function, company type, fields of study, the other year ranges and the rest), every other left-out value, past companies beside companies, a seniority or size the service has not, and the values past its most. filtered and leftOutBy come from the service's `removed`: for each requirement, the people it left out as not met and not shown; filtered is the most of one requirement, the fewest people that can have been left out. Its pages are read as search()'s.
- getProfile() is the service's refresh: it uses credits. similar() takes an id this connector found (`per_` and 24 hex characters); any other id is refused with no call. There is no cost(): the rate per person is in the account's agreement with the service.
- The paid switch: `APP_PRISM_LIVE=1` lets search(), searchCriteria(), getProfile() and similar() call the service; any other value calls nothing and answers not-connected. The Connect window's test reads the balance, which uses no credits.
- The key: typed on Connections, else the file named by `APP_PRISM_KEY_FILE` (default `~/.app-secrets/prism.key`), else `APP_PRISM_API_KEY`. `APP_PRISM_BASE` sets the address (tests point it at a stand-in).
- A person keeps the contract's fields only: the picture, the e-mail, the match score and reason, the intent band and the feedback are dropped.

## renidly

`connectors/people-search/renidly/` offers searchCriteria(): the plan of `lib/plan.mjs` (one query per job title, the current job only, the country, a context word in the summary; the companies, industries, skills and years it cannot ask are in notSearched) read by the rules of `lib/run.mjs`: the queries in order by cursor, a person once, the after-checks (a row is kept only with a word of each other keyword group and each other language; the rows left out are filtered), and a budget of calls counted as for a run whose max is the people asked so far (page x 50). A page ends with the first call that keeps somebody. The reading state of a search is kept in memory for its next page. Same paid switch (`APP_RENIDLY_LIVE`) and key as its search().

## Prove it

`npm run test:connector -- people-search <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/people-search/` is the smallest connector that passes: copy it to start.
