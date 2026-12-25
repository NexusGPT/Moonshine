# The E-mail connector (kind `email`)

An E-mail connector is the folder `connectors/email/<name>/`, chosen in `moonshine.settings.yaml` under `connectors:` (`email: <name>`). Its contract is `server/connectors/contracts/email.ts` (zod shapes); this guide is written from it.

send() sends one e-mail of plain text and answers its id. The app uses it for one thing: an invitation's one-time code goes to the invited address (`server/app/usecases/team/add-member.ts`).

The kind is off by default. `email: off` (also what a settings file without the line gets) sends nothing: an invitation's code is shown once on the Team screen and the team lead hands it over, as before the kind existed.

## The connectors in this repository

- `off`: sends no e-mail. send() throws `not-connected`; connect.test() answers connected. No key.
- `smtp`: sends through a mail server, over TLS at once (port 465) or STARTTLS (any other port), signed in with a user and a password. It sends with `nodemailer`, and checks the server's certificate. Its Connect window asks who the email is with, then only what is needed:

  ![The three steps: pick the provider, type the address and the app password, send a test email](../assets/connectors/email-window.png)

  - Gmail: the address and an app password. Google makes one only for an account with 2-step verification, and an organization can block them.
  - Microsoft 365: the address and the password. Microsoft refuses them until an administrator turns on Authenticated SMTP for the mailbox. [Microsoft turns off sign-in with a password](https://techcommunity.microsoft.com/blog/exchange/updated-exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835) for sending in January 2027; an administrator can turn it back on until a last date Microsoft tells in the second half of 2027. This connector has no other way to sign in to Microsoft.
  - Another provider: the address, the password, the server, the port, and the user when it is not the address.

  They are kept sealed together. Once connected, "Send me a test email" (`connect["send-test"]`) sends one e-mail from that address to itself.

  On a server set up without the screen, the password goes in `MOONSHINE_KEY_EMAIL_SMTP` and the rest under `connector_settings:` of the settings file:

  ```yaml
  connector_settings:
    email:
      smtp:
        host: mail.example.com      # the mail server
        port: 587                   # 465: TLS at once; 587 (or another): STARTTLS
        from: team@example.com      # the address the e-mails come from
        # user: the user of the sign-in (unset: the from address)
        # security: tls or starttls (unset: tls on port 465, starttls on any other)
  ```

  What is typed on Connections wins over both. The password never goes in the settings file.

  The invitation e-mail gives the app's own address: `BETTER_AUTH_URL`, else this machine and the server's port. Set `BETTER_AUTH_URL` when people sign in from another address.

## The folder

- `index.ts` (or `index.mjs`): its default export is the connector object, or a function `create({ settings, own, env, key })` that answers it (`own`: the connector's settings of `connector_settings.email.<name>`; `key`: the key typed on Connections, else the environment's). The object has `label` (the words the screens show), `connect.test({ key? })` (answers `{ state: "connected", account? }` or `{ state: "failed", reason }`; `account`, here the sender's address, is what the row on Connections shows after "Connected as") and the function below.
- `connect-window.js`: the Connect window this connector draws (docs/connectors/connect-window.md).
- A key is never in the folder or in the settings file: it comes from the environment or the Connections screen.

## The function

### send()

send one e-mail of plain text; answers its id; not-connected when the connector is off or has no password.

- input: `{ to: an e-mail address, subject: one line of text, text: text }`
- answer: `{ id: text }`

What a connector never does: answer, keep or log the address, the subject or the text. Its answer is the id only. Its errors say which step failed (the sign-in, the recipient) and the server's code, never to whom. An invitation e-mail holds a one-time code: a log line with the text would hand the code to whoever reads the log.

## Errors

A function throws `ConnectorError(code)` (`server/connectors/errors.ts`) with one of these codes:

- `not-connected`: the connector is off, or has no password or no settings yet: open Connections
- `refused`: the mail server refused the sign-in, the sender or the recipient (a 5xx answer), or its certificate is not trusted
- `unavailable`: the mail server did not answer, closed the connection or answered 4xx
- `rate-limited`: the mail server asks to wait before the next e-mail
- `invalid`: the input does not have the contract's shape (an address with a line break, a subject of two lines)

When send() throws, the invitation is still made: the Team screen says the e-mail could not be sent and shows the code once, to be handed over.

## Write another e-mail connector

1. Copy the fixture `server/connectors/fixtures/email/` (the smallest connector that passes) to `connectors/email/<name>/`.
2. Write send(): check the input with the contract's own shape (`contract.functions.send.input.safeParse`), send, and answer `{ id }`. Throw `not-connected` while it has no key.
3. Write connect.test({ key? }): sign in with the key typed (else the one kept) and answer `connected`, or `failed` with the reason in words.
4. Write its Connect window from the kit (its boxes and a Connect button are enough; see `connectors/email/smtp/connect-window.js`).
5. Test it against a stand-in on 127.0.0.1, never a real service: `connectors/email/smtp/stand-in.ts` is a small mail server for that, and `connectors/email/smtp/smtp.test.ts` shows a guard that refuses any other host.

## Prove it

`pnpm run test:connector email <name>` prints one line per test, then `all pass` and the settings line to set. A connector with no key (off, or smtp before its password) answers `not-connected` to the contract run's send(): that line fails by design, and every other line passes. `node --test server/connectors/contract-tests/email.test.ts` runs the kind's tests on the fixture and on the planted connector `server/connectors/fixtures/planted/email-wrong-shape/`.
