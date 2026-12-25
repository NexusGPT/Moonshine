# The Salesforce CRM connector (kind `crm`)

Reads an agency's own Salesforce instance for Moonshine: its people, its clients and its needs. It only reads; it writes nothing to Salesforce. Guide of the kind: `docs/connectors/crm.md`. Choose it in `moonshine.settings.yaml`, under `connectors:`, with `crm: salesforce`.

## What it reaches

- The REST API of the instance, over HTTPS, at the instance's own address, read with SOQL queries:
  - `POST <address>/services/oauth2/token`: the OAuth 2.0 client credentials flow of an external client app. The consumer key and the consumer secret give a short access token. The token is kept in memory only and asked again once when Salesforce answers 401.
  - `GET <address>/services/data/<version>/query?q=<SOQL>`: one page of records, `{ totalSize, done, nextRecordsUrl, records }`.
  - `GET <address>/services/data/<version>/query/<locator>`: the next page. The locator at the end of `nextRecordsUrl` is the cursor the connector answers as `next`. For people it is prefixed `contact:` or `lead:`.
  - `GET <address>/services/data/<version>/sobjects/<object>/describe`: the fields this user sees. A list of people asks it once for its object, for the two fields below that many organisations hide; the test asks it for the first of them, and when Salesforce refuses a field.
