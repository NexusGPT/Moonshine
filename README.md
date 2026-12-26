<p align="center">
  <img src="docs/assets/readme/banner.jpg" width="830" alt="Moonshine. Recruiting software you can truly own.">
</p>

<p align="center"><b>Recruiting software you can truly own.</b></p>

<p align="center">Open source. Free to self host. Works with any CRM.</p>

<p align="center">MIT licence &nbsp;·&nbsp; Node 22.18 or later &nbsp;·&nbsp; No API key needed to start</p>

## What is it, and who is it for

Moonshine is a recruiting app for staffing agencies. A recruiter turns a job text into a need with weighted criteria, searches for people in the CRM and outside it, reviews them, writes to them and follows the replies. An agency owner runs it on their own server and sets its CRM connector, its stage names and its rules of contact in one settings file.

For the builder who forks it: every outside service sits behind a connector you choose in one settings file, and every AI step is a folder with its prompt, its formats and its test cases.

<p align="center">
  <img src="docs/assets/readme/plate-home.jpg" width="830" alt="Home, with invented demo data: open needs, people selected per week, the outreach funnel, recent needs and tasks.">
</p>

<p align="center">
  <img src="docs/assets/readme/plate-need.jpg" width="830" alt="A need: its funnel, and its people ranked with a score.">
</p>

<p align="center">
  <img src="docs/assets/readme/plate-calibrate.jpg" width="830" alt="The criteria of a need: the must-haves, the weighted criteria, and how the score of one person is computed.">
</p>

<p align="center"><sub>The screens show invented demo data. A new installation starts empty; "Explore the demo" opens an invented agency in the browser, and saves nothing.<br>The banner and the top of the app's screens show Caspar David Friedrich's Moonrise over the Sea. The sign-in page shows his <a href="https://www.metmuseum.org/art/collection/search/438417">Two Men Contemplating the Moon</a> (The Metropolitan Museum of Art, Open Access). The paintings around the screens are night scenes by James McNeill Whistler. All are in the public domain.</sub></p>

## Run it

Two ways. Both start empty and need no key.

