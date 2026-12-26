# The Messaging connector (kind `messaging`)

A Messaging connector is the folder `connectors/messaging/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`messaging: <name>`). Its contract is `server/connectors/contracts/messaging.ts` (zod shapes); this guide is written from it.

A messaging connector sends nothing for real until real sending is turned on (the connectors of this repository ask `server/connectors/live-sends.ts`: the server's `APP_LIVE_SENDS` when it holds a value, else what an administrator chose on Connections): by default send() answers state "dry-run". channels() lists the channels the connector sends on. Setting up the two that send: [docs/guides/set-up-messaging.md](../guides/set-up-messaging.md).

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, env, db })` that answers it. The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected" }` or `{ state: "failed", reason }`) and the functions below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The functions

### send()

send one message; subject: of an e-mail (without one, its first line); answers dry-run when real sending is off; rate-limited: the account is at a limit and nothing went, the caller asks again later.

- input: `{ channel: text, to: text, text: text, subject: one line of text (optional), account: text (optional) }`: account, the provider's id of the sender's own account (the `connection` row of the member) when the caller knows it
- answer: `{ id: text, state: "sent" or "dry-run" }`

### listThreads()

the conversations, newest first.

- input: `{ since: text (optional) }`
- answer: `{ threads: array of { id: text, with: text, channel: text, last: { … } } }`

### channels() (optional)

