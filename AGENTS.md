# How the code is written

For people and coding agents working in this repository. [CONTRIBUTING.md](CONTRIBUTING.md) says how to propose a change; this file says how the code is written. A rule a machine can check is checked by the public checks, and the check names the rule that failed.

## Commands

```bash
pnpm install
pnpm test                                   # the repository's rules and the short tests, no database
DATABASE_URL=postgres://localhost:5432/postgres pnpm run test:all   # every test file
pnpm run format                             # Biome formats every file
pnpm run lint                               # Biome's lint, against scripts/lint-baseline.json
pnpm run check:types                        # the type check, against scripts/types-baseline.json
pnpm run check:rules                        # the rules below, against scripts/code-rules-baseline.json
pnpm run journeys                           # the click tests
```

## The baselines only shrink

Some rules came in after the code they judge. The findings that were there that day are listed in `scripts/lint-baseline.json`, `scripts/types-baseline.json` and `scripts/code-rules-baseline.json`. A file may hold no more findings than its line allows, and a file not listed must hold none, so new code meets every rule from its first line. When you fix a finding, run the check with `--update`: it writes the lower count and refuses to write a higher one. Never raise a count to make a check pass.

## Types

1. Every file is type-checked: `tsconfig.json` is `strict`, and checks the few JavaScript files too (`checkJs`).
2. No type cast: no `as X` (`as const` is fine) and no JSDoc cast `/** @type {X} */ (value)`. A cast hides a wrong type; fix the type where it comes from.
3. No `any`, and no `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`. `src/contracts/probes/` holds the probes that must not compile, on purpose.
4. `unknown` only where outside data arrives, parsed with zod in the same function.
5. The types in `src/contracts/` are the types the code uses: a route or screen imports the type it answers, so the check sees when the two drift.
6. A stored document has one zod schema, and every read and write goes through it.
7. A route parses its body where it reads it: `const body = await bodyOf(ctx, Body)` (`server/app/routes/_body.ts`), or a contract action's `parseActionInput`. The schema is exported so the screen and the tests use the same one.

## Tests

8. The public checks run every test file. `.github/tests/workflows.test.ts` fails when a test file is outside every check.
9. A bug fix comes with a test that fails before the fix.
10. A database test takes its server from `DATABASE_URL` (`server/app/db/test-server.ts`) and makes its own scratch database.
11. A new screen gets a journey, and `journeys/passing.json` only grows.
12. A document never states a count the code owns; it names the command that counts.

## Structure

13. Biome formats every file and lints it (`biome.json`).
14. A file holds at most 800 lines of code. Comments do not count, so writing a type never costs a line.
15. Screen code uses `import` and `export`, and adds no global on `window`.
16. No synchronous request: an `XMLHttpRequest` opened with `false` freezes the page.
17. HTML goes in through the escaping helper, never as a string written to `innerHTML`, `outerHTML` or `insertAdjacentHTML`.
18. A screen's code loads when the screen opens. A pull request says how much script it adds to or removes from the first load of a page.
19. Dead code is deleted, not commented out or renamed with an underscore.
20. A comment says why, in plain words, with no label from a build round ("empty-states r3", "style C", "J22.3").

## Data

21. One source per figure: a count a screen shows comes from one server function, never a copy the screen works out.
22. An AI verdict never removes a person silently: its reason shows, and a person can bring them back.
23. Sample data is marked (`sample: true`), shown with a banner, removable, and dated from today. A new installation shows no made-up usage figure.
