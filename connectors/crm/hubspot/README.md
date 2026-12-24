# The HubSpot CRM connector (connectors/crm/hubspot/)

A CRM connector (docs/connectors/crm.md) that reads HubSpot's CRM API, version `2026-09`, at `https://api.hubapi.com` with a key of the HubSpot account. It only reads: it has the five functions of the contract and no write.

Choose it in `moonshine.settings.yaml`, under `connectors:`:

    crm: hubspot

Check it: `pnpm run test:connector crm hubspot` (the contract tests) and `node --test 'connectors/crm/hubspot/*.test.ts'` (its own tests). Both run on the recorded invented replies and call nothing.

## Checked against HubSpot's documentation on 24 December 2026

The names of this connector were checked against HubSpot's public documentation pages, first on 10 December 2026 for version 3, then on 24 December 2026 for the move to `2026-09` (addresses below). Nothing was called at HubSpot for either check.

Not yet run against a live HubSpot account.

Everything on this page follows the documentation until that run.

The version: HubSpot dates its versions, supports each for 18 months, and ends its support of version 3 in September 2027. The version is written once, in the constant `VERSION` of `index.ts`. It stands after the family of an address: `/crm/objects/2026-09/`, `/crm/owners/2026-09/`, `/crm/pipelines/2026-09/`. In what the connector reads, the pages show no other change, except that an owner may be a queue (`type: QUEUE`), with no first or last name.

What matched the documentation:

- the scope of the deal pipelines and their stages: `crm.objects.deals.read` is accepted, so they need no scope of their own;
- the paths and methods: the lists, the single reads and the search of contacts, the lists and single reads of companies and deals, the notes batch read, the owner by id;
- the query parameters `limit`, `after`, `properties`, `associations`, and the search body fields `query`, `limit`, `after`, `properties`, and the batch read body `properties` and `inputs[].id`;
- the paging fields `results`, `paging.next.after` (and `link`);
- the property names of the table `NAMES` (contacts, companies, deals, notes) and the owner's `firstName`, `lastName`;
- the `Authorization: Bearer <token>` header of a private app, and the four read scopes `crm.objects.contacts.read`, `crm.objects.companies.read`, `crm.objects.deals.read`, `crm.objects.owners.read`;
- the error fields `status`, `message`, `correlationId`, `category`;
- the answer shapes of a list, a single object, a search and a batch read.

What was changed to agree with the documentation:

1. The rate limit answer: HubSpot's 429 body carries `errorType` (`RATE_LIMIT`) and `policyName` (for example `DAILY` or `TEN_SECONDLY_ROLLING`), not `category`. An error's message now names `category`, or `errorType` when there is no `category`. The search routes allow five requests per second per account and their answers carry no rate limit headers: a 429 there is `rate-limited` like any 429, and the connector never retries a call.
2. The recorded answers of the owners route now carry the field `type` (`PERSON`), which the documentation requires in that answer. A need whose owner is a queue, or whose owner could not be read, keeps its place with no owner's name.
3. Won, lost or open: a deal's stage is won when the stage's `metadata.probability` in its pipeline is 1.0, lost when it is 0.0, else open (custom pipelines have numeric stage ids). The connector reads the deal pipelines once per connector, with `GET /crm/pipelines/2026-09/deals` and then `GET /crm/pipelines/2026-09/deals/<pipelineId>/stages` for each pipeline, and keeps each stage's probability in memory. When that read fails (any error answer, including a refused scope or a 429), the connector falls back to the stage ids of HubSpot's default pipeline, `closedwon` (won) and `closedlost` (lost), for as long as it runs. The recorded replies hold the pipelines and their stages.
4. Notes of a person: an object batch read takes at most 100 inputs, so the note ids go in groups of at most 100.
5. Associations: in an object read, the associations of each object type are paged (`paging.next.after`). The documentation gives no route to read the further pages of an object read's associations, so the connector reads only the first page of the contact's note associations: a person's history holds the notes of that first page only, and any note after it is left out. The documentation does not say how many associations the first page holds. A deal's client is the first associated company, so for deals only the first page is needed.

What the documentation does not say:

