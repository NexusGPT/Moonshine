// The types of the schemas in this folder, one line each. Only the ones some code uses.
import type { z } from "zod";
import type * as C from "./index.ts";

// Records, derived with z.infer.
export type Team = z.infer<typeof C.teamSchema>;
export type Member = z.infer<typeof C.memberSchema>;
export type Criterion = z.infer<typeof C.criterionSchema>;
export type Person = z.infer<typeof C.personSchema>;
export type Decision = z.infer<typeof C.decisionSchema>;
export type PipelineEntry = z.infer<typeof C.pipelineEntrySchema>;
export type Application = z.infer<typeof C.applicationSchema>;
export type Thread = z.infer<typeof C.threadSchema>;
export type Message = z.infer<typeof C.messageSchema>;
export type Connection = z.infer<typeof C.connectionSchema>;
export type ConnectionEvent = z.infer<typeof C.connectionEventSchema>;
export type ScreenChange = z.infer<typeof C.screenChangeSchema>;
export type RuleOfContact = z.infer<typeof C.ruleOfContactSchema>;

// Shared read and wire shapes.
export type JsonValue = z.infer<typeof C.jsonValueSchema>;
export type ApiError = z.infer<typeof C.apiErrorSchema>;
export type ActionName = z.infer<typeof C.actionNameSchema>;
export type ActionInput<N extends ActionName> = z.infer<(typeof C.ACTIONS)[N]["input"]>;
export type CrmPerson = z.infer<typeof C.crmPersonSchema>;
export type CrmAdapterRecord = z.infer<typeof C.crmAdapterRecordSchema>;
export type CrmWriteResult = z.infer<typeof C.crmWriteResultSchema>;

/** The CRM adapter port. The shapes above are derived; this is the function list. */
export type CrmAdapter = {
  listBench(args: { unit: string }): Promise<CrmPerson[]>;
  listPastCandidates(args: { text: string }): Promise<CrmPerson[]>;
  getRecord(personId: string): Promise<CrmAdapterRecord | null>;
  writeInterviewRecord(args: { personId: string; needId: string; notes: string }): Promise<CrmWriteResult>;
  /** Succeeds inside CRM_UNDO_MINUTES of recordedAt; refused after with ApiError code 'refused'. */
  undoRecord(recordId: string): Promise<{ ok: true } | { ok: false; error: ApiError }>;
};
