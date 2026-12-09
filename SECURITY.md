# Security

## Report a weakness

Open a private security advisory on this repository: the Security tab, then "Report a vulnerability". Only the maintainers read it. Do not open a public issue and do not post the details anywhere else.

Say what you found, where (file and line, or the route), how to reproduce it, and what an attacker gains. Use invented data in your example.

We answer in the advisory, fix the weakness, and publish the advisory with the fix.

## In scope

- The server: its routes, the sign-in and its sessions, the database steps.
- The screens: any way a text from a person, a CRM, a people search or an AI step runs as code in a page.
- The connectors in `connectors/` and the contracts in `server/connectors/`.
- Keys: any way a key leaves the environment or the Connections screen, or lands in a file or a log.

## Out of scope

- Outside services behind a connector: report to their owner.
- An installation's own server, network and Postgres settings.
- A copy you changed yourself, unless the weakness is also in this repository.
