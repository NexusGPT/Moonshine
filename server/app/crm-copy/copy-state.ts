/* How the copy of a CRM stands, in one word: the one judge every screen reads (GET /api/v3/crm-sync and GET /api/v3/setup).

   The end of a run is not enough to say it: an engine ends a copy as "done" although a page could not be read, so the pages of
   each list are looked at. Pure: it takes what an engine's status() answers, and the hour. */

import { z } from "zod";
import type { CopyEnded, CopyState } from "../../../src/contracts/setup.ts";
import { GROUP_GONE, STALE_HEARTBEAT_SECONDS } from "./contract-copy.ts";
import type { SyncRunRow } from "./schema.ts";

export type Run = Pick<SyncRunRow, "state" | "endedAt" | "heartbeatAt" | "progress">;

/** The name asked for the built-in copy (run.ts), whose runs name no connector. */
export const BUILT_IN = "";
/** The lists that hold people: the first of a connector's copy, the two others of the built-in one. */
const PEOPLE = ["people", "candidate", "resource"];
/** Each list as the screens name it, and the names the two engines keep it under. */
const LISTS = [
  ["people", PEOPLE],
  ["clients", ["clients", "company"]],
  ["requests", ["needs", "opportunity"]]
] as const;

const figure = z.number().default(0);
/** What is read of a run's progress, of either engine (contract-copy.ts and run-state.ts, Progress). */
const progressSchema = z.object({
  connector: z.string().default(BUILT_IN),
  objects: z
    .record(z.string(), z.object({ read: figure, failed: figure, pagesFailed: figure, removed: figure }))
    .default({}),
  details: z.record(z.string(), z.object({ failed: figure })).default({}),
  lastCode: z.string().optional(),
  error: z.string().optional(),
  retryAt: z.string().optional(),
  missing: z.array(z.string()).nonempty().optional().catch(undefined),
  group: z.object({ label: z.string() }).nullish().catch(undefined)
});
type Kept = z.infer<typeof progressSchema>;

/** Whether everything was read. A connector's copy counts a line it could not use as failed too, and that is no missing page;
    the built-in one counts there what it could not fetch. */
function readWhole({ connector, objects, details }: Kept) {
  const lists = Object.values(objects);
  if (!lists.length || lists.some(l => l.pagesFailed > 0)) return false;
  return connector !== BUILT_IN || ![...lists, ...Object.values(details)].some(l => l.failed > 0);
}

/**
 * The state of the copy of one connector, from the run now and the last one that ended. A run of another connector says nothing
 * about this one, and neither does a run whose progress cannot be read.
 */
export function copyStateOf(
  { run, last }: { run: Run | null; last: Run | null },
  connector: string,
  now: Date
): CopyState {
  for (const r of [run, last]) {
    const kept = progressSchema.safeParse(r?.progress);
    if (!r || !kept.success || kept.data.connector !== connector) continue;
    const people = PEOPLE.reduce((n, list) => n + (kept.data.objects[list]?.read ?? 0), 0);
    const state = stateOf(r, kept.data, now);
    return { state, people, at: r.endedAt, ...factsOf(state, kept.data) };
  }
  return { state: "none", people: 0, at: null };
}

/** A run that ended, for the History; null for one that goes on by itself, or that says nothing of this connector. */
export function endedOf(run: Run, connector: string): CopyEnded | null {
  const { state, missing } = copyStateOf({ run: null, last: run }, connector, new Date()),
    kept = progressSchema.safeParse(run.progress);
  if (!kept.success || !run.endedAt || state === "none" || state === "waiting") return null;
  const objects: CopyEnded["objects"] = {};
  for (const [list, names] of LISTS) {
    const all = names.flatMap(name => kept.data.objects[name] ?? []),
      sum = (of: "read" | "removed" | "failed" | "pagesFailed") => all.reduce((n, o) => n + o[of], 0),
      cut = sum("pagesFailed");
    /* a page that was not read counts one failed too, and that is no record */
    if (all.length)
      objects[list] = {
        read: sum("read"),
        gone: sum("removed"),
        failed: Math.max(0, sum("failed") - cut),
        ...(cut ? { cut: true } : {})
      };
  }
  return { at: run.endedAt, state, ...(missing ? { missing } : {}), objects };
}

/** The copy, seen with the last test of the CRM's key: a key that passed one since the copy was refused works, and the copy only
    stopped. A run keeps what it was told, so nothing else would clear it before the next copy. A permission that was missing stays
    said until then: a test does not read every list a copy does, so one that passes proves nothing of it. */
export const sinceTest = (copy: CopyState, testedAt: string | null | undefined): CopyState =>
  copy.state === "refused" && !copy.missing && Date.parse(testedAt ?? "") > Date.parse(copy.at ?? "")
    ? { ...copy, state: "stopped" }
    : copy;

/** The names of the CRM's groups are for who chooses one: a member reads the copy without them. */
export const copyForMember = (copy: CopyState): CopyState => (copy.group ? { ...copy, group: undefined } : copy);

/** A busy CRM asks to wait too. */
const whyOf = ({ lastCode }: Kept) => (lastCode === "unavailable" ? "unavailable" : "rate-limited");
/** What a state says beside its word. */
function factsOf(state: CopyState["state"], kept: Kept): Partial<CopyState> {
  if (state === "waiting") return { why: whyOf(kept) };
  if (state === "refused" && kept.missing) return { missing: kept.missing };
  if (state === "group-gone" && kept.group) return { group: kept.group.label };
  return {};
}
function stateOf(run: Run, kept: Kept, now: Date): CopyState["state"] {
  const alive = now.getTime() - Date.parse(run.heartbeatAt) <= STALE_HEARTBEAT_SECONDS * 1000;
  if (run.state === "running" && alive) return "copying";
  if (kept.error === GROUP_GONE) return GROUP_GONE;
  if ((kept.lastCode ?? kept.error) === "refused") return "refused";
  if (run.state === "stopped" && kept.retryAt) return "waiting";
  if (run.state !== "done") return "stopped";
  return readWhole(kept) ? "whole" : "partial";
}