optional: the channels this connector sends on (email, a network's messages).

- input: `{  }`
- answer: `array of { id: text, label: text }`

### live() (optional)

optional: whether a send goes for real now (real sending is on); a connector without it sends dry runs only. The sequences job reads it once a run: with real sending off a dry run moves a person to the next step, with it on only a real send does.

- input: `{  }`
- answer: `{ live: true or false }`

### repliedSince() (optional)

optional: whether the person `to` wrote back on this channel since a time; `not-connected` when the connector has no key or no sign-in yet. Before a later step of a sequence the sequences job asks it, from the first real send to the person on: a reply stops the person; a connector without it, or a check that throws, holds the step.

- input: `{ channel: text, to: text, since: time as YYYY-MM-DDThh:mm, account: text (optional) }`
- answer: `{ replied: true or false }`

### connectedWith() (optional)

optional: whether the person `to` is a connection of the account on the network now (an invitation accepted), and whether an invitation of the account to them waits (invited); `not-connected` when the connector has no key or no sign-in yet. A step of a sequence that waits for an accepted invitation goes only once it answers true; a connector without it, or one that answers false, keeps the step waiting (asked once a day). Before an invitation goes for real, the sequences job asks it too: a person already connected gets no invitation (the step counts as done and accepted), one already invited gets none again (the step counts as sent).

- input: `{ to: text, account: text (optional) }`
- answer: `{ connected: true or false, invited: true or false (optional) }`

### reply() (optional)

optional: one message into a thread of the member's own account, sent from that account only; asked again with the same key, the same message, never a second. It sends, so with real sending off it asks nothing and answers a dry run; `not-connected` with no key.

When the connector offers it and events(), the Inbox's Send answers a conversation for real: the conversation must be on the signed-in member's own account (never a colleague's, even one they hold), and its thread at the service is the one a `reply` event named (the events job keeps it with the conversation). A conversation with no thread kept, a sample one and one closed as said no are refused before any request. The message sent is written to the conversation at once. A service that runs campaigns may take the person out of them when the member writes to them directly; the Inbox says so.

- input: `{ account: text, threadId: text, text: text, key: text }`: account, the provider's id of the member's own account; threadId, the service's thread; key, the caller's own (8 to 255 printable characters)
- answer: `{ id: text, state: "sent" or "dry-run" }`

### optOut() (optional)

optional: a person, by their profile address, on the team's own do-not-contact list at the service; asked again, the entry already there. It sends nothing, so it goes with real sending off; `not-connected` with no key.

The list is the agency's own: the service keeps one per customer team, by the key, and an entry applies to that team's sends and campaigns only, never to another company's and never to the service's own use. When the connector offers it, the opt-outs job (`server/app/schedule/opt-outs.ts`) puts each person this app holds as said no on it: a conversation closed as said no, a firm rule of contact on the person, and the CRM's "Do not contact" mark (with a real CRM). Never a sample person. A "no" is recorded in an append-only outbox (`server/app/usecases/outreach/opt-out-outbox.ts`) at the moment it is set, in the same transaction as the "no" itself, and the job also adds each "no" it reads at each tick; it is delivered from there even if the conversation is reopened or the rule taken off before the job runs. An outage, a rate limit or a key that is refused or missing stops the tick, and the rest go at the next one. A refusal of one person's address stops nobody else: it is asked again an hour later, then two, and parked with its reason after three refusals. Nothing takes anyone off the list: removing a "no" in this app leaves the entry at the service.

- input: `{ person: text }`: a LinkedIn profile address
- answer: `{ id: text, list: text (optional) }`: list, the list this very send went to, as listOf() names it (the key the send used), so the job records each entry's own list even when the key changes between two sends

### listOf() (optional)

optional: the do-not-contact list optOut() writes to now, as a short fingerprint of what chooses it (for `prism`, the first 12 hex characters of the key's sha256: never the key); no request; `not-connected` with no key. The opt-outs job keeps it on each entry it sends. When it changes (a test key replaced by a live one, or another team's key), each person sent is sent again to the new list, once; a parked one stays parked.

- input: `{}`
- answer: `{ id: text }`: 6 to 64 hex characters

### signInLink() (optional)

optional: a link where a member signs in their own account (accountId: that account again), with no address of this app called back; not-found when that account is not there any more (asked again without it, the member signs in anew); not-connected with no key.

- input: `{ member: text, accountId: text (optional) }`
- answer: `{ id: text, url: text (https), expiresAt: text }`

When the connector offers it and readSignInLink(), a member's LinkedIn sign-in on Connections uses its link, and reads it with readSignInLink() until it is used or expires: no callback address is needed.

### readSignInLink() (optional)

optional: whether a sign-in link was used, and the account it signed in; not-connected with no key.

- input: `{ id: text }`
- answer: `{ state: "pending" or "used" or "expired", accountId: text or null }`

### events() (optional)

optional: one page of what happened after the event `after`, oldest first; `after` of the answer is the one to ask with next; not-connected with no key.

- input: `{ after: text (optional) }`
- answer: `{ events: array of event, after: text or null, more: true or false }`
- an event: `{ id, at, type: "reply", accountId, threadId, messageId, from: { name, profileUrl }, text, optOut, meaning?, sent? }` (meaning: how the service read the reply, one of interested, later, constraint, referral, elsewhere, wrong-person, declined, opt-out or automatic; the Inbox shows it in words until the reply is answered, and nothing when it is left out; sent: `[{ id, at, text }]`, the messages the service itself sent into that thread, such as the steps of a campaign, which the Inbox then shows in the conversation; never what the member wrote elsewhere), `{ id, at, type: "account", accountId, state, reason, linkId? }` (state: one of the connection states; linkId: the id of the sign-in link the account was signed in with, when it came through one, so the app connects the member's row even after a restart), `{ id, at, type: "reply-unread", accountId, threadId, messageId, from }` (a reply named but not read yet: ask again), `{ id, at, type: "campaign-person", campaignId, personId, done, state, reason, accepted? }` (done: the steps that went; state: going, replied or ended; reason: why they ended, in words, `said no` when they asked not to be written to; accepted: whether they accepted the invitation, which the sequence's figures count), `{ id, at, type: "send", accountId, messageId, state, reason }` (a message this app sent, by the id reply() answered; state: sent, waiting, failed or unknown; reason: why, in words for its sender: the Inbox shows it under the message until it went) or `{ id, at, type: "other", name }`.

### Campaigns (optional)

For a service that runs a campaign of steps itself. Each is optional; not-connected with no key.

Starting, filling and resuming a campaign send messages, so they obey real sending as send() does: with it off they ask nothing and answer a dry run, `{ id, state: "dry-run" }`. A pause, a stop and a removal only send less, so they always go.

- `ensureClient({ name })` -> `{ id }`: the client of this name, made when there is none.
- `ensureRole({ clientId, title, description, mustHaves, important?, niceToHave?, key })` -> `{ id }`: a role at a client. The job title is the first must-have, then the need's own criteria, by importance (at most 20 lines of 500 characters each). A criterion changed after the role was made is not sent again; asked again with the same key and values, the same role.
- `startCampaign({ roleId, accountId, name, steps, schedule?, key, metadata? })` -> `{ id, status }`: asked again with the same key and values, the same campaign; sent from the member's own account `accountId`; steps are `{ type: "invitation" }` and `{ type: "message", text, delayHours }`, a text's `{variable}` filled from each person's variables; schedule `{ timezone, days, start, end }` the hours it sends in; asked again with the same values, the same campaign.
- `addPeople({ campaignId, people: [{ person, variables? }] })` -> `{ added: [{ id, person }], skipped: [{ person, reason }] }`: `person` is a profile address; another is skipped and never sent, and with none the call is refused. A skipped person's `reason` is one of these words when the service gives one: `said-no` (they asked not to be contacted: the core stops them for good), `in-another-campaign` (the core asks again a day later), `missing-values`, `text-refused`, `not-a-profile`, `already-in`; any other is the service's own. The core does not ask again for a refusal that cannot change by itself until the sequence or the person's values change.
- `setCampaignStatus({ campaignId, status })` -> `{ id, status }`: active, paused or stopped (final).
- `setCampaignSchedule({ campaignId, schedule })` -> `{ id, status }` (optional): the days and hours the campaign sends in from now on, in place of those it had. The sequences job asks it when "Weekdays only" or the firm's sending hours changed since; a connector without it keeps a campaign on the hours it started with.
- `findCampaigns({ metadata })` -> `{ campaigns: [{ id, status, metadata }] }`: every campaign that keeps each pair of this metadata (none given: every campaign).
- `readCampaign({ campaignId })` -> `{ id, status }`: a campaign's status now.
- `listPeople({ campaignId })` -> `{ people: [{ id, person, active, done, state, reason, accepted?, joinedAt }] }`: every person of a campaign, every page, and where each stands; unavailable rather than a part of them.
- `setDailyLimits({ accountId, invitations, messages })` -> `{ invitations, messages }`: the most the account sends a day, changed only where it differs; the answer is what is in force. It sends nothing, so it goes with real sending off.
- `restsUntil({ accountId })` -> `{ until }` (optional): when an account the network asked to slow down sends again, or null when it is not resting. It changes nothing. Connections shows it on the member's own account, and the people of its sequences read why they wait.
- `removePerson({ campaignId, personId })` -> `{ id, status }`: `personId` is an id of `added`.

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector has no key or no sign-in yet: open Connections
- `refused`: the outside service refused the key or the request
- `unavailable`: the outside service did not answer in time
- `rate-limited`: the outside service asks to wait before the next call
- `not-yet`: the person cannot get this yet (on a network: not a connection): the same send may work later
- `not-found`: no record with this id
- `invalid`: the input does not have the contract's shape

## Prove it

`pnpm run test:connector messaging <name>` prints one line per test, then `all pass` and the settings line to set. The fixture `server/connectors/fixtures/messaging/` is the smallest connector that passes: copy it to start.