- the key under `associations` in an answer (the connector reads `associations.notes` and `associations.companies`, the names it asks for in `?associations=`); the answer is only described as a map of associated object types;
- the error categories `OBJECT_NOT_FOUND` and `INVALID_AUTHENTICATION` (used in the recorded 404 replies and the tests) are on none of the saved pages;
- the answers of the pipeline and stage reads are described in words (each pipeline's and each stage's `id`, `label`, `displayOrder`, when it was created and updated), not shown as JSON; the recorded ones follow the stage fields of the pipeline examples (`metadata.probability` as text, such as "1.0"), in a `results` list;
- whether the list of deals is answered on `/deals` only: its guide writes the name, its reference page writes the number `0-3`.

The documentation pages used for `2026-09`:

- https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/guide.md
- https://developers.hubspot.com/docs/api-reference/latest/crm/search-the-crm.md
- https://developers.hubspot.com/docs/api-reference/latest/crm/associations/associate-records/guide.md
- https://developers.hubspot.com/docs/api-reference/latest/account/account-information/get-account-details.md
- https://developers.hubspot.com/docs/api-reference/legacy/migration-guide.md
- https://developers.hubspot.com/docs/developer-tooling/platform/versioning.md
- https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines.md

The documentation pages used for the names and the shapes, on version 3:

- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/contacts/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/contacts/get-contact.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/contacts/get-contacts.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/contacts/search/search-contacts.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/companies/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/companies/get-companies.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/companies/get-company.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/deals/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/deals/get-deal.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/objects/deals/get-deals.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/notes/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/notes/batch/get-notes.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/owners/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/owners/get-owner.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/pipelines/guide.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/search-the-crm.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/using-object-apis.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/associations/overview.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/associations/v3/associate-records.md
- https://developers.hubspot.com/docs/api-reference/legacy/crm/associations/associate-records/guide.md
- https://developers.hubspot.com/docs/api-reference/latest/error-handling.md
- https://developers.hubspot.com/docs/apps/legacy-apps/private-apps/overview.md
- https://developers.hubspot.com/docs/apps/legacy-apps/authentication/scopes.md

## What it reaches

| HubSpot | Moonshine | Call |
|---|---|---|
| contacts | people | `GET /crm/objects/2026-09/contacts`; `POST /crm/objects/2026-09/contacts/search` with a query; `GET /crm/objects/2026-09/contacts/<id>?associations=notes` |
| notes of a contact | a person's history | `POST /crm/objects/2026-09/notes/batch/read` |
| companies | clients | `GET /crm/objects/2026-09/companies`; `GET /crm/objects/2026-09/companies/<id>` |
| deals | needs | `GET /crm/objects/2026-09/deals?associations=companies`; `GET /crm/objects/2026-09/deals/<id>` |
| owners | a need's owner | `GET /crm/owners/2026-09/<ownerId>` |
| deal pipelines | a need's state | `GET /crm/pipelines/2026-09/deals`; `GET /crm/pipelines/2026-09/deals/<pipelineId>/stages` (once per connector) |

Pages: each list asks `limit` (the setting `page_size`, at most 100) and passes HubSpot's `paging.next.after` back as `after`; no `paging.next` is the last page.

The test of the Connect window reads one record of each of these, with the fields of the copy, in this order: contacts, companies, deals with their company, deal pipelines, owners. It passes when all five were read, an empty account included. A 403 is a permission that was not given: the test goes on, and names the scope of each read that was refused, from its own table, because HubSpot's error lists every scope that would do. A 401 (a wrong key), a 429 or no answer ends the test and is what is told. The scope to write people is not tested, since that would write.

Last, the test asks whose account it is, with `GET /account-info/2026-09/details`: the account's name, else "Account" and its number, and whether it is a developer test account or a sandbox. A refused answer there leaves the name out and fails nothing.

The live check, `live-check/shapes.ts`, is run by the person who holds the key, in their own terminal, never by the public checks. The key is typed there with `read -rs`, which shows nothing, and never goes in a file:

    read -rs MOONSHINE_KEY_CRM_HUBSPOT; export MOONSHINE_KEY_CRM_HUBSPOT
    node connectors/crm/hubspot/live-check/shapes.ts

