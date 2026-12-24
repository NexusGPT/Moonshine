# CONTRACT: the rules every part of Moonshine keeps

These rules outrank every lane brief. Each rule has an id; `node scripts/check-policies.ts` runs one check per rule
and prints one PASS or FAIL line per rule (`--rule <id>` for one; `--root <folder>` to check another copy). It exits 1
when one fails. The connector contracts are in `server/connectors/contracts/<kind>.ts` (guides: `docs/connectors/`);
the AI step contract is `docs/ai-steps.md`; the settings file is `moonshine.settings.yaml` (schema:
`server/settings/schema.ts`).

## Rule: encoding

Every text that comes from a person, a CRM, a people search or an AI step is written into a page as text, never as
HTML: through the kit's `esc()` (`public/app/_kit/app.ts`) or `textContent`. A need named `<script>x</script>` shows
those characters and runs nothing.
Check: a jsdom render of the kit with an open need of that name in the side menu's list of open needs: the name is
shown as text and no script element is made.

## Rule: shared-numbers

A number shown on more than one screen has one definition, here:

- open needs: the needs whose state is "open" in the CRM copy and in `x.needs`, counted once per need id.
- people to review: in a need (the side bar's "To review" of a need), the people of the need at its first funnel step, Sourced (public/app/ui/screen-need.ts:410, the step of stepN at :403-404; a need saved without its people: found less kept, :408). On Home (the "To review" card), the people not kept and not skipped (public/app/_kit/app.ts:154): a review mark of a search result, not a stage.
- replies waiting: the conversations whose last message is from the other person and not yet read.

Check: no other document of `docs/` defines them (a line `- open needs:`, `- people to review:` or `- replies waiting:`).

## Rule: word-crm

The app says "CRM", never the name of a CRM product. The name of a product stays inside its connector folder
`connectors/crm/<name>/`. Labels of connectors come from the connector (`label`), never from the core.
Check: the class "CRM product word outside connectors/crm/<crm>" of `scripts/scan-markers.ts` counts 0.

## Rule: sample-line

An AI answer with `sample: true` is shown with the sample-answer line, right after the element that shows the answer:
`AiBadge.SAMPLE_LINE` of `public/app/ui/ai-badge.ts` (placed by `AiBadge.place(el, answer)`).
Check: the text of the line is in exactly one file of `public/`, `server/` and `connectors/`.

## Rule: dry-run

A message not sent because real sending is off shows the dry-run text: `DRY_RUN_TEXT` of
`server/connectors/contracts/messaging.ts`, one constant.
Check: its text is in exactly one file of `public/`, `server/` and `connectors/`.

## Rule: error-words

A route answers an error with one of these codes (the router's `ERROR_STATUS`, plus `upgrade-required` of the state
route): `invalid`, `unauthenticated`, `forbidden`, `not-found`, `conflict`, `refused`, `unavailable`, `internal`,
`upgrade-required`. A screen shows its own error state for each, in words; it never shows a raw message of a
connector. Connectors throw `ConnectorError` with the words of `server/connectors/errors.ts`. An empty list says what
is empty and what to do, in words.
Check: every `ctx.fail("<code>"` and every `code: "<code>"` of `server/app/routes/**` (tests left out) is in the list.

## Rule: ids

The id grammar: a state key is 1 to 80 characters `a-z 0-9 . _ -` (the state route); a page attribute is
`data-<a-z0-9->`; a connector name is a folder name `a-z 0-9 _ -`; a step name is `a-z 0-9 -`.
The journey id ranges, one per test lane (a journey spec is `journeys/specs/J<n>.spec.ts`):

| Test lane | Journeys |
|---|---|
| tests-builders | J1, J2, J3, J4, J5, J31, J38 |
| tests-needs | J6, J7, J8, J21, J22, J23, J29, J34, J35 |
| tests-search | J9, J10, J11, J30 |
| tests-criteria-people | J12, J13, J14, J20, J24, J26, J37 |
| tests-outreach-team | J15, J16, J17, J18, J19, J25, J28, J32, J33, J36 |

Check: every `data-` attribute name written in `public/app/**/*.ts` follows the grammar; the table equals the spec
files the test lanes own in `docs/lane-dag.json`; no journey is in two ranges; every spec file present is in a range.

## Rule: signatures

- Job function: `run(name) -> Promise<{ ok: boolean, note?: string }>`; the timer of the settings calls it
  (`server/connectors/contracts/scheduled-jobs.ts`).
- Contact-rules reader: `contactRules({ db, settings }) -> Promise<{ daysBetweenContacts, maxOpenNeedsPerPerson,
  contactOwnClientsPeople, from }>` in `server/app/rules/contact-rules.ts`: the team's rules (`x.team`), else the first
  values of the settings (`from`: "team" or "settings").
- Key precedence: a key typed on the Connections screen wins over the environment's copy; the card names the source
  (`keyFor` of `server/connectors/keys.ts`). A key is never in the settings file or in a connector folder.
Check: the scheduled-jobs contract test passes on the fixture timer and its job runs through `run(name)`;
`contactRules` is a function of one argument; `keyFor` answers the typed key first.

## Rule: brand

The product's name, logo and colours come from the settings through the boot read (`GET /api/v3/boot?with=app`, part
`app.brand`; `GET /api/v3/boot/app`), into `window.APPBRAND` (`public/app/ui/words.ts`). The kit draws the name and
the logo from it; the brand's own file draws only the mark. The role names and the six stage names come the same way
(`window.APPWORDS`); the Team screen's words win over the file's.
Check: the unit test `server/settings/words-brand.test.ts` passes.