- No redirect is followed: it could carry the secret to another host.
- With no key at all, it answers from `recorded/replies.json` (invented replies) and calls nothing. A key that is there and does not hold (cut short, no address, an address that is not Salesforce's) is refused at every call, and never brings an invented person.

## The settings

Set them in `moonshine.settings.yaml`, under `connector_settings: crm: salesforce:`. No secret goes there.

| setting | default | what it does |
|---|---|---|
| `address` | (none; else the environment's `MOONSHINE_SALESFORCE_URL`) | the address of the Salesforce, in any of the forms below |
| `api_version` | `v68.0` | the REST API version in the paths |
| `lead_people` | no | yes: Leads are people too, listed after the Contacts |
| `needs_state` | `open` | `all`: listNeeds with no state reads closed Opportunities too (`state: "open"` always reads open ones only) |
| `history` | yes | no: a person's history (Task and Event) is not read |
| `own_account_id` | (none) | the Id of the agency's own Account: that client answers `own: true` |
| `<role>_object` | the table below | another object for a role, for example `person_object: Candidate__c` |
| `<role>_<field>` | the table below | another field, for example `person_title: Job_Title__c`, `need_client_name: Client__r.Name` |

A name that is not a plain object or field name stops the connector from loading. So does a name of a birth date, a gender or an age: the connector never reads those.

## The key

The key is the consumer key and the consumer secret of an external client app, joined by `|`. It is typed in the Connect window, which has a box for each and joins them; else it comes from `MOONSHINE_KEY_CRM_SALESFORCE`. The Connect window also has a box for the address. An address typed there comes first in the key (`<address>|<consumer key>|<consumer secret>`) and wins over the setting. The key is never logged, never answered and never written to a file. The secret is sent only in the body of the token request, and only to an https address ending in `.my.salesforce.com`.

The address of any page of the Salesforce will do (`address.ts`), typed with or without `https://`:

| typed | used |
|---|---|
| `https://<name>.my.salesforce.com` | the same |
| `https://<name>.lightning.force.com/...`, where the app opens | `https://<name>.my.salesforce.com` |
| `https://<name>.my.salesforce-setup.com/...`, where Setup opens | `https://<name>.my.salesforce.com` |

`<name>` keeps its second part: `--uat.sandbox` for a sandbox, `-dev-ed.develop` for a Developer Edition. Anything else is refused before any call: `http`, an IP address, a port, a user name in the address, `login.salesforce.com`, another site.

How to make it at Salesforce, as the Connect window says it step by step. Salesforce has turned off the making of connected apps in every account, and only its support can turn it on; a connected app that exists still works here, as the token request is the same.

1. Open Salesforce and copy the address of the page.
2. Setup, Apps, External Client Apps, External Client App Manager, **New External Client App**. Any name, your e-mail.
3. Open the section **API (Enable OAuth Settings)**, which is closed, and tick **Enable OAuth**. Callback URL `https://localhost/callback`, which is required and never used. OAuth Scopes: pick `Manage user data via APIs (api)` on the left and press the arrow between the two lists.
4. **Flow Enablement**: tick **Enable Client Credentials Flow**, confirm with **OK**, then **Create**.
5. Policies, Edit, open **OAuth Policies**, which is closed: tick **Enable Client Credentials Flow** again, and fill in **Run As (Username)**. Its hint asks for an email address, but it wants the Salesforce username, which looks like one and can be another address: Setup, Users lists it. Save. Then make the field Email Opt Out visible to that user, as said below.
6. Settings, open the section **OAuth Settings**, which is closed, then **Consumer Key and Secret**. A new browser tab opens, "Verify Your Identity": Salesforce e-mails a code to type under "Verification Code". The page then shows "Key" and "Secret", each with its own "Copy". Other people's guides say that a new app can take about 10 minutes to work.

Every call has the rights of the Run As user. An administrator can name their own account (tried on a test account); any other user needs:

- `API Enabled`
- Contact: Read. Saving a person in Salesforce is not built; the day it is, this user will need Create too
- Account: Read
- Opportunity: Read
- Lead: Read, only with `lead_people`
- Access Activities, for a person's history

Email Opt Out is a field and not a permission, and Salesforce hides it from the Run As user by default (seen on a Developer Edition). Hidden, the copy goes on, but nobody new shows as "No e-mail": a recruiter can write to a person who opted out. A mark brought by an earlier copy stays. To show it:

1. Setup › Object Manager › Contact › Fields & Relationships › Email Opt Out › **Set Field-Level Security**.
2. Tick **Visible** for the profile of the Run As user, and save.
3. With `lead_people`, the same under Object Manager › Lead.
4. In Moonshine, copy again.

Do Not Call is hidden the same way and is shown the same way. It blocks nothing in Moonshine, so the test does not name it.

Records that sharing rules hide from this user are missing without any error.

## What the test does

It signs in again, then reads one Contact, one Account and one Opportunity (one Lead too with `lead_people`), each with the very fields the copy asks for. No row is no failure. It is connected only when each was read. Then it asks `Organization` for the account's name; when Salesforce refuses to say, the host is shown, and that never fails the test. Last, it asks for the description of Contact (of Lead too with `lead_people`). When that does not show Email Opt Out, the test still passes and answers `hidden: ["Email Opt Out"]`: the window says so above "Copy now". A description that cannot be read is not "hidden": nothing is said. A sandbox and a Developer Edition are marked as test accounts, told by `Organization` or by the host.

| what happened | the answer |
|---|---|
| an object cannot be read (400 `INVALID_TYPE`) | `refused`, `missing: ["Account: Read"]`; the others are still read, and `read` names them |
| a field is hidden (400 `INVALID_FIELD`) | `refused`, `missing: ["Contact: Title"]`, by comparing with the object's description; `Contact: Read` when that does not tell |
| the token is refused | `refused`, with the mark below when Salesforce says which part is wrong |
| 403 `REQUEST_LIMIT_EXCEEDED` | `rate-limited`, with no time: Salesforce documents none |
| 5xx, or no answer | `unavailable` |
| 403 `API_DISABLED_FOR_ORG` | failed with no code and the mark `no-api`: this Salesforce has no access to the API |

A token refused, a limit or no answer ends the test and is what is told, whatever was found missing before.

The marks name what to fix in the Connect window:

| mark | what is wrong | Salesforce's token answer |
|---|---|---|
| `address` | the address is missing or is not a Salesforce's; or this app has no token there | `invalid_grant`, "request not supported on this domain" |
| `id` | the consumer key, or the app is less than 10 minutes old | `invalid_client_id` |
| `secret` | the consumer secret | `invalid_client` |
| `run-as` | step 5: the flow is not ticked under Policies, or there is no Run As user | `invalid_grant`, "no client credentials user enabled" |
| `no-api` | nothing in the window: it only says that this Salesforce gives no access to its API | none: the token is given, and the first read is refused |

Any other token answer is a plain refusal with no mark. A change under Policies counted within seconds, so the window asks nobody to wait after one. Creating a Contact and Access Activities are not tested, so they are never named as missing or as read.

## What is mapped to what

Every object and field is in one table, `OBJECTS` at the top of `index.ts`. The settings above override it.

| Moonshine | Salesforce |
|---|---|
| person `id`, `name`, `headline`, `email` | Contact `Id`, `Name`, `Title`, `Email` |
| person `noEmail` | Contact or Lead `HasOptedOutOfEmail` ("Email Opt Out"), setting `person_no_email` or `lead_no_email`; null when this user does not see it |
| person `noCalls` | Contact or Lead `DoNotCall` ("Do Not Call"), setting `person_no_calls` or `lead_no_calls`; the same |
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

Here only the status decides, and `REQUEST_LIMIT_EXCEEDED` with a 403: any other `errorCode` changes nothing. The error message carries the status and the `errorCode`, never Salesforce's `message`, because a message may quote a record.

## What is not built

- **Phone, owner and last change of a Contact, and the stage name and close date of an Opportunity.** The contract has no field for them, so they are not read. A need's state comes from `IsClosed` and `IsWon`, not from `StageName`.
- **Skills** are always empty, and a position has no dates: a standard Contact has neither.
- **views() and viewPeople().** Salesforce's list views answer the columns each view chooses, so they do not map cleanly onto the person shape. The People page shows its own views only.
- **Writes** (writeCandidate): this connector only reads.

## Tried on a Salesforce on 24 December 2026

The live check (below) was run on a new Developer Edition that held no Contact, Account or Opportunity. It only read. What Salesforce answered:

- The right key, its address typed as the browser shows it (`lightning.force.com`): a token, then 200 for one Contact, one Account and one Opportunity, each an empty page. `Organization` answered with its three fields, and the edition is written `Developer Edition`.
- The secret with its last character changed: 400 `invalid_client`. The consumer key with its last character changed: 400 `invalid_client_id`.
- **Enable Client Credentials Flow** not ticked under Policies: 400 `invalid_grant`, "no client credentials user enabled".
- Run As the person's own administrator account: connected. Run As the account's built-in integration user: connected too.
- Run As a user of the Chatter Free licence: a token, then 400 `INVALID_TYPE` for each of the three objects, and 404 `NOT_FOUND` for the description of Contact.
- The words of the six steps are those of its screens.

Not met, so not proven: a record read (the account was empty), the paging, a person's history, one right missing out of three, a hidden field, a flow ticked with no Run As user, an app asked for a token at another address, the limit, a Salesforce without API access, a key tested in the first minutes of a new app. Nor the connection made on Moonshine's own screen: the live check ran the connector's test.

## Checked against Salesforce's guides on 10 December 2026, and again on 24 December 2026

Checked on 24 December 2026:

- From Salesforce's own guides, version 68.0: v68.0 is the current version, making a connected app is off by default, `REQUEST_LIMIT_EXCEEDED` and `API_DISABLED_FOR_ORG` (REST API guide), the fields `Name`, `IsSandbox` and `OrganizationType` of `Organization` (Object Reference), and the host names of a sandbox and a Developer Edition (Identity guide, Enhanced Domains, read through search results only).
- From other people's guides only, because Salesforce's help pages gave no text: the order of the six steps, followed since (above) ([AWS](https://docs.aws.amazon.com/connect/latest/adminguide/real-time-data-integration-credentials.html), [AWS Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-managed-salesforce-oauth2-setup.html) and [an independent guide](https://www.samarthahuja.org/blogs?post=external-client-apps-in-salesforce)), and the token errors and their two sentences (the same independent guide). Of these, "request not supported on this domain" alone was not met since.
- `HasOptedOutOfEmail` and `DoNotCall`, added on 25 December 2026: standard true or false fields of Lead and Contact (Object Reference, read through search results only). On a Developer Edition, `describe` of Contact showed neither. The way to make them visible, above, was followed there on the same day; no copy was read since.
- Assumed, with no page to cite: that the Setup host shares the name of the `my.salesforce.com` one. The Lightning host does.

The first check, of 10 December, was made for v62.0 and read these sources:

Salesforce's public guides as PDF, read as text (version 68.0, Winter '27):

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
2. Only documented signs decide an error. An ended session is told by status 401 alone; the limit by 403 with `REQUEST_LIMIT_EXCEEDED` (a 429 is read as rate-limited too, as a second path); a refusal of the token request by its status, whatever its body (before, a 400 there was a refusal only with the codes `invalid_client`, `invalid_grant`, `invalid_client_id` or `unauthorized_client`, else `invalid`); an unknown `errorCode` changes nothing, the status decides. The token answer of the recorded replies has the seven fields of the real one.

What could not be read, so is not confirmed:

- The help article "OAuth 2.0 Client Credentials Flow for Server-to-Server Integration" (https://help.salesforce.com/s/articleView?language=en_US&id=sf.remoteaccess_oauth_client_credentials_flow.htm&type=5) is drawn by script and gave no text. The grant value `client_credentials` and the content type `application/x-www-form-urlencoded` came from general knowledge of OAuth 2.0; the test account took them.
- These shapes of `recorded/replies.json` were not found in the readable guides. They are kept because a test needs a body, and the code decides no error word on them: the 401 body with `INVALID_SESSION_ID` and the message "Session expired or invalid"; the message "TotalRequests Limit exceeded." of the 403 limit body; the 503 body with `SERVER_UNAVAILABLE`; and a missing parent record written as `"Account": null`. A 429 status is not in the guides either.

A name that differs at one agency can be set in the settings without a code change.

## Tests

- `pnpm run test:connector crm salesforce`: the contract tests, on the recorded replies.
- `node --test connectors/crm/salesforce/salesforce.test.ts`: the mapping, the paging, each error, the token, the key never leaving, the settings.
- `node --test connectors/crm/salesforce/connection.test.ts`: the keys and addresses accepted, what the test reads and says, the live check.
- `node --test connectors/crm/salesforce/connect-window.test.ts`: the steps, the boxes, the copied text, what each answer marks, and that the window and `address.ts` accept the same addresses.
- `node connectors/crm/salesforce/live-check/shapes.ts`: the live check. It needs a key in `MOONSHINE_KEY_CRM_SALESFORCE`, and calls nothing without one. It only reads, and prints the names and types of fields, statuses and error words: never a value, an address or a key.
- `node scripts/check-invented.ts connectors/crm/salesforce`: the names of the recorded replies.
