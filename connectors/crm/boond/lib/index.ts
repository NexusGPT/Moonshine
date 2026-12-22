/* The real CRM adapter: the five functions of docs/CONTRACT.md "CRM adapter" on the firm's CRM tool.
   Same port as the sample adapter (../crm-sample), same contract test (../crm-sample/tests/contract.test.mjs
   with CRM_HARNESS=<this folder>/tests/harness-real.mjs). Every row is sample: false. It stores nothing.

   createCrmAdapter({ execute, now, writes, units, findNeed })
   - execute(action, input): runs ONE action of the CRM tool and resolves to the tool's `result` object
     (JSON:API). Injected: the server builds it on the firm's Nexus client; tests pass a fake. null = not
     wired: every function answers `unavailable` and makes no call.
   - writes: true lets writeInterviewRecord and undoRecord call createAction / deleteAction. Default false:
     they answer `unavailable` and make no call.
   - units: { <unit name>: { perimeterPoles | perimeterBusinessUnits | perimeterAgencies: <CRM id> } }.
   - findNeed(needId): resolves the Moonshine need or null (the write refuses an unknown need).
   Mapping and assumptions: README.md. */

import { listBench } from "./list-bench.ts";
import { listPastCandidates } from "./list-past-candidates.ts";
import { getRecord } from "./get-record.ts";
import { writeInterviewRecord } from "./write-interview-record.ts";
import { undoRecord } from "./undo-record.ts";

export { CrmAdapterError, UNAVAILABLE_WORDS } from "../../sample/lib/errors.ts";
export { decodeRealRecordId } from "./record-id.ts";
export { MAX_ROWS } from "./constants.ts";

export function createCrmAdapter({
  execute = null,
  now = () => new Date(),
  writes = false,
  units = {},
  findNeed
}: {
  execute?: import("./call.ts").Execute;
  now?: () => Date;
  writes?: boolean;
  units?: Record<string, Record<string, number>>;
  findNeed?: (needId: string) => Promise<object | null>;
} = {}): import("../../../../src/contracts/types.ts").CrmAdapter {
  const deps = { execute, now, writes: writes === true, units, findNeed };
  return {
    listBench: args => listBench(deps, args),
    listPastCandidates: args => listPastCandidates(deps, args),
    getRecord: personId => getRecord(deps, personId),
    writeInterviewRecord: args => writeInterviewRecord(deps, args),
    undoRecord: recordId => undoRecord(deps, recordId)
  };
}
