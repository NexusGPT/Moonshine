/* How a copy stands (copy-state.ts), from what the engines' status() answers. No database, no clock: the hour is given.
   Invented figures only.
   Run: node --test server/app/crm-copy/copy-state.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILT_IN, copyStateOf, endedOf, type Run } from "./copy-state.ts";

const NOW = new Date("2026-03-02T09:10:00.000Z");
const FRESH = "2026-03-02T09:09:30.000Z";
const STALE = "2026-03-02T09:08:30.000Z";
const ENDED = "2026-03-02T08:00:00.000Z";

const counts = (read: number, pagesFailed = 0, failed = pagesFailed) => ({
  read,
  written: read,
  failed,
  pagesFailed,
  removed: 0
});
type Lists = { [list: string]: ReturnType<typeof counts> };
/** what the copy through a connector keeps */
const kept = (lists: Lists = {}, more: object = {}) => ({
  engine: "connector",
  connector: "invented",
  objects: { people: counts(0), clients: counts(0), needs: counts(0), ...lists },
  ...more
});
/** what the built-in copy keeps: other lists, no engine and no connector */
const keptBuiltIn = (lists: Lists = {}, more: object = {}) => ({
  objects: { company: counts(5), candidate: counts(0), resource: counts(0), ...lists },
  details: { person: { due: 0, read: 0, failed: 0, workMs: 0 } },
  domains: { read: 0, set: 0 },
  ...more
});
const running = (progress: unknown, heartbeatAt = FRESH): Run => ({
  state: "running",
  endedAt: null,
  heartbeatAt,
  progress
});
const ended = (state: Run["state"], progress: unknown): Run => ({
  state,
  endedAt: ENDED,
  heartbeatAt: ENDED,
  progress
});
const PEOPLE = { people: counts(1240) };

type Case = [what: string, status: { run: Run | null; last: Run | null }, expected: ReturnType<typeof copyStateOf>];
const NONE = { state: "none", people: 0, at: null } as const;
const other = { connector: "another" };

const CASES: Case[] = [
  ["no run", { run: null, last: null }, NONE],
  [
    "runs of another connector only",
    { run: running(kept(PEOPLE, other)), last: ended("done", kept(PEOPLE, other)) },
    NONE
  ],
  ["a run of the built-in copy", { run: null, last: ended("done", keptBuiltIn()) }, NONE],
  ["a run that kept nothing readable", { run: null, last: ended("done", "damaged") }, NONE],
  [
    "running, with a fresh heartbeat",
    { run: running(kept(PEOPLE)), last: null },
    { state: "copying", people: 1240, at: null }
  ],
  [
    "running after a whole one: the figure is this run's",
    { run: running(kept({ people: counts(20) })), last: ended("done", kept(PEOPLE)) },
    { state: "copying", people: 20, at: null }
  ],
  [
    "running, with an old heartbeat",
    { run: running(kept(PEOPLE), STALE), last: null },
    { state: "stopped", people: 1240, at: null }
  ],
  [
    "another connector's run left behind beside a whole one of this CRM",
    { run: running(kept({}, other), STALE), last: ended("done", kept(PEOPLE)) },
    { state: "whole", people: 1240, at: ENDED }
  ],
  [
    "done, every page read",
    { run: null, last: ended("done", kept(PEOPLE)) },
    { state: "whole", people: 1240, at: ENDED }
  ],
  ["done, and nobody was there", { run: null, last: ended("done", kept()) }, { state: "whole", people: 0, at: ENDED }],
  [
    "done, one line refused and every page read",
    { run: null, last: ended("done", kept({ people: counts(1240, 0, 1) })) },
    { state: "whole", people: 1240, at: ENDED }
  ],
  [
    "done, one page of the needs not read",
    { run: null, last: ended("done", kept({ ...PEOPLE, needs: counts(0, 1) }, { lastCode: "unavailable" })) },
    { state: "partial", people: 1240, at: ENDED }
  ],
  [
    "done, with no list kept",
    { run: null, last: ended("done", { ...kept(), objects: {} }) },
    { state: "partial", people: 0, at: ENDED }
  ],
  [
    "failed",
    {
      run: null,
      last: ended("failed", kept({ people: counts(0, 1) }, { lastCode: "unavailable", error: "unavailable" }))
    },
    { state: "stopped", people: 0, at: ENDED }
  ],
  [
    "stopped by someone",
    { run: null, last: ended("stopped", kept(PEOPLE)) },
    { state: "stopped", people: 1240, at: ENDED }
  ],
  ...(["unavailable", "rate-limited", "busy"] as const).map(
    (lastCode): Case => [
      `paused: ${lastCode}`,
      {
        run: null,
        last: ended("stopped", kept(PEOPLE, { lastCode, tries: 4, retryAt: "2026-03-02T09:15:00.000Z" }))
      },
      { state: "waiting", people: 1240, at: ENDED, why: lastCode === "unavailable" ? lastCode : "rate-limited" }
    ]
  ),
  [
    "asked to wait too long: nobody goes on with it",
    { run: null, last: ended("stopped", kept(PEOPLE, { lastCode: "rate-limited", tries: 1 })) },
    { state: "stopped", people: 1240, at: ENDED }
  ],
  [
    "stopped because the CRM has no key",
    { run: null, last: ended("stopped", kept(PEOPLE, { lastCode: "not-connected" })) },
    { state: "stopped", people: 1240, at: ENDED }
  ],
  ...(["done", "failed", "stopped"] as const).map(
    (end): Case => [
      `the key refused, then ${end}`,
      { run: null, last: ended(end, kept({ ...PEOPLE, clients: counts(0, 1) }, { lastCode: "refused" })) },
      { state: "refused", people: 1240, at: ENDED }
    ]
  ),
  [
    "a permission is missing: the key itself was not refused",
    { run: null, last: ended("failed", kept(PEOPLE, { lastCode: "refused", missing: ["deals.read"] })) },
    { state: "refused", people: 1240, at: ENDED, missing: ["deals.read"] }
  ],
  [
    "the group it reads is gone",
    {
      run: null,
      last: ended("failed", kept({}, { error: "group-gone", group: { id: "7", label: "Candidates" } }))
    },
    { state: "group-gone", people: 0, at: ENDED, group: "Candidates" }
  ],
  [
    "a list refused while the next one is read",
    { run: running(kept({ people: counts(0, 1) }, { lastCode: "refused" })), last: null },
    { state: "copying", people: 0, at: null }
  ],
  [
    "a whole one, then a second one stopped",
    { run: null, last: ended("stopped", kept({ people: counts(300) })) },
    { state: "stopped", people: 300, at: ENDED }
  ]
];
for (const [what, status, expected] of CASES)
  test(`${what}: ${expected.state}`, () => {
    assert.deepEqual(copyStateOf(status, "invented", NOW), expected);
  });

