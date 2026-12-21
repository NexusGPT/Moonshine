// Type-level probe: each illegal state below must NOT compile. `pnpm exec tsc -b` fails if one becomes legal
// (the @ts-expect-error line is then unused). Checked by tsc as part of the root tree.
import type {
  Decision,
  PipelineEntry,
  Message,
  ScreenChange,
  ActionInput,
  ConnectionEvent,
  Application
} from "../types.ts";

const base = { id: "d1", needId: "n1", personId: "p1", memberId: "b1", at: "2026-12-03T08:00:00Z", sample: true };

export const keepNoReason: Decision = { ...base, kind: "keep", reason: null };
// @ts-expect-error a Skip carries a reason
export const skipNoReason: Decision = { ...base, kind: "skip", reason: null };

// @ts-expect-error a stage is one of the seven names
export const badStage: PipelineEntry["stage"] = "Hired";

const msg = { id: "m1", connectionId: "c1", threadId: "t1", text: "hi", at: "2026-12-03T08:00:00Z", sample: true };
export const dry: Message = { ...msg, direction: "out", sendMode: "dry run", providerMessageId: null };
// @ts-expect-error a dry-run message has no Unipile id
export const dryWithId: Message = { ...msg, direction: "out", sendMode: "dry run", providerMessageId: "u1" };

// @ts-expect-error a screen change carries the value before
export const noBefore: ScreenChange = {
  id: "s",
  screen: "people",
  what: "x",
  after: 1,
  undone: false,
  kept: false,
  askedBy: "b",
  conversationId: null,
  at: "2026-12-03T08:00:00Z",
  sample: true
};

// @ts-expect-error a send carries the confirm of a person
export const sendNoConfirm: ActionInput<"send-message"> = { draftIds: ["d1"], sendMode: "dry run" };

// @ts-expect-error a test event carries its detail
export const testNoDetail: ConnectionEvent = {
  id: "e",
  connectionId: "c",
  reason: null,
  at: "2026-12-03T08:00:00Z",
  sample: true,
  kind: "test passed",
  detail: null
};

// @ts-expect-error an application row is sample until the real source exists
export const realApplication: Application["sample"] = false;
