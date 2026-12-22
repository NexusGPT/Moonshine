/* The three actions of the pipeline part. Thin: the route helper parses, the use case writes.
   POST /api/actions/move-pipeline-entry  { entryId, stage, interviewAt? }
   POST /api/actions/write-crm-record   { personId, needId, notes }
   POST /api/actions/undo-crm-record    { recordId } */

import { movePipelineEntry } from "../../usecases/pipeline/move-pipeline-entry.ts";
import { writeCrmRecord } from "../../usecases/pipeline/write-crm-record.ts";
import { undoCrmRecord } from "../../usecases/pipeline/undo-crm-record.ts";
import { actionRoute } from "./_action.ts";

export const routes = [
  actionRoute("move-pipeline-entry", a => movePipelineEntry(a)),
  actionRoute("write-crm-record", a => writeCrmRecord(a)),
  actionRoute("undo-crm-record", a => undoCrmRecord(a))
];