It asks through the connector, only reads, and prints for each read the address with its ids hidden, the status, and the names and types of the fields: no value of the account and never the key, so its output can be sent to someone else. With no key it calls nothing.

Errors: the connector never retries a call. 401 and 403 are `refused`, 404 `not-found`, 429 `rate-limited`, 400, 409 and 422 `invalid`, any other status, a timeout (10 s) or no answer `unavailable`. An error's message carries the status and HubSpot's `category` (or `errorType` when there is no `category`), never HubSpot's message and never the key.

## What is mapped to what

Each HubSpot name below is in the table `NAMES` at the top of `index.ts`; the setting of the same name overrides it.

| Contract field | HubSpot (setting name: default) |
|---|---|
| person `id` | the contact's `id` |
| person `name` | `person_first_name: firstname` and `person_last_name: lastname`; the e-mail when both are empty |
| person `headline` | `person_job_title: jobtitle` |
| person `email` | `person_email: email` |
| person `location` | `person_city: city`, `person_country: country` ("city, country") |
| person `skills` | `person_skills` (none by default): a multiple checkboxes property, its values split on `;` |
| person `positions` | one position: the job title and `person_company: company`, no days |
| person `history` | the contact's notes: `note_body: hs_note_body` (HTML, answered as plain text), `note_time: hs_timestamp`; kind `note`, newest first |
| client `id`, `name`, `site` | the company's `id`, `client_name: name`, `client_site: domain` |
| client `own` | true for the company ids of the setting `own_company_ids` |
| need `id`, `title` | the deal's `id`, `need_title: dealname` |
| need `client` | the first company associated with the deal, its name read once per company |
| need `state` | `need_stage: dealstage`: `won` for the stages of the setting `won_stages`, `lost` for `lost_stages` (both empty by default); else by the stage's probability in its pipeline, 1.0 `won`, 0.0 `lost`, any other `open`; when the pipelines read failed, `closedwon` `won`, `closedlost` `lost`, any other `open` |
| need `openedOn` | `need_opened: createdate`, its day |
| need `owner` | `need_owner: hubspot_owner_id`, answered as the owner's first and last name |
| need `description` | `need_description: description` |

Objects: `object_person: contacts`, `object_client: companies`, `object_need: deals`, `object_note: notes`.

## The settings

Under `connector_settings.crm.hubspot` of the settings file (plain words; never the key):

    connector_settings:
      crm:
        hubspot:
          pipeline: "default"          # the pipeline id whose deals are needs; every pipeline when unset
          won_stages: ""               # stage ids, comma separated, won whatever their probability
          lost_stages: ""              # stage ids, comma separated, lost whatever their probability
          own_company_ids: "61003"     # the agency's own companies
          page_size: 100
          person_job_title: jobtitle   # any name of the table NAMES

`listNeeds({ state: "open" })` answers every deal whose stage is neither won nor lost (in the pipeline of the setting, when set). The deals are read page by page and kept by their pipeline and stage, so a page may hold fewer needs than `page_size`.

## The key

Make it at HubSpot: Settings, Integrations, Private apps, Create a private app; on its Scopes tab give the read scopes only: `crm.objects.contacts.read`, `crm.objects.companies.read`, `crm.objects.deals.read`, `crm.objects.owners.read`. Copy the app's access token.

Give it to Moonshine on Connections (the HubSpot card's Connect window, then Test), or in the environment as `MOONSHINE_KEY_CRM_HUBSPOT`; a key typed on Connections wins. The key goes in the `Authorization: Bearer` header of each call and nowhere else: it is never logged, never in an answer or an error, never written to a file. With no key the connector answers from `recorded/replies.json` (invented replies) and calls nothing.

## What is not built

- `views()` and `viewPeople()`: HubSpot's lists were not mapped to views, because their paths and fields could not be checked against the documentation here. The People page shows its own views only.
- `writeCandidate()`: the connector only reads.
- A contact's owner and last change, and a deal's close date: the contract's person and need have no field for them, so they are not read. A contact's phone is not read either.
- A contact's calls, e-mails and meetings: only notes are read as history.
- The notes after the first page of the contact's note associations (above, correction 5).
- Gender, birth date and age are never read and never stored.
