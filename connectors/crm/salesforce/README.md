# The Salesforce CRM connector (kind `crm`)

Reads an agency's own Salesforce instance for Moonshine: its people, its clients and its needs. It only reads; it writes nothing to Salesforce. Guide of the kind: `docs/connectors/crm.md`. Choose it in `moonshine.settings.yaml`, under `connectors:`, with `crm: salesforce`.

## What it reaches

- The REST API of the instance, over HTTPS, at the instance's own address, read with SOQL queries:
  - `POST <address>/services/oauth2/token`: the OAuth 2.0 client credentials flow of a connected app. The client id and the client secret give a short access token. The token is kept in memory only and asked again once when Salesforce answers 401.
  - `GET <address>/services/data/<version>/query?q=<SOQL>`: one page of records, `{ totalSize, done, nextRecordsUrl, records }`.
  - `GET <address>/services/data/<version>/query/<locator>`: the next page. The locator at the end of `nextRecordsUrl` is the cursor the connector answers as `next`. For people it is prefixed `contact:` or `lead:`.
- With no key or no address, it answers from `recorded/replies.json` (invented replies) and calls nothing.

## The settings

Set them in `moonshine.settings.yaml`, under `connector_settings: crm: salesforce:`. No secret goes there.

| setting | default | what it does |
|---|---|---|
| `address` | (none; else the environment's `MOONSHINE_SALESFORCE_URL`) | the https address of the instance |
| `api_version` | `v62.0` | the REST API version in the paths |
| `lead_people` | no | yes: Leads are people too, listed after the Contacts |
| `needs_state` | `open` | `all`: listNeeds with no state reads closed Opportunities too (`state: "open"` always reads open ones only) |
| `history` | yes | no: a person's history (Task and Event) is not read |
| `own_account_id` | (none) | the Id of the agency's own Account: that client answers `own: true` |
| `<role>_object` | the table below | another object for a role, for example `person_object: Candidate__c` |
| `<role>_<field>` | the table below | another field, for example `person_title: Job_Title__c`, `need_client_name: Client__r.Name` |

A name that is not a plain object or field name stops the connector from loading. So does a name of a birth date, a gender or an age: the connector never reads those.

## The key

The key is the client id (consumer key) and the client secret (consumer secret) of the connected app, joined by `|`. It is typed in the Connect window, which has two key boxes and joins them; else it comes from `MOONSHINE_KEY_CRM_SALESFORCE`. The Connect window also has a box for the instance address. An address typed there comes first in the key (`<address>|<client id>|<client secret>`) and wins over the setting. The key is never logged, never answered and never written to a file. The secret is sent only in the body of the token request.

How to make it at Salesforce (read only):

1. Make an integration user whose profile or permission set gives `API Enabled` and Read, with no Create, Edit or Delete, on Contact, Lead (if `lead_people`), Account, Opportunity, Task and Event.
2. In Setup, make a connected app with OAuth settings on. Give it the OAuth scope "Manage user data via APIs (`api`)" and turn on "Enable Client Credentials Flow".
3. In the app's policies, set the integration user as the "Run As" user of the client credentials flow.
4. Copy the consumer key and the consumer secret into the two key boxes of the Connect window.

## What is mapped to what

Every object and field is in one table, `OBJECTS` at the top of `index.mjs`. The settings above override it.

| Moonshine | Salesforce |
|---|---|
| person `id`, `name`, `headline`, `email` | Contact `Id`, `Name`, `Title`, `Email` |
| person `location` | Contact `MailingCity`, `MailingCountry` (joined by a comma) |
| person `positions[0]` | Contact `Title` at `Account.Name` (no dates) |
| person `history` | Task (`Subject`, `CreatedDate`) and Event (`Subject`, `StartDateTime`) whose `WhoId` is the person, newest first, at most 50 of each |
| person, from a Lead (`lead_people`) | Lead `Id`, `Name`, `Title`, `Email`, `Company`, `City`, `Country` |
| client `id`, `name`, `site` | Account `Id`, `Name`, `Website` |
| need `id`, `title` | Opportunity `Id`, `Name` |
| need `client` | Opportunity `AccountId`, `Account.Name` |
| need `state` | Opportunity `IsClosed` and `IsWon`: open, won, or lost (closed and not won) |
| need `openedOn`, `owner`, `description` | Opportunity `CreatedDate` (its day), `Owner.Name`, `Description` |

The errors:

| Salesforce answers | the connector throws |
|---|---|
| 403 with `REQUEST_LIMIT_EXCEEDED`, or 429 | `rate-limited` |
| 401 twice (after one new token), any other 403 | `refused` |
| the token address answering any status that is not 2xx, 429 or 5xx, whatever its body | `refused` |
| 404, or a query that finds no record for an id | `not-found` |
| 400 (`MALFORMED_QUERY`, ...) | `invalid` |
| 5xx, any other status, no answer in 10 seconds, or no answer at all | `unavailable` |

Only the status decides, and `REQUEST_LIMIT_EXCEEDED` with a 403: any other `errorCode` changes nothing. The error message carries the status and the `errorCode`, never Salesforce's `message`, because a message may quote a record.

## What is not built

- **Phone, owner and last change of a Contact, and the stage name and close date of an Opportunity.** The contract has no field for them, so they are not read. A need's state comes from `IsClosed` and `IsWon`, not from `StageName`.
- **Skills** are always empty, and a position has no dates: a standard Contact has neither.
- **views() and viewPeople().** Salesforce's list views answer the columns each view chooses, so they do not map cleanly onto the person shape. The People page shows its own views only.
- **Writes** (writeCandidate): this connector only reads.

## Checked against Salesforce's guides on 10 December 2026

Not yet run against a live Salesforce org.

The sources, Salesforce's public guides as PDF, read as text (version 68.0, Winter '27):

