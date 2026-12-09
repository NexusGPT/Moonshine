/* The sample CRM adapter: the five functions of docs/CONTRACT.md "CRM adapter", served from
   the sample rows of the `crm_record` table (the seed loads them; every row is sample: true).
   The real CRM adapter will export a factory with the same signature and pass the same contract
   test (tests/contract.test.mjs). It makes no outside call, so the server boots without it.

   Usage:  const crm = createCrmSampleAdapter({ db: ctx.db });
           await crm.listBench({ unit: "Projects unit" });

   `now` is injectable for tests (the 5-minute undo window); it defaults to the clock. */

import { listBench } from "./list-bench.mjs";
import { listPastCandidates } from "./list-past-candidates.mjs";
import { getRecord } from "./get-record.mjs";
import { writeInterviewRecord } from "./write-interview-record.mjs";
import { undoRecord } from "./undo-record.mjs";

export { CrmAdapterError, UNAVAILABLE_WORDS } from "./errors.mjs";

/**
 * @param {{ db: { query: Function, transaction: Function }, now?: () => Date }} options
 * @returns {import('../../../../src/contracts/types.ts').CrmAdapter}
 */
export function createCrmSampleAdapter({ db, now = () => new Date() }) {
  if (!db || typeof db.query !== "function" || typeof db.transaction !== "function") throw new TypeError("createCrmSampleAdapter needs the database object of server/app/db");
  const deps = { db, now };
  return {
    listBench: (args) => listBench(deps, args),
    listPastCandidates: (args) => listPastCandidates(deps, args),
    getRecord: (personId) => getRecord(deps, personId),
    writeInterviewRecord: (args) => writeInterviewRecord(deps, args),
    undoRecord: (recordId) => undoRecord(deps, recordId),
  };
}