**With a container tool.** You need Node 22.18 or later, [pnpm](https://pnpm.io/installation), and Docker or Podman, running.

```bash
pnpm run up
```

The first start writes its secrets into `.env` (git ignores it; the values are never printed), starts the app and a Postgres 17 from `docker-compose.yml`, runs the database steps, then prints the setup code of the first account and `Moonshine is open at http://localhost:4000`. Stop it with `pnpm run up --down`; the data stays in its volume.

The first screen asks for that setup code: only someone who can read the app's output may make the first account. The code works once. Until there is an account, each start of the app makes a new one, and `docker compose -p moonshine logs app` shows it again.

**With your own Postgres.** You need Node 22.18 or later, pnpm and a Postgres server.

```bash
pnpm install
createdb moonshine
DATABASE_URL=postgres://localhost:5432/moonshine pnpm start
```

`pnpm start` builds the screens with Vite, then starts the app. The first start applies the database steps, writes no record, and listens on `http://127.0.0.1:4000` (set `PORT` for another port). No `createdb` on your machine? Create the database named moonshine with any SQL client. Stop the app with Ctrl+C. Its log names only the database statements that fail or are slow; `MOONSHINE_SQL_LOG=1` writes them all.

The app runs its database steps only on a Postgres of this machine (`localhost` or `127.0.0.1`). For one on another machine, set `APP_MIGRATE_ALLOW_REMOTE=1` too.

To keep your settings, write them in the file `.env.local`, one `NAME=value` a line: `pnpm start` reads that file, and not `.env`, which is for the containers. Put `APP_KEYS_SECRET` in it, 32 random bytes in base64 (`openssl rand -base64 32` makes one). Without it, no key can be typed on Connections.

Then open `http://127.0.0.1:4000` (or the port you set). The Welcome screen opens. Create the first account (a password of 10 characters or more, and the setup code if you started it in containers), name your team, and the app opens. If you leave in between, sign in with that account and the team step comes back.

To look around first, press "Explore the demo" on "Name your team", on Home or in the menu of your account. Its people and clients are invented, it lives in the browser and it saves nothing; "Leave the demo" brings you back. For a test database, `node scripts/seed-sample.ts` writes a sample agency of one client, one need and ten invented people into the database `DATABASE_URL` names, as long as it holds no record of its own.

### Open it to your team

- **A web address.** Both ways, the app answers on this machine only (127.0.0.1). Put a reverse proxy with HTTPS in front of its port.
- **`BETTER_AUTH_URL`**: the address your team types, for example `BETTER_AUTH_URL=https://moonshine.example.com`. Sign-in then works from that address only; without it, from `localhost` and `127.0.0.1` only. The invitation e-mails use it too.
- **`MOONSHINE_TRUSTED_PROXIES`**: the address of your proxy, so that the limits on wrong passwords count per person: [connectors/sign-in/local/README.md](connectors/sign-in/local/README.md).
- **`MOONSHINE_LISTEN=all`**: with `pnpm start`, the app then answers on every network of the machine, on its own port and on 3000 and 8080, and asks for a setup code, which it prints in its log. The containers set it themselves. You do not need it for a proxy on the same machine.

These go in `.env` for the containers and in `.env.local` for `pnpm start`. Start the app again to apply them.

### Back up, update, restore

Keep two things together: a dump of the database, and the file that holds the secrets (`.env`, or your `.env.local`). The keys typed on Connections are sealed with its `APP_KEYS_SECRET`: with another one, they cannot be opened and must be typed again.

Back up, from the root of your copy:

```bash
docker compose -p moonshine exec -T db pg_dump -U moonshine -Fc moonshine > ../moonshine.dump
```

Update, after a backup. The start applies the new database steps:

```bash
git pull
pnpm run up
```

Restore, on the version the backup was made with. Put `.env` back first:

```bash
pnpm run up
docker compose -p moonshine stop app
docker compose -p moonshine exec -T db pg_restore --clean --if-exists -U moonshine -d moonshine < ../moonshine.dump
pnpm run up
```

With Podman, write `podman` for `docker`. If your tool has no `compose`, the containers are named `moonshine-app` and `moonshine-db`, for example `docker exec -i moonshine-db pg_dump`.

With your own Postgres, stop the app and use the same `pg_dump` and `pg_restore` on your database; to update, `git pull`, then `pnpm install` and `pnpm start`.

## Prove it

```bash
pnpm test
pnpm run test:connector crm sample
pnpm run cases read-need
pnpm run test:all
pnpm run journeys
```

- `pnpm test`: the repository's rules (`node scripts/check-policies.ts`) and the short tests, which need no database. Green: `fail 0`.
- `pnpm run test:connector <kind> <name>`: the contract tests of one connector. Green: one `pass` line per test, then `all pass` and a hint line for the settings file.
- `pnpm run cases <step>`: the cases of one AI step, through the runner the settings name. With the default canned runner each case prints `replayed, not run`. `node scripts/cases.ts --check-folder <step>` checks the folder itself: `read-need: folder ok, 7 of 7 cases hold`.
- `pnpm run test:all`: every test file. It needs a Postgres on this machine: `DATABASE_URL` names a database on 127.0.0.1 or localhost whose role may create databases, for example `DATABASE_URL=postgres://localhost:5432/postgres pnpm run test:all`. The tests make their own scratch databases beside it and drop them at their end.
- `pnpm run journeys`: the click tests of `journeys/specs/`, in a headless browser, on a copy of the repository and its own scratch database. It prints one `FAIL <journey>#<step>` line for each step that does not pass. `journeys/passing.json` lists the journeys that pass whole on a fresh installation, and the public check runs `pnpm run journeys --passing`.
- Speed limits are reported, not enforced. `MOONSHINE_SPEED_STRICT=1` makes a speed test fail when it misses its limit.

This README is checked too: `node scripts/check-readme.ts`.

## How it is put together

```mermaid
flowchart LR
  subgraph Browser
    S["Screens<br>public/app"]
  end
  subgraph Server["Node server"]
    R["Routes<br>server/app/routes"]
    C["Core<br>needs, people, searches, rules"]
    REG["Connector registry<br>server/connectors"]
    RUN["AI step runner<br>server/ai/step.ts"]
  end
  SET["Settings file<br>moonshine.settings.yaml"]
  STEPS["AI steps<br>ai-steps, one folder per step"]
  DB[("Postgres")]
  subgraph Kinds["Connectors, one folder per kind"]
    K1["crm"]
    K2["people-search"]
    K3["messaging"]
    K4["file-reading"]
    K5["typing-suggestions"]
    K6["company-logos"]
    K7["sign-in"]
    K8["scheduled-jobs"]
    K9["ai-steps runners"]
    K10["email"]
  end
  OUT["Outside services<br>a CRM, a people search, a mailbox, a model"]
  S --> R --> C
  C --> DB
  C --> REG
  C --> RUN
  RUN --> STEPS
  RUN --> K9
  SET --> REG
  SET --> RUN
  REG --> Kinds
  Kinds --> OUT
```

The core never calls an outside service. It calls a connector kind, and the settings file says which connector serves it. Each kind has a written contract in `server/connectors/contracts/` and contract tests in `server/connectors/contract-tests/`.

### The connectors

Ten kinds. **Bold** is the default of `moonshine.settings.yaml`. Every default needs no key.

Four defaults are stand-ins: the two `sample` ones, `dry-run` and `canned`. They answer only in a test database that `node scripts/seed-sample.ts` filled. On your own installation Connections shows them under "Not connected" and they answer nothing, so nothing invented stands among your records. A connector that needs a key answers nothing either until it has one; its recorded, invented replies are for its tests.

| Kind | Connector | What it reaches | Key |
|---|---|---|---|
| `crm` | **`sample`** | invented people, clients and needs in its own files | no |
| | the example CRM connector, in `connectors/crm/` | a real CRM, through a hosted tool | yes |
| | `folio` | an invented CRM: the small example to copy | yes, and an address |
| | `hubspot` | HubSpot's contacts, companies and deals, read only; read once on a live test account that held invented records | yes |
| | `salesforce` | Salesforce's Contact, Account and Opportunity records, read only; connected once to a live test account, which was empty: no record of a live account has been read yet | yes, and an address |
| `people-search` | **`sample`** | the ten invented people of `sample/roster.json` | no |
| | `pdl` | a people data service, searched by its fields; 1 credit for each person found | yes |
| | `renidly` | a people search service; 1 credit for each page of a search, up to 50 people, and for each full profile | yes |
| | `nexus-similar` | people search and similar people, through a hosted tool; 1 credit for each call | yes |
| | `prism` | a people search that takes a plain-English sentence; 1 credit for each person found, and contact details and a fresh copy of a profile use credits too. Connections marks it "Preferred", and its one key connects `prism` for messaging as well | yes |
| `messaging` | **`dry-run`** | nothing: it writes down what it would send | no |
| | `unipile` | your own setup: each member's own LinkedIn and mail accounts, through which the sequences job sends each step; sends only with its live switch on | yes |
| | `prism` | the managed option, marked "Preferred" on Connections; the same key as the people search: each member's own LinkedIn account, signed in on the service's page; the service runs each sequence as a campaign and the Inbox answers through it; sends only with its live switch on | yes |
| `file-reading` | **`builtin`** | PDF, Word and text files, read on this machine | no |
| | `address` | a file reading service at an address you name | yes |
| `typing-suggestions` | **`off`** | nothing | no |
| | `ai-autocomplete` | a service that suggests search fields while you type | yes |
| `company-logos` | **`site`** | the icon of the company's own web site: your server asks that site for it, with no setting to turn on | no |
| | `people-search-lookup` | the company's page in a people search tool; each company costs up to 3 credits of the account | yes |
| `sign-in` | **`local`** | accounts kept in this app's own database | no |
| | `nexus` | the sign-in of a hosting platform in front of the app | no |
| `scheduled-jobs` | **`timer`** | a timer inside the app | no |
| | `caller` | a scheduler outside the app, which calls a route with a shared secret ([how](docs/connectors/scheduled-jobs.md)) | a secret |
| `email` | **`off`** | nothing: an invitation's one-time code is shown once and the team lead hands it over | no |
| | `smtp` | a mail server you name, over TLS; it sends an invitation's one-time code to the invited address | a password |
| `ai-steps` | **`canned`** | nothing: it replays each step's own cases | no |
| | `nexus` | a model, as one hosted task per step | yes |
| | `direct` | any model behind the common chat interface, at an address you name | yes |

A key is typed on Connections, or set on the server: [the names on the server](docs/guides/fork-for-your-agency.md#keys).

Every kind also has an invented test connector, `fixture`, in `server/connectors/fixtures/<kind>/`.

### The AI steps

Nine folders in `ai-steps/`. Each holds its prompt `ai-steps/<step>/prompt.md`, its two formats `ai-steps/<step>/input.schema.json` and `ai-steps/<step>/output.schema.json`, and its cases in `ai-steps/<step>/cases/`.

| Step | What goes in | What comes out |
|---|---|---|
| `read-need` | a client's need: a procurement block, an e-mail or a chat line | the title, the criteria, the supplier conditions, the questions for the client |
| `write-keywords` | a job title and text | the first people search: place, languages, keyword groups, companies, schools, years |
| `check-keywords` | a job text and the terms of a search | keep or drop for each term, with one reason |
| `judge-profile` | one profile, as lines, and the criteria of a need | a status for each criterion with the line behind it, traits, factor marks, a reason line |
| `write-message` | a base text, the person's public facts, the channel, the language | the message and, for a mail, its subject |
| `read-search` | a search sentence as typed | the search criteria, what is set aside, what to evaluate |
| `write-reasons` | the reasons recruiters gave on their choices for one need | at most three additions to criteria and three new criteria |
| `read-reply` | a reply to a message, its thread, the open needs | the kind of reply, the need it concerns, the next step, the language |
| `fit-application` | an applicant's CV lines and the open needs | the one need it fits, with a mark on each criterion |

No input of a step holds a person's age, gender, origin, religion, health or family situation: `pnpm run cases` stops on one.

## Make it yours

**Change a connector.** Open the [settings file](moonshine.settings.yaml). Under `connectors:`, set the kind to the folder name of your connector, for example `crm: my-crm`. Prove it first with `pnpm run test:connector crm my-crm`. Restart. Guide: [docs/guides/write-a-connector.md](docs/guides/write-a-connector.md).

**Change a prompt.** Edit `ai-steps/<step>/prompt.md`. Check the folder with `node scripts/cases.ts --check-folder <step>`, and run the cases with `pnpm run cases <step> --runner <name>` on a runner that calls a model. Guide: [docs/guides/edit-a-prompt.md](docs/guides/edit-a-prompt.md).

**Set up messaging.** Your own setup (`messaging: unipile`) or the managed option (`messaging: prism`): what each needs, what it sends and when, and what the managed option cannot do. Guide: [docs/guides/set-up-messaging.md](docs/guides/set-up-messaging.md).

**Change the brand and the words.** In `moonshine.settings.yaml`: `product` holds the name, the logo and the colours; `roles` the two role names; `stages` the six stage names; `contact_rules` the first rules of contact. Check it with `node server/settings/check.ts`. Restart. Guide: [docs/guides/fork-for-your-agency.md](docs/guides/fork-for-your-agency.md).

## Where things are

- `public/app/`: the screens, TypeScript and CSS, built by Vite (`vite.config.ts`). To change them, run `pnpm run dev` beside a running app: the page updates as you save.
- `server/server.ts`: the server's start. `server/app/`: the core, its routes and its database steps.
- `server/connectors/`: the contract of each connector kind, its contract tests and the invented `fixture` connectors.
- `server/ai/step.ts`: reads an AI step's folder and hands it to the runner the settings name.
- `connectors/`: the connectors, one folder per kind, one folder per connector:
  - `connectors/ai-steps`: `connectors/ai-steps/canned`, `connectors/ai-steps/direct`, `connectors/ai-steps/nexus`.
  - `connectors/company-logos`: `connectors/company-logos/site`, `connectors/company-logos/people-search-lookup`.
  - `connectors/crm`: `connectors/crm/sample`, `connectors/crm/folio` (the small example to copy: a CRM connector written from the guide alone, on recorded invented replies), and the example CRM connector of a real CRM.
  - `connectors/email`: `connectors/email/off`, `connectors/email/smtp`.
  - `connectors/file-reading`: `connectors/file-reading/builtin`, `connectors/file-reading/address`.
  - `connectors/messaging`: `connectors/messaging/dry-run`, `connectors/messaging/unipile`, `connectors/messaging/prism`.
  - `connectors/people-search`: `connectors/people-search/sample`, `connectors/people-search/pdl`, `connectors/people-search/renidly`, `connectors/people-search/nexus-similar`, `connectors/people-search/prism`.
  - `connectors/scheduled-jobs`: `connectors/scheduled-jobs/timer`, `connectors/scheduled-jobs/caller`.
  - `connectors/sign-in`: `connectors/sign-in/local`, `connectors/sign-in/nexus`.
  - `connectors/typing-suggestions`: `connectors/typing-suggestions/off`, `connectors/typing-suggestions/ai-autocomplete`.
- Write a connector: one guide per kind in `docs/connectors/`, starting with [the CRM guide](docs/connectors/crm.md).
- `ai-steps/`: the AI steps, one folder per step: read need, [write keywords](ai-steps/write-keywords), check keywords, judge profile, write message, read search, write reasons, read reply, fit application. How a step works: [docs/ai-steps.md](docs/ai-steps.md).
- `moonshine.settings.yaml`: the settings file of this installation.
- `scripts/`: the commands behind `package.json`, the sample seed and the repository checks. `scripts/up.ts` is the container start.
- `sample/`: the invented sample agency and the invented names for tests.
- `journeys/`: the click tests, one file per journey in `journeys/specs/`. Their state: [docs/TESTS.md](docs/TESTS.md).
- `scan/`: the lists of the private marker scan, `scripts/scan-markers.ts`.
- `docs/`: the rules ([docs/CONTRACT.md](docs/CONTRACT.md)), the connector guides and the [guides](docs/guides/).

## What it deliberately does NOT do

- It sends no message until an administrator turns real sending on, on Connections or on the server (`APP_LIVE_SENDS=on`). With the default `messaging: dry-run` nothing ever leaves the app. With `messaging: unipile` the switch lets the sequences job send the due steps, in the sending hours of the settings file (09:00 to 17:00 Brussels time by default), from each owner's own accounts. With `messaging: prism` it lets each sequence's campaign start and the Inbox's Send answer for real. With it off, every send is a dry run and the screens say so. A people search with a key spends its account's credits on every search, scheduled ones included; the window that takes the key says the cost. It sends no e-mail unless you switch the e-mail connector on, and then only an invitation's one-time code. See [docs/guides/set-up-messaging.md](docs/guides/set-up-messaging.md).
- It stores no gender, birth date or age. No score, search or AI input uses age, gender, origin, religion, health or family situation.
- The core names no vendor. The screens say "CRM"; a product's name stays inside its connector folder.
- With no AI connected, no AI step answers, and the screen says so. A sample answer shows only with the sample agency, and is labelled as one.
- No chat assistant. No hosted public demo. No usage tracking.
- No other database than Postgres.

## What is not built yet

- **AI on more than one model.** Each AI step ran the cases it had on 10 December 2026 once, on one real model, through the Nexus runner: every answer holds in the step's format, and the counts are in `docs/ai-steps.md`. No second model is measured, and the direct runner has answered on a real model for one fixture step only.
- **Live outside services.** Some connectors have answered on their live service. The others are tested on recorded invented answers only, each for a reason named in [docs/connectors/live-proofs.md](docs/connectors/live-proofs.md).
- **Replies in your own setup.** With `messaging: unipile`, a reply stops the person's sequence, but no reply lands in the Inbox, and the Inbox's Send is a dry run. With `messaging: prism`, replies land in the Inbox and Send answers them.
- **Password reset by e-mail.** Not built. The e-mail connector sends an invitation's one-time code and nothing else, and it is tested against a stand-in mail server on the same machine only.
- **Phones.** Every screen has a phone layout. It is checked in a phone-size browser window only, never yet on a real phone.
- **Older click tests that were dropped.** Many older click tests are dropped, each with its reason in [docs/TESTS.md](docs/TESTS.md). What a dropped test checked is not checked today.

## Contributing, security, licence

- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).
- Security: [SECURITY.md](SECURITY.md).
- Licence: MIT, see [LICENSE](LICENSE).