const BOTH = { candidate: counts(400), resource: counts(60) };
const BUILT_IN_CASES: Case[] = [
  ["done", { run: null, last: ended("done", keptBuiltIn(BOTH)) }, { state: "whole", people: 460, at: ENDED }],
  [
    "done, one page not read",
    { run: null, last: ended("done", keptBuiltIn({ ...BOTH, company: counts(5, 1) })) },
    { state: "partial", people: 460, at: ENDED }
  ],
  [
    "done, one full record not read",
    { run: null, last: ended("done", keptBuiltIn(BOTH, { details: { person: { failed: 1 } } })) },
    { state: "partial", people: 460, at: ENDED }
  ],
  [
    "stopped at its budget of calls",
    { run: null, last: ended("stopped", keptBuiltIn(BOTH, { error: "budget" })) },
    { state: "stopped", people: 460, at: ENDED }
  ],
  [
    "every call refused",
    { run: null, last: ended("stopped", keptBuiltIn(BOTH, { error: "refused" })) },
    { state: "refused", people: 460, at: ENDED }
  ],
  ["running", { run: running(keptBuiltIn(BOTH)), last: null }, { state: "copying", people: 460, at: null }],
  ["a connector's run", { run: null, last: ended("done", kept(PEOPLE)) }, NONE]
];
for (const [what, status, expected] of BUILT_IN_CASES)
  test(`the built-in copy, ${what}: ${expected.state}`, () => {
    assert.deepEqual(copyStateOf(status, BUILT_IN, NOW), expected);
  });

test("a copy that ended says what it did with each list: a page that was not read is no record that failed", () => {
  const people = { ...counts(248, 1, 3), removed: 2 };
  assert.deepEqual(endedOf(ended("done", kept({ people })), "invented"), {
    at: ENDED,
    state: "partial",
    objects: {
      people: { read: 248, gone: 2, failed: 2, cut: true },
      clients: { read: 0, gone: 0, failed: 0 },
      requests: { read: 0, gone: 0, failed: 0 }
    }
  });
  const refused = endedOf(ended("failed", kept({}, { lastCode: "refused", missing: ["deals.read"] })), "invented");
  assert.deepEqual([refused?.state, refused?.missing], ["refused", ["deals.read"]]);
  const builtIn = endedOf(ended("done", keptBuiltIn(BOTH)), BUILT_IN);
  assert.deepEqual(builtIn?.objects, {
    people: { read: 460, gone: 0, failed: 0 },
    clients: { read: 5, gone: 0, failed: 0 }
  });
  const paused = kept(PEOPLE, { lastCode: "unavailable", retryAt: "2026-03-02T09:15:00.000Z" });
  assert.equal(endedOf(ended("stopped", paused), "invented"), null, "a paused copy goes on");
  assert.equal(endedOf(ended("done", kept(PEOPLE, other)), "invented"), null);
});
