// The types of the schemas in this folder, one line each. A new schema gets its line here.
import type { z } from "zod";
import type * as C from "./index.ts";

// One type per record of docs/DATA-MAP.md (49), derived with z.infer.
export type Team = z.infer<typeof C.teamSchema>;
export type Entity = z.infer<typeof C.entitySchema>;
export type Membership = z.infer<typeof C.membershipSchema>;
export type Member = z.infer<typeof C.memberSchema>;
export type MemberIndustry = z.infer<typeof C.memberIndustrySchema>;
export type Client = z.infer<typeof C.clientSchema>;
export type Need = z.infer<typeof C.needSchema>;
export type Criterion = z.infer<typeof C.criterionSchema>;
export type Person = z.infer<typeof C.personSchema>;
export type Source = z.infer<typeof C.sourceSchema>;
export type Evaluation = z.infer<typeof C.evaluationSchema>;
export type Score = z.infer<typeof C.scoreSchema>;
export type Decision = z.infer<typeof C.decisionSchema>;
export type PairAnswer = z.infer<typeof C.pairAnswerSchema>;
export type FactorLevel = z.infer<typeof C.factorLevelSchema>;
export type Campaign = z.infer<typeof C.campaignSchema>;
export type CampaignMember = z.infer<typeof C.campaignMemberSchema>;
export type CampaignPerson = z.infer<typeof C.campaignPersonSchema>;
export type CampaignRun = z.infer<typeof C.campaignRunSchema>;
export type PipelineEntry = z.infer<typeof C.pipelineEntrySchema>;
export type Application = z.infer<typeof C.applicationSchema>;
export type RuledOut = z.infer<typeof C.ruledOutSchema>;
export type Thread = z.infer<typeof C.threadSchema>;
export type Message = z.infer<typeof C.messageSchema>;
export type ConversationMessage = z.infer<typeof C.conversationMessageSchema>;
export type MessageDraft = z.infer<typeof C.messageDraftSchema>;
export type Template = z.infer<typeof C.templateSchema>;
export type Sequence = z.infer<typeof C.sequenceSchema>;
export type SequenceStep = z.infer<typeof C.sequenceStepSchema>;
export type SequenceEnrolment = z.infer<typeof C.sequenceEnrolmentSchema>;
export type Connection = z.infer<typeof C.connectionSchema>;
export type ConnectionEvent = z.infer<typeof C.connectionEventSchema>;
export type ConnectionTest = z.infer<typeof C.connectionTestSchema>;
export type CrmRecord = z.infer<typeof C.crmRecordSchema>;
export type ChatConversation = z.infer<typeof C.chatConversationSchema>;
export type ChatMessage = z.infer<typeof C.chatMessageSchema>;
export type ChatShare = z.infer<typeof C.chatShareSchema>;
export type ScreenChange = z.infer<typeof C.screenChangeSchema>;
export type DashboardTile = z.infer<typeof C.dashboardTileSchema>;
export type ReviewSession = z.infer<typeof C.reviewSessionSchema>;
export type TeamDecision = z.infer<typeof C.teamDecisionSchema>;
export type Note = z.infer<typeof C.noteSchema>;
export type RuleOfContact = z.infer<typeof C.ruleOfContactSchema>;
export type Preference = z.infer<typeof C.preferenceSchema>;
export type Alert = z.infer<typeof C.alertSchema>;
export type SavedView = z.infer<typeof C.savedViewSchema>;
export type Document = z.infer<typeof C.documentSchema>;
export type PersonMerge = z.infer<typeof C.personMergeSchema>;
export type OnboardingStep = z.infer<typeof C.onboardingStepSchema>;

// Outside the signed data map (data_model_notes).
export type SearchJob = z.infer<typeof C.searchJobSchema>;

// Shared read and wire shapes.
export type PersonOfNeedRow = z.infer<typeof C.personOfNeedRowSchema>;
export type ListState = z.infer<typeof C.listStateSchema>;
export type JsonValue = z.infer<typeof C.jsonValueSchema>;
export type Stage = z.infer<typeof C.stageSchema>;
export type SendMode = z.infer<typeof C.sendModeSchema>;
export type Role = z.infer<typeof C.roleSchema>;
export type Permission = z.infer<typeof C.permissionSchema>;
export type ScreenId = z.infer<typeof C.screenIdSchema>;
export type ApiError = z.infer<typeof C.apiErrorSchema>;
export type ErrorBody = z.infer<typeof C.errorBodySchema>;
export type ErrorCode = ApiError["code"];
export type ScreenReadEnvelope = z.infer<typeof C.screenReadEnvelopeSchema>;
/** The read of one screen once its payload type is known. */
export type ScreenRead<D> = Omit<ScreenReadEnvelope, "data"> & { data: D };
export type ActionName = z.infer<typeof C.actionNameSchema>;
export type ActionInput<N extends ActionName> = z.infer<(typeof C.ACTIONS)[N]["input"]>;
export type ActionResult = z.infer<typeof C.actionResultSchema>;
export type Change = z.infer<typeof C.changeSchema>;
export type SendConfirm = z.infer<typeof C.sendConfirmSchema>;
export type StreamEvent = z.infer<typeof C.streamEventSchema>;
export type StreamEventName = StreamEvent["event"];
export type StreamEventOf<N extends StreamEventName> = Extract<StreamEvent, { event: N }>;
export type TwinIdentity = z.infer<typeof C.twinIdentitySchema>;
export type TwinIdentitiesResponse = z.infer<typeof C.twinIdentitiesResponseSchema>;
export type TwinSignInRequest = z.infer<typeof C.twinSignInRequestSchema>;
export type TwinSignInResponse = z.infer<typeof C.twinSignInResponseSchema>;
export type TwinResetRequest = z.infer<typeof C.twinResetRequestSchema>;
export type TwinResetResponse = z.infer<typeof C.twinResetResponseSchema>;
export type CrmPerson = z.infer<typeof C.crmPersonSchema>;
export type CrmAdapterRecord = z.infer<typeof C.crmAdapterRecordSchema>;
export type CrmWriteResult = z.infer<typeof C.crmWriteResultSchema>;
export type SharedNumberId = keyof typeof C.SHARED_NUMBERS;
export type Factor = z.infer<typeof C.factorSchema>;
export type Mark = z.infer<typeof C.markSchema>;
export type Trait = z.infer<typeof C.traitSchema>;
export type FactorMark = z.infer<typeof C.factorMarkSchema>;

// AI tasks (docs/ai-tasks/task-shapes.md).
export type ReadNeedInput = z.infer<typeof C.readNeedInputSchema>;
export type ReadNeedOutput = z.infer<typeof C.readNeedOutputSchema>;
export type JudgeProfileInput = z.infer<typeof C.judgeProfileInputSchema>;
export type JudgeProfileOutput = z.infer<typeof C.judgeProfileOutputSchema>;

/** The CRM adapter port (contracts_spec.crm_adapter). The shapes above are derived; this is the function list. */
export type CrmAdapter = {
  listBench(args: { unit: string }): Promise<CrmPerson[]>;
  listPastCandidates(args: { text: string }): Promise<CrmPerson[]>;
  getRecord(personId: string): Promise<CrmAdapterRecord | null>;
  writeInterviewRecord(args: { personId: string; needId: string; notes: string }): Promise<CrmWriteResult>;
  /** Succeeds inside CRM_UNDO_MINUTES of recordedAt; refused after with ApiError code 'refused'. */
  undoRecord(recordId: string): Promise<{ ok: true } | { ok: false; error: ApiError }>;
};