- REST API Developer Guide: https://resources.docs.salesforce.com/latest/latest/en-us/sfdc/pdf/api_rest.pdf
- SOQL and SOSL Reference: https://resources.docs.salesforce.com/latest/latest/en-us/sfdc/pdf/salesforce_soql_sosl.pdf
- Object Reference for the Salesforce Platform: https://resources.docs.salesforce.com/latest/latest/en-us/sfdc/pdf/object_reference.pdf
- Streaming API Developer Guide (`api_streaming.pdf`; its saved download log names no address), for its OAuth 2.0 token example.

What matched (79 of the 91 names checked):

- The token request: `POST` to `/services/oauth2/token` at the org's My Domain address, with the body fields `grant_type`, `client_id` and `client_secret`, and the answer fields `access_token` and `instance_url`.
- The query: `/services/data/vXX.X/query?q=` with v62.0 a supported version, the answer fields `totalSize`, `done`, `nextRecordsUrl` and `records`, the next page at `nextRecordsUrl`, one record by `WHERE Id = '...' LIMIT 1`, and each record's `attributes.type` and `attributes.url`.
- All 35 object and field names of `OBJECTS` (Contact, Lead, Account, Opportunity, Task, Event), the SOQL escaping of a quote and of `%` and `_` in `LIKE`, `ORDER BY` and `LIMIT`.
- The `Authorization: Bearer` header.
- The errors: 401 for an ended session, 403 with `REQUEST_LIMIT_EXCEEDED` for the limit, 404, 400 with `MALFORMED_QUERY`, 500 and 503, and the error body as an array of `{ message, errorCode }`.

What was changed:

1. `totalSize` in `recorded/replies.json`. The guide says it is the total number of records of the query, so each page of a paged answer now holds the whole count: 5 on both Contact pages, 4 on both pages of every Opportunity, 4 on both Account pages (it said each page's own count). The code does not read `totalSize`.
2. Only documented signs decide an error. An ended session is told by status 401 alone; the limit by 403 with `REQUEST_LIMIT_EXCEEDED` (a 429 is read as rate-limited too, as a second path); a refusal of the token request by its status, whatever its body (before, a 400 there was a refusal only with the codes `invalid_client`, `invalid_grant`, `invalid_client_id` or `unauthorized_client`, else `invalid`); an unknown `errorCode` changes nothing, the status decides. The token answer of the recorded replies no longer holds `token_type`.

What could not be read, so is not confirmed:

- The help article "OAuth 2.0 Client Credentials Flow for Server-to-Server Integration" (https://help.salesforce.com/s/articleView?language=en_US&id=sf.remoteaccess_oauth_client_credentials_flow.htm&type=5) is drawn by script and gave no text. So the grant value `client_credentials`, the content type `application/x-www-form-urlencoded` and the token errors come from general knowledge of OAuth 2.0, not from Salesforce's text.
- These shapes of `recorded/replies.json` were not found in the readable guides. They are kept only because a test needs a body, and the code never decides on them: the token refusal body `{ error, error_description }` with `invalid_client`; the 401 body with `INVALID_SESSION_ID` and the message "Session expired or invalid"; the message "TotalRequests Limit exceeded." of the 403 limit body; the 503 body with `SERVER_UNAVAILABLE`; and a missing parent record written as `"Account": null`. A 429 status is not in the guides either.

A name that differs at one agency can be set in the settings without a code change.

## Tests

- `pnpm run test:connector -- crm salesforce`: the contract tests, on the recorded replies.
- `node --test connectors/crm/salesforce/salesforce.test.mjs`: the mapping, the paging, each error, the token, the key never leaving, the settings.
- `node scripts/check-invented.mjs connectors/crm/salesforce`: the names of the recorded replies.
