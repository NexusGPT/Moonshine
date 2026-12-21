# Connectors proven on their live service

Every connector is tested on recorded, invented replies. This page lists the connectors that were also called once on
their real service, with what was sent and what came back. No real person's data is in a call or in a result here.
A connector that is not listed in the first table has not run against its live service yet; the second table says why.

## Proven

| Connector | Date | The call | The result |
|---|---|---|---|
| `people-search/prism` | 9 and 10 December 2026 | one search for 1 person; the connection test | a person in the contract's shape in 22 s; connected |
| `messaging/prism` | 21 December 2026 | on a test key of the service (invented people, simulated LinkedIn accounts; real sending off, so nothing was sent): the connection test; one page of events; one page of conversations | connected in 1.0 s; 41 events (replies, account states, campaign moves) in 7.8 s and 5 conversations in 0.3 s, each answer in the contract's shape |
| `people-search/renidly` | 10 December 2026 | the connection test; searches on the criteria of two needs | connected; people in the contract's shape |
| `ai-steps/nexus` | 10 December 2026 | one step, sent to the real service | an answer in the step's output format |
| `ai-steps/direct` | 10 December 2026 | the fixture step `fixture-echo`, 3 cases, on a hosted small chat model | 3 answers in the step's output format in 5 s; see the note below |
| `typing-suggestions/ai-autocomplete` | 10 December 2026 | the connection test; one suggestion for an invented sentence | connected in 1.8 s; 1 suggestion in 1.3 s |
| `file-reading/address` | 10 December 2026 | the connection test, which sends a small invented text file | connected in 0.2 s; a wrong token is refused |
| `company-logos/site` | 10 December 2026 | the icon named by one public web site | a PNG of 1,313 bytes in 0.3 s; no request is made for a company with no site |

Note on `messaging/prism`: the proof read and sent nothing. A send, a campaign started and a do-not-contact entry have not run
from this repository against a real LinkedIn account.

Note on `ai-steps/direct`: the connector reached the model and took its answers. The three cases of `fixture-echo`
did not pass on a real model: the model repeated the whole message it was sent, where the cases expect the text alone.
The fixture's prompt was written for the stand-in and needs one clearer sentence.

## Not proven yet

| Connector | Why |
|---|---|
| `crm/hubspot`, `crm/salesforce` | written against each vendor's public documentation; no test account has been used |
| the connector of one agency's own CRM (its folder under `connectors/crm/` carries the product's name) | reads that agency's CRM; it has not run from this repository |
| `messaging/unipile` | needs the address of an account; a proof may read, and must send no message |
| `email/smtp` | a proof would send an e-mail; none is sent |
| `people-search/pdl` | a paid search; it is switched off where these proofs run |
| `people-search/nexus-similar` | needs a search tool of an organisation on the service; none is set here |
| `company-logos/people-search-lookup` | spends people-search credits; its paid switch is off |
| `sign-in/nexus` | needs a copy hosted behind the service's own sign-in; none exists yet |
| `scheduled-jobs/caller` | is called by an outside scheduler; none is set |

The connectors `sample`, `folio`, `canned`, `dry-run`, `off`, `builtin`, `local` and `timer` call no outside service.
