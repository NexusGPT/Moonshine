# Journey tests (journeys/specs)

One file per signed journey of docs/JOURNEYS.md: `J<number>.spec.mjs` (for example `J7.spec.mjs` is journey J7). The runner `journeys/run.mjs` reads every `*.spec.mjs` of this folder and of journeys/seams, starts the app on a scratch database, runs the files on the public Playwright test runner and names the step that fails.

## Write one

Copy `journeys/lib/example/example.spec.mjs` to `journeys/specs/J<number>.spec.mjs`.

```
import { test, expect, step } from "../lib/journey.mjs";

test("J7: <the journey's name>", async ({ page, app, ids, plant, repoCopy }) => {
  await step("J7#1", async () => { ... });        // the words are the step's "does" column in docs/JOURNEYS.md
  await step("J7#2", "own words", async () => { ... });   // or give them
});
```

- A step is named `<journey>#<number>`, the id of the last column of docs/JOURNEYS.md. A failing step prints `FAIL J7#2 <words>`, then the journey number, the step number, the file and line, and the assertion.
- Give every `expect` a message that says what must hold: it is printed as the assertion.
- `page` opens the app on its address: `await page.goto("/app/ui/index.html")`. The app runs in the pages' sample mode: there is no signed-in test person yet.
- `ids.next()` gives the next record number of this file's range (journeys/ids.json); `ids.text("need")` gives `need-<number>`. Two files never get the same number.
- `plant` sets a step's starting state on the scratch database before the step: `plant.state(key, document)`, `plant.rows(table, [row])`, `plant.sql(text, params)` to read what is stored, `plant.roster()` for the invented people of sample/roster.json (it fails, naming the missing file, until that file exists).
- `repoCopy()` gives a terminal step a fresh temporary copy of the repository; what the step changes there never reaches the working tree.
- Record data is invented data only, from sample/invented-names.json.

## Run

```
node journeys/run.mjs J7                       one journey
node journeys/run.mjs                          every journey and seam
node journeys/run.mjs journeys/specs/J7.spec.mjs
node journeys/run.mjs --list                   only lists the spec files it would run (no app, no database)
node journeys/run.mjs journeys/lib/example     the worked example
```

Every browser run goes through the shared queue of this Mac. The runner takes its place itself when `JOURNEYS_SLOT_SCRIPT` names the queue script (the script of the lead's tools, `with-slot.sh`); it then runs itself once more inside `bash $JOURNEYS_SLOT_SCRIPT` with `SLOTS=4`. A runner started without that variable says so on its first line and runs at once: do that only on a machine with no queue.

Settings: `DATABASE_URL` or `JOURNEYS_ADMIN_URL` (a database on this machine; used only to create and drop the run's scratch database, named `JOURNEYS_DB_PREFIX` + a time stamp + the process number), `JOURNEYS_PORT`, `JOURNEYS_OUT` (the folder of the run folders: server log, results.json, sql-errors.json, traces), `JOURNEYS_KEEP=1`, `JOURNEYS_CHROMIUM`. The head of journeys/run.mjs lists them all.
