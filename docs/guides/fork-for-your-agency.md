# Fork it for your agency

Keep your agency's copy apart from Moonshine by three things only: its settings file, its logo file and its keys. No code file. An update of Moonshine then touches none of your own files.

## The settings file

`moonshine.settings.yaml`, at the root. The app reads it when it starts: restart to apply. For most parts an administrator can also pick the service on Connections, with no restart: a pick wins over this file, and picking the file's own service forgets it. Sign-in and scheduled jobs are set here only. Another file: `MOONSHINE_SETTINGS=<path> pnpm run up`.

| Part | What you set |
|---|---|
| `product` | `name`; `colour`, `accent` and `chart` (the colour of the charts; unset: `#0078d7`), each `#` and six hex digits; `logo`, a picture file under `brand/` or `public/`, `.svg`, `.png` or `.webp` (unset: the product's own mark) |
| `roles` | the two role names of a team: `recruiter` and `lead` |
| `stages` | the six stages of a person in a need, in order |
| `contact_rules` | the first rules of contact of a new team: days between contacts, open needs per person, contact your own clients' people |
| `connectors` | the connector of each kind (see [write-a-connector.md](write-a-connector.md)) |
| `ai_steps` | the runner of each AI step (see [edit-a-prompt.md](edit-a-prompt.md)) |
| `timer` | how often the scheduled jobs run, in minutes |
| `sending_hours` | when sequences send: `start` and `end`, each "HH:MM" with the start before the end, and `time_zone`, a name of the IANA list such as `America/New_York`. The daily limits, "Weekdays only" and the days on the Sequences screen follow that zone. One zone for the whole installation, not one per person. Unset: 09:00 to 17:00, `Europe/Brussels` |
| `search` | `defaultPlace`: where a people search looks when neither the search nor its need names a place, for example a country, read as a place typed in a search is (one the people search's place list does not hold is not used); empty: everywhere |

The Team screen can change the role names and the rules of contact later; its words win over the file's.

## An example

```yaml
product:
  name: Harbourline Talent
  colour: "#0f6e5c"
roles:
  recruiter: Consultant
  lead: Team lead
```

## Check it

```bash
node server/settings/check.ts
```

It prints `settings: ok`. A wrong value names its setting, for example `product.colour: a colour is # and six hex digits, for example #5b4bdb`.

## Keys

No key goes in the settings file. A key comes from the environment, or an administrator types it on the Connections screen. A key typed there wins over the environment's.

A key typed on Connections is sealed with `APP_KEYS_SECRET` before it is kept. `pnpm run up` makes that secret; with `pnpm start` you set it yourself. Back it up with the database: see "Back up, update, restore" in the [README](../../README.md).

The names to set on the server instead, in `.env` for the containers or `.env.local` for `pnpm start`:

| Connector | On the server |
|---|---|
| `crm/hubspot` | `MOONSHINE_KEY_CRM_HUBSPOT` |
| `crm/salesforce` | `MOONSHINE_KEY_CRM_SALESFORCE` (`<consumer key>\|<consumer secret>`), `MOONSHINE_SALESFORCE_URL` |
| `crm/folio` | `MOONSHINE_KEY_CRM_FOLIO`, `MOONSHINE_FOLIO_URL` |
| the example CRM connector | `CRM_RELAY_API_KEY`, `CRM_RELAY_BASE_URL`, `CRM_TOOL_ID`, `CRM_CREDENTIAL_ID` |
| `people-search/prism` and `messaging/prism` | `APP_PRISM_API_KEY`, one key for both |
| `people-search/pdl` | `APP_PDL_KEY` |
| `people-search/renidly` | `APP_RENIDLY_API_KEY` |
| `people-search/nexus-similar` | `CRM_RELAY_API_KEY`, `CRM_RELAY_BASE_URL`, `APP_LINKDAPI_TOOL_ID`, `APP_LINKDAPI_CREDENTIAL_ID` |
| `messaging/unipile` | `APP_UNIPILE_DSN`, `APP_UNIPILE_API_KEY` |
| `file-reading/address` | `APP_FILE_PARSER_URL`, `APP_FILE_PARSER_TOKEN` |
| `typing-suggestions/ai-autocomplete` | `APP_AUTOCOMPLETE_PUBLIC_KEY`, or `APP_AUTOCOMPLETE_KEY` with `APP_AUTOCOMPLETE_PRODUCT_ID` |
| `company-logos/people-search-lookup` | `NEXUS_API_KEY`, `NEXUS_BASE_URL`, `APP_LINKEDIN_TOOL_ID`, `APP_LINKEDIN_CREDENTIAL_ID` |
| `email/smtp` | `MOONSHINE_KEY_EMAIL_SMTP`, the password; the rest in the settings file ([email](../connectors/email.md)) |
| `ai-steps/direct` | `MOONSHINE_AI_DIRECT_ADDRESS`, `MOONSHINE_AI_DIRECT_KEY`, `MOONSHINE_AI_DIRECT_MODEL` |
| `ai-steps/nexus` | `NEXUS_API_KEY`, `NEXUS_BASE_URL`, and one `NEXUS_TASK_<STEP>` a step |
| `scheduled-jobs/caller` | `SCHEDULE_SECRET` ([scheduled jobs](../connectors/scheduled-jobs.md)) |
