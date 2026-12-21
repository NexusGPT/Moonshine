# Contributing to Moonshine

Thank you for sending a change. One page, four rules.

## 1. Run the checks before a pull request

From the root of your copy:

```bash
pnpm test
pnpm run test:connector -- <kind> <name>
pnpm run cases -- <step>
node scripts/check-readme.mjs
```

- `pnpm test` runs the repository's rules (`node scripts/check-policies.mjs`, one PASS or FAIL line per rule of [docs/CONTRACT.md](docs/CONTRACT.md)) and the short tests, with no database. Green: `fail 0`.
- Changed a connector: run its contract tests, for example `pnpm run test:connector -- crm sample`.
- Changed an AI step: check its folder with `node scripts/cases.mjs --check-folder <step>` and run its cases.
- `pnpm run test:all` runs every test file. It needs a Postgres on this machine named by `DATABASE_URL`; the tests make and drop their own scratch databases there.
- `pnpm run journeys` runs the click tests in a headless browser.
- `scripts/scan-markers.mjs` counts private markers by class: keys, outside e-mail addresses, phone numbers, pictures not on the allow list and more. Every class it can read must count 0. A few classes read a private list of the maintainers: on your machine they show n/a and the command exits 1.
- Speed limits are reported, not enforced, unless `MOONSHINE_SPEED_STRICT=1`.

## 2. Invented data only

Every person, company, e-mail address and phone number in a file, a test or a picture is invented. Use the reserved domains `example.com`, `example.org` and `example.net`. A test data file says "invented" in its first lines. Never a real client, a real candidate or a real colleague. The scan stops a change that breaks this.

## 3. Where things live

- A connector is a folder `connectors/<kind>/<name>/`. Its contract is `server/connectors/contracts/<kind>.mjs`; its guide is `docs/connectors/<kind>.md`. A change to a connector stays inside its folder and the settings file. See [docs/guides/write-a-connector.md](docs/guides/write-a-connector.md).
- An AI step is a folder `ai-steps/<step>/`: its prompt, its input and output formats, its cases. See [docs/guides/edit-a-prompt.md](docs/guides/edit-a-prompt.md) and [docs/ai-steps.md](docs/ai-steps.md).
- The core names no vendor. A product's name stays inside its connector folder.

## 4. No secret in a file

A key comes from the environment or from the Connections screen. Never in the settings file, never in a connector folder, never in a test.

A weakness goes through [SECURITY.md](SECURITY.md), not through a public issue.
