# Seam tests (journeys/seams)

A seam test checks a place where two parts meet (the CRM connector door, an AI step's runner, the settings file) through the running app, not a whole journey. The runner `journeys/run.mjs` reads every `*.spec.mjs` of this folder and of journeys/specs with the same fixtures: `page`, `app`, `ids`, `plant`, `repoCopy` (see journeys/specs/README.md).

- Name the file after the seam: `crm-door.spec.mjs`.
- Give it a range of record numbers: add `"crm-door": { "from": 2000000, "to": 2009999 }` under `"seams"` in journeys/ids.json, above every earlier range (ranges never overlap), then run `node journeys/lib/ids-check.mjs`: it must print `0 duplicates`.
- Name each step `<seam>#<number>` with its own words: `await step("crm-door#1", "reads one person through the door", async () => {...})`.
- Run: `node journeys/run.mjs journeys/seams/crm-door.spec.mjs`, in the browser queue as journeys/specs/README.md says.
