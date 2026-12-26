# Set up messaging

Moonshine writes to people on LinkedIn (and by e-mail, in your own setup) through one messaging connector. An administrator picks it on Connections; until then the one `moonshine.settings.yaml` names under `connectors:` is in use. Three choices:

| Connector | What sends | Who signs in |
|---|---|---|
| `dry-run` (the default) | nothing: every send is written down as a dry run | nobody |
| `unipile` | your own setup: Moonshine's sequences job sends each step from the sequence owner's own account | each member, their own LinkedIn and mailbox |
| `prism` | the managed option: the service runs each sequence as a campaign from the owner's own LinkedIn account | each member, their own LinkedIn |

A pick on Connections counts at once. Restart after you change the settings file.

## Real sending

Nothing is sent for real until real sending is on. It starts off, and every send is then a dry run: nothing leaves the app, and the screens say "dry run". Turn it on only once each member has connected their own account and the sequences say what you want sent: running sequences start writing to people within minutes, in your sending hours.

- **On Connections**, an administrator turns on the "Real sending" switch under the messaging row, then confirms with "Turn it on". Turning the switch off stops it, and pauses at once what the service still sends by itself.
- **On the server**, `APP_LIVE_SENDS` in the environment decides instead, and no screen can change it: exactly `on` is on, any other value is off. Leave it absent or empty to decide on Connections.

It is read at each send, so a change counts from the next one on.

What a switch never holds back: pausing or stopping a campaign, taking a person out of one, an account's daily limits and a do-not-contact entry. They send nothing, so they always go.

## Your own setup: `messaging: unipile`

1. An administrator opens Connections, picks Unipile under Network messages, and types the account's address and access token. They can be set on the server instead: `APP_UNIPILE_DSN` and `APP_UNIPILE_API_KEY` (or the key alone in the file `APP_UNIPILE_KEY_FILE` names). What is typed on Connections wins.
2. Set `APP_PUBLIC_URL` to the app's public address, for example `https://moonshine.example.com`: the service reports each member's sign-in to it. Unset, the request's own address is used, and a sign-in started from this machine or a private network is refused, since the service could never call back. With the address and token set on the server, set `APP_UNIPILE_NOTIFY_SECRET` too: any long random text, which signs that address.
3. Each member opens Connections and connects their own LinkedIn (and mailbox) on the service's sign-in page. The card for it shows once messaging is connected, and the administrator is offered the sign-in right then. The app tests each account right after its sign-in, then every hour. A step goes only from its owner's own account, never a colleague's.
4. Turn on real sending (above).

At each tick of the timer (every `timer.every_minutes` of the settings file, 5 by default), the sequences job sends the steps that are due, in the sending hours of the settings file (`sending_hours`; 09:00 to 17:00 Brussels time by default; weekdays only while that rule of the sequence is on), at most one step a person a tick. A later step goes from the same account as the steps before it. A step is held, with its reason on the Sequences screen, when the rule "Ask me before each send" is on, when a rule of contact refuses the person (do not contact in the CRM, a rule of contact, said no, contacted too recently), when the team's daily limit for the channel is reached, or while an invitation waits to be accepted. Before each later step the job asks the account whether the person wrote back; one who did is stopped.

What your own setup does not do yet: replies do not land in the Inbox, and the Inbox's Send is a dry run. Answer on LinkedIn or in your mailbox.

## The managed option: `messaging: prism`

1. On Connections, an administrator presses Connect on the people search or on the messages, picks Prism, which is listed first and marked "Preferred", and types the key. One key serves both, so connecting one connects the other too, unless another service is already in use there. A key changed later changes for both, unless you gave them two different keys. The key can be set on the server instead: `APP_PRISM_API_KEY`, or alone in the file `APP_PRISM_KEY_FILE` names (default `~/.app-secrets/prism.key`).
2. The people search works from then on, and its row shows the credits left. When a recruiter adds or skips a person a search found, Prism is told that the person fits or does not, so the next pages bring more like the ones who do. The reason typed for a skip is never sent.
3. Each member opens Connections and connects their own LinkedIn on the service's own sign-in page. The card for it shows once messaging is connected, and the administrator is offered the sign-in right then. No public address is needed: nothing calls the app back. A sign-in finished while the server restarted is still applied.
4. Turn on real sending (above) for messages to leave: a campaign starts, takes people and resumes; the Inbox's Send answers for real. The people search needs no switch: a key is enough.

To stop: "Change" on the row, Prism, then "Stop using it". Its running campaigns are paused at once, and the timer asks again for one that did not answer. The people search and the messages are stopped one by one. The key stays kept, so connecting again needs no typing.

At each tick of the timer:

- **Sequences.** Each sequence's campaign is put right from what the service holds: first paused or stopped where it should be, then the people no longer wanted are taken out. Only with real sending on, and only while nothing holds the sequence: its client, role and campaign are made once, the people wanted join, and a paused campaign resumes. The team's daily limits are set on the owner's account. The service then sends each step itself, in the sending hours the campaign started with (`sending_hours` of the settings file; weekdays only while that rule of the sequence is on).
- **What happened.** The service's events are read: replies land in the Inbox, an account signed out shows on Connections and the Team screen, and each person's line on the Sequences screen shows the steps that went.
- **Said no.** Each person who said no here goes on your team's own do-not-contact list at the service: a conversation closed as said no, a rule of contact on the person for the whole firm, and the CRM's "Do not contact" mark with a real CRM. The list is your agency's alone, never another company's. A "no" is kept from the moment it is set until the service has it, even if the conversation is reopened or the rule taken off before then. If the service refuses one address, the others still go; that one is asked again an hour later, then two, and set aside with its reason after three refusals. The list belongs to the key's team: when you change the key (a test key replaced by the live one), each person already sent is sent again to the new key's list, once. A person who asks in a reply not to be contacted is put on it by the service, and their sequence stops. Nothing ever takes anyone off it.

In the Inbox, Send answers a conversation for real when it is on your own LinkedIn account and a reply of the person came in through the service: that reply links the conversation to its thread. It is refused, in words, for a colleague's conversation and for anyone a send would refuse (a rule of contact, said no, the CRM's mark). Writing to someone yourself takes them out of their sequence.

Known limits of the managed people search (`people-search: prism`):

- "Find similar" checks one spoken language before anything is paid. With two or more languages, it checks them after: a person who speaks none of them is paid for, then left out. A script ("Chinese - Simplified") is checked as the language only: profiles list the language, not its script.
- "Find similar" takes at most 25 places, each town counting once with each country. More is refused, with words saying to narrow them.
- "Find similar" leaves out everyone its need already holds: the need's own list and every search under it.
- At most 1,000 people can be left out of a search by name. When there are more, the 1,000 found most recently are; the others may come back, paid for, and are then left out.

What the managed option cannot do:

- LinkedIn only: no e-mail step and no paid message.
- A sequence starts with an invitation, with no note; then messages only, at most 10.
- No "Ask me before each send": a sequence with that rule on does not run.
- The steps of a started sequence stay as they are.
- A sequence needs a need, and the need a client.
- The team's daily limits apply, up to the most the service allows an account a day.
- A campaign keeps the sending hours it started with. After you change `sending_hours`, only campaigns started from then on follow it, though the Sequences screen shows the new hours on every sequence.
