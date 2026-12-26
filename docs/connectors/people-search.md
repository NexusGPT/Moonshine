# The People search connector (kind `people-search`)

A People search connector is the folder `connectors/people-search/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`people-search: <name>`). Its contract is `server/connectors/contracts/people-search.ts` (zod shapes); this guide is written from it.

What a connector may keep of a raw record is the shape below and nothing else: never a gender, a birth date or an age (the test "private-part" fails when an answer carries one, and the strict shape refuses the field). search() takes the values of the seven sections of "Select manually" (ind, func, level, csize, ctype, loc, lang), as the kept page file public/app/ui/lists.ts lists them; the test "section-values" sends the first value of each section and expects people back. cost() answers the cost of an action in the connector's own unit word; the screen shows that word. searchCriteria(), optional, takes a need's criteria themselves, for a connector that searches better from them than from the seven sections.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `typedPlaces: true`, optional: a place goes to the connector as the recruiter typed it ("London"). Without it, a place that is not on the screens' own list is left out of the search, and the screens name it before the search runs.
- `recountsLeftOut: true`, optional: each page of a search counts again the people the pages before it left out (`filtered`, `leftOutBy`), so a run says the largest count. Without it, a page counts only its own and a run adds them up.
- `employerKinds: true`, optional: the connector searches a broad role ("consultant") through the kind of its employers too (the `employer` of the job titles). Without it, the job titles the AI adds to such a role stay in the search.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### search()

people for the chosen values of the seven sections and the keywords; next: the next page (a number, or the connector's own cursor text) or null; exclude and size: what a run tells each page (optional); search: the service's own id of the search that found them, which feedback() names (optional).

- input: `{ sections: { ind: array of text (optional), func: array of text (optional), level: array of text (optional), csize: array of text (optional), ctype: array of text (optional), loc: array of text (optional), lang: array of text (optional) }, keywords: text (optional), page: whole number or text (optional), exclude: array of text (optional), size: whole number (optional) }`
- answer: `{ people: array of { id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { … }, education: array of { … }, skills: array of text, languages: array of { … }, picture: text (optional), summary: text or null (optional), totalYears: number or null (optional), fit: { … } (optional) }, total: whole number or null, next: whole number or text or null, search: text (optional) }`

### getProfile()

the full profile of one person found by search(); an unknown id throws ConnectorError not-found.

- input: `{ id: text }`
- answer: `{ id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { title: text, company: text or null, from: text or null, to: text or null, description: text or null (optional), current: true or false (optional) }, education: array of { school: text, degree: text or null, field: text or null }, skills: array of text, languages: array of { name: text, level: text or null }, picture: text (optional), summary: text or null (optional), totalYears: number or null (optional), fit: { score: number or null, reason: text or null, checks: array of { … } } (optional) }`

A person's optional parts, when the service gives them: `picture`, the https address of their public profile picture; `summary`; `totalYears`; a position's `description`, and its `current`: whether the person holds it today (else a position with no end is a current one); and `fit`, what the search itself judged: `score` (0 to 100) or null, `reason` (one line) or null, and `checks`, each `{ field: "requirement" or "preference", label: text, verdict: "met" or "not_met" or "not_shown", evidence: text or null }`. Texts are bounded by the contract's `LIMITS`, and the core lets a part through only when it holds in the contract's shape. The screens show the picture, and the fit as the search's own ("Search fit"), apart from the app's score; the found store keeps neither, and no AI step takes either.

### cost() (optional)

optional: what one action costs, in the connector's own unit word (credits, calls).

- input: `{ action: "search" or "profile" or "similar" }`
- answer: `{ amount: number, unit: text }`

### contact() (optional)

optional: the e-mail and the phone of one person found by search(), each null when none was found; an unknown id throws `not-found`. It is paid, so the core asks it only on a person's own click, "Get contact details" on the Searches screen, for a person of the caller's own run (`POST /api/v3/people-search/contact`), and keeps the answer by connector and person id: a second press, by anyone, asks nothing, and "nothing found" is kept too. A paid lookup counts in the month's usage; no credits left is said in the core's out-of-credits words.

- input: `{ id: text }`
- answer: `{ email: text or null, phone: text or null }`

### balance() (optional)

optional: the credits the account has left; the asking is free. The people search's row on Connections shows it.

- input: `{}`
- answer: `{ credits: number }`

### feedback() (optional)

optional: whether a person a search returned fits what was looked for (null: taken back), so the pages after it look for more like the ones who do; the asking is free. The core calls it when a recruiter adds, skips or takes back a person a search found (`POST /api/v3/people-search/feedback`). It gives the verdict only, never the reason typed.

- input: `{ search: text, id: text, fits: yes or no or null }`: search, the one the page named
- answer: `{ ok: true }`

### similar() (optional)

optional: people similar to one profile.

- input: `{ id: text, exclude: array of text (optional), size: whole number (optional), place: array of text (optional), languages: array of text (optional) }`
- answer: `{ people: array of { id: text, name: text, headline: text or null, location: text or null, url: text or null, positions: array of { … }, education: array of { … }, skills: array of text, languages: array of { … }, picture: text (optional), summary: text or null (optional), totalYears: number or null (optional), fit: { … } (optional) } }`

A similar run (`server/app/routes/v3/similar.ts`) gives each call three optional parts a connector may use or ignore, as a run's pages do: `exclude`, the ids the run has seen (its seeds, the people it was given to leave out and everyone answered so far); `size`, the most people the run still takes; `place`, the places of the run's filter, a person living in any one of them, each as written: each town with each country ("ghent, belgium"), else the towns, else the countries; `languages`, the run's languages, a person speaking any one of them; `key`, the call's own key (`similar-<run>-<level>-<the person it is like>`). A call whose search could not be read yet, or that did not answer, is asked again with the same key and body, at most three times in all, so a connector that charges a call charges it once. A call the connector took but could not read after its asks (its error says accepted: true) still counts its price toward the run's credit ceiling, and the run says how many were paid but unread (`note`, `progress.paidUnread`). A language's script ("Chinese - Simplified") is checked as the language (a profile lists the language, never its script): the run keeps a person who lists Chinese and names the script as not checked (`notApplied`, rule `languageScript`). The run leaves the same people out after the call in any case; a connector that charges per person returned uses them so it is never paid for someone the run drops. A run whose places come to more than 25 is refused before anything is asked, in words that say to narrow them; a connector refuses (`invalid`) more places than it can ask, and never drops them.

### searchCriteria() (optional)

optional: people for a need's criteria themselves, by page, as search() answers them; notSearched: the criteria the connector could not use, with why (approximate: true for one it asks only loosely, as words of its text or a nearby value); filtered: the rows of this page its own checks left out; leftOutBy: of these, the people each check left out, as not met (the profile says otherwise) and not shown (the profile does not say), in the recruiter's words (a person who missed two checks counts on both).

- input: `{ criteria: { titles: array of text, skills: array of text, locations: array of text, companies: array of text, languages: array of text, industries: array of text, keywords: array of text, yearsMin: whole number or null, fields: { <field id>: { inc: array of text, exc: array of text, range: [number or null, number or null] or null, when: text (optional), employer: { concept: text } (optional), groups: array of array of text (optional) } } (optional) }, page: whole number or text (optional), notShown: yes or no (optional), exclude: array of text (optional), size: whole number (optional) }`
- answer: `{ people: array of { … }, total: whole number or null, next: whole number or text or null, notSearched: array of { id: text, label: text, values: array of text (optional), reason: text, approximate: yes or no (optional) } (optional), filtered: whole number (optional), leftOutBy: array of { label: text, notMet: whole number, notShown: whole number } (optional), asksNotShown: yes or no (optional), leavesOut: text (optional), search: text (optional) }`

A page is a whole number, or a cursor: a text the connector names as next and gets back as page. The core keeps a cursor on the server, in a run's document or a scheduled search's chain, and never takes one from a caller; it must hold all the connector needs to go on, after a restart too. A page text the connector never named is refused with `invalid`, never read as page 1 (the contract test `page-text`). A run gives each page three optional parts a connector may use or ignore: `exclude`, the ids of the people the run holds or was given to leave out (the run leaves them out after the page in any case), `size`, the most people the run still takes, and `key`, the run's own key of that page, made of its id and the pages it has read: the same each time that page is asked until it is read, so a connector that pays a page pays it once even when its answer was lost. A scheduled search gives `exclude` too: the last 1,000 people it bought.

The criteria are the ones the search route cleans (criteriaOf of `server/app/routes/v3/people-search.ts`). A connector that has searchCriteria() is asked through it for a need's search and for a run (`server/app/found/people-connector.ts` searchPageOf); a connector without it is asked through search() with the seven sections and one keyword text made of the criteria, as always. With notShown in the input, a connector that answers asksNotShown also answers, after the others, the people left out only because their profile does not mention a criterion; without it, a run that ended because nobody else meets everything says how many there are and offers a new run for them. A run that ended full offers none, as a new one would bring more matches first. leavesOut says in words who the service never answers, and stands in the run's Details. The screens show notSearched as "Not used by this search" (one marked approximate as "Asked loosely"), filtered in the run's counts and leftOutBy one line a check in its Details, and say why a run that kept nobody did, whichever connector answered them. A connector with searchCriteria() is judged on the criteria themselves: a school, a degree or years alone are a search; 0 years, or values only left out, are not. One page's answer keeps them too, a page with nobody included. The contract test runs it when the connector has it.

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `busy`: the outside service is busy: the same call may work in a moment
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

A run (`server/app/routes/v3/people-run.ts`) reads pages until next is null, its max, or its budget of calls that keep nobody new: a page with nobody is not the end. `busy` is a wait, not a failure: the run stays running (`waiting` and `retryAt` in its answer) and no page is asked again before `retryAt` (the error's `retryAfter` seconds when the connector sets it); the 10th `busy` answer in a row (`RUN_WAITS`) fails the run in plain words. Throw `busy` only when nothing was started or charged.

## prism

`connectors/people-search/prism/` searches with the service Prism, which takes one plain-English sentence and answers profiles ranked against it.

- The rule throughout: the service gets neither more nor less than what the recruiter set, and what it asks only near is named in notSearched, marked approximate.
- Places: the service looks for each part of a place, as whole words and in the order written, in where a person lives, with other words allowed between them; a profile writes "Town, Region, Country". So every place goes whole: "Town, Region" ("Portland, Maine") and "Town, Country" ("Birmingham, United Kingdom" finds "Birmingham, England, United Kingdom", not "Birmingham, Alabama, United States"). The connector reads no person's place: every person the service returns is answered, so nothing paid for is hidden. "Greater" and "Area" are taken off a part, and the place is named approximate.
- search() makes one sentence of the keywords and the values of the sections, and starts a fast search (it answers in the same request; the connector waits up to 125 seconds, past the service's own 120; a search the service answers as still running, as a retry with the same key can, is read again every second until it is done, for up to 90 seconds, so a search it charged is shown). Locations go to `requirements.locations` as above, Industries to `preferences.industries`, and Seniority and Company headcount to `preferences.seniority` and `preferences.company_size` only where the service has the same value. It asks for 25 people a page (the service's default; `APP_PRISM_PAGE_SIZE` sets 1 to 100), never more than the run's `size`, and never for e-mails. It never answers a person the team already wrote to through Prism, for any need (`exclude_contacted`, on search(), searchCriteria() and similar()). The first page leaves out the people of the run's `exclude` that have the service's own ids (`per_`, the last 1,000), before they are paid for. Its next is a cursor, the id of its search: the next page asks the service for more results of that search, which leaves out everyone of its chain. searchCriteria() pages the same way. A search of the chain still running, too many searches running on the account and too many requests are `busy`, with the service's Retry-After: a run waits and asks again.
- searchCriteria() sends a need's criteria as the service's own filters. Requirements (every person returned is checked against each; a profile that does not show one leaves the person out, the service's default, unless the run asks for them with notShown: `include_not_shown`): Locations; Job titles with their timing (current or any; past is any, with each title also left out of the current job); left-out titles; Companies with their timing (current, past or any; past also leaves out who works there now); left-out companies; one Spoken language (several are any one of them on the screen, and the service would ask for every one: they are in the sentence only, named approximate); Years of experience (whole years of 0 to 60, the first no more than the second; anything else is refused, never changed); Schools as universities; Degrees. A title or company sent with its exclusion is never parted from it by the 25-value limit. Preferences (they rank people and leave nobody out): Skills (as a requirement the service would ask for every one), Industries, Seniority, and Company sizes only where the screen's sizes cover one of the service's exactly, both ends (201-500 and 501-1000 make 201-1000; 51-100 is not 51-200); a size only near one is named approximate and not asked. The keywords, the function and the company type are in the sentence; the last two are named approximate. notSearched names what has no field at the service (postal code, fields of study, the other year ranges and the rest), every other left-out value, past companies beside companies, a seniority the service has not, and the values past its most (which are in the sentence neither). A clause that does not fit the 4000-character sentence is named; a search whose sentence keeps no clause is refused. filtered and leftOutBy come from the service's `removed`: for each requirement, the people it left out as not met and not shown; filtered is the most of one requirement, the fewest people that can have been left out. Its pages are read as search()'s.
- getProfile() is the service's refresh: it uses credits. contact() is the service's contact lookup (`POST /people/{person_id}/contact`, the e-mail and the phone), paid per field found the first time only; an id this connector did not find is refused with no call. similar() takes an id this connector found (`per_` and 24 hex characters); any other id is refused with no call. It sends the run's `exclude` (the service's own ids, the last 1,000) as `exclude_person_ids`, its `place` as `requirements.locations` (more than 25, or one longer than 200 characters, is refused with no call), one language as `requirements.languages`, so the service leaves out who does not speak it before charging, and asks for no more than the run's `size`. Several languages are any one of them, and the service would ask for every one: they are not sent, and the run checks each person after the call, so a person who speaks none of them is paid for and dropped. cost() answers the service's credits: 1 a person a fast search returns, so a search or a similar call costs at most a page (25, or `APP_PRISM_PAGE_SIZE`), and 1 a profile refreshed; the similar run's credit ceiling counts them.
- One request advances a run at a time: it holds a lease in the run's document (3 minutes at most, let go by its save); a continue or a tick that finds the run leased answers it as it stands and asks nothing.
- A page's paid ask carries the run's page `key` as its Idempotency-Key, and its retries carry the same size: the run keeps a waiting page's size, so a key is never sent with another body (the service refuses that). A similar call carries its own key the same way. A search the service answers as still running is read again; a reading that does not answer, or a search still running after 90 seconds, is `busy`: the run keeps the page and asks it again later with the same key, and the service answers that same search, never a second one.
- Known limit: the service takes at most 1,000 ids to leave out (`exclude_person_ids`). A run or a similar run that holds more sends the last 1,000; the others may be answered again, paid for, and then dropped by the run.
- A key is all it needs: once it is connected, searches run, by hand and on their schedules. Searches on a schedule run with nobody there, so they wait until an administrator has pressed Connect in the window once (a key that is only on the server is not enough; the row on Connections says that they wait). A server that still has the earlier setting `APP_PRISM_LIVE` keeps its meaning: 1 counts as that yes, and any other value stops every paid call. The same holds for `renidly` (`APP_RENIDLY_LIVE`) and `pdl` (`APP_PDL_LIVE`); `MS_LOGOS_LOOKUP_LIVE` stops the logo lookup in the same way. The Connect window says what they cost, and its test reads the balance, which uses no credits. The sample need's own scheduled search never runs on a real people search.
- The key: typed on Connections, else the file named by `APP_PRISM_KEY_FILE` (default `~/.app-secrets/prism.key`), else `APP_PRISM_API_KEY`. `APP_PRISM_BASE` sets the address (tests point it at a stand-in).
- A person keeps the contract's fields only: `photo_url` becomes `picture` only when it is an https address on LinkedIn's image host (`media.licdn.com`) or under the service's own address (`APP_PRISM_BASE` and `/photos/`); any other address gives no picture, `total_experience_years` becomes `totalYears`, a role's `description` its position's `description`, and `match_score`, `match_reason`, `requirements` and `preferences` become `fit`. The e-mail, the intent band and the feedback are dropped.

## renidly

`connectors/people-search/renidly/` offers searchCriteria(): the plan of `lib/plan.ts` (one query per job title, the current job only, the country, a context word in the summary; the companies, industries, skills and years it cannot ask are in notSearched) read by the rules of `lib/run.ts`: the queries in order by cursor, a person once, the after-checks (a row is kept only with a word of each other keyword group and each other language; the rows left out are filtered), and a budget of calls counted as for a run whose max is the people asked so far (page x 50). A page ends with the first call that keeps somebody. The reading state of a search is kept in the app's database for its next page (30 days), so it goes on after a restart. Same key as its search().

- Places (`lib/places.ts`): the vendor filters by one country (its two letters) and by a town, nothing else. An area of the screen is asked by its town and country; "Portland, Maine" by the town in the whole country, and named. A state, a region or a continent is named in notSearched; a search whose only places are such is refused, never made everywhere.
- The key test asks the names of skills, which cost no credit. A people search costs one even when it finds nobody, and the check runs every hour. An account with no credits left passes the test: the next search says so.

## pdl

`connectors/people-search/pdl/` (People Data Labs) holds most of its fields as whole values in lower case, found only by the whole value. Every person it returns costs one credit, so a search must find the right people and nobody else.

- searchCriteria() asks the vendor with the server's own query builder (buildQuery of `server/app/routes/v3/people-search.ts`): the words of a title next to each other, in the current job, an earlier one or any; companies, schools, degrees, skills, years, each keyword group, and everything left out. What it cannot ask is in notSearched, with why. Criteria that leave nothing to ask are refused (`invalid`), never sent as a search of everyone.
- A place (`lib/places.ts`) is asked by its parts: the town, the state and the country, each in its own field; an American area by the vendor's own metro areas. `lib/place-map.json` holds the places and languages the vendor writes another way ("Czech Republic" is `czechia`, "Chinese - Simplified" is `mandarin`). A town named with a wider place the vendor's countries and states do not hold ("Ghent, Flemish Region") is asked by the town alone, and named approximate.
- search() takes the sections the same way; its keywords must be found whole, or else every one of their words, in a title, the summary or a skill.
- `exclude` is not used: the vendor's next page needs the very query of the first, and a run's list of people grows with each page.

## Prove it

`pnpm run test:connector people-search <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/people-search/` is the smallest connector that passes: copy it to start.
