// Moonshine contracts: the payload of the team screen and the inputs of its four actions.
import { z } from "zod";
import { idSchema, isoTimeSchema, isoDateSchema, filledTextSchema, roleSchema } from "../base.ts";
import { screenReadSchema } from "../envelopes.ts";

const nullableText = z.string().nullable();
const count = z.number().int().nonnegative();
const nameRef = z.object({ id: idSchema, name: filledTextSchema }).strict();

/** One industry line of a member (record member-industry). */
export const teamIndustrySchema = z.object({ id: idSchema, industry: filledTextSchema, focus: nullableText }).strict();

/** A move set for later: the team the member joins and from which day (signed choice 3: next Monday). */
export const teamMoveSchema = z
  .object({ teamId: idSchema, teamName: filledTextSchema, effectiveFrom: isoDateSchema })
  .strict();

/**
 * This week's standing of one member, computed at read:
 * openNeeds = needs the member owns with status open · interviews = shared number interviews-this-week
 * (pipeline_entry.interviewAt from Monday 00:00 to Sunday 24:00, Brussels time) · interviewTarget =
 * preference.weeklyTargets.interviews (default 5) · underPace = interviews x 5 < target x weekday (Mon 1 .. Fri 5,
 * weekend 5) · repliesWaiting = shared number replies-waiting.
 */
export const teamWeekSchema = z
  .object({
    openNeeds: count,
    interviews: count,
    interviewTarget: count,
    underPace: z.boolean(),
    repliesWaiting: count
  })
  .strict();

/** The accounts of one member: connected lines, all lines, lines not connected (stopped, out of date, not connected). */
export const teamAccountsSchema = z.object({ connected: count, total: count, needRepair: count }).strict();

/**
 * One member of the team. `pending`: added by a partner and never signed in (no preference row and no first
 * sign-in step done or skipped). `lastRemindedAt`: the latest alert of kind remind for this member.
 */
export const teamMemberRowSchema = z
  .object({
    memberId: idSchema,
    name: filledTextSchema,
    unit: nullableText,
    role: roleSchema,
    since: isoDateSchema,
    pending: z.boolean(),
    lastRemindedAt: isoTimeSchema.nullable(),
    moving: teamMoveSchema.nullable(),
    industries: z.array(teamIndustrySchema),
    week: teamWeekSchema,
    accounts: teamAccountsSchema,
    sample: z.boolean(),
    /* GET /api/screens/team: invited is true while the row is an invitation nobody has signed up with; userId is
     the account of an active member; email is the
     account's e-mail (or the invited one); access is "active" (signed up), "invited" (a code that still works, ending at
     inviteEndsAt) or "ended" (the code ran out or was closed). */
    invited: z.boolean().optional(),
    email: z.string().nullable().optional(),
    userId: z.string().nullable().optional(),
    access: z.enum(["active", "invited", "ended"]).optional(),
    inviteEndsAt: isoTimeSchema.nullable().optional()
  })
  .strict();

/** The team a screen shows: name, entity, partner (or none). */
export const teamHeadSchema = z
  .object({
    id: idSchema,
    name: filledTextSchema,
    entity: nameRef,
    partner: nameRef.nullable(),
    sample: z.boolean()
  })
  .strict();

/** Who reads: `canEdit` is true only for the partner role reading their own team. */
export const teamViewerSchema = z
  .object({
    memberId: idSchema,
    role: roleSchema,
    teamId: idSchema,
    unit: nullableText,
    canEdit: z.boolean()
  })
  .strict();

/** GET /api/screens/team (?t=<team id> reads another team, read only). */
export const teamPayloadSchema = z
  .object({
    viewer: teamViewerSchema,
    team: teamHeadSchema,
    members: z.array(teamMemberRowSchema),
    totals: z
      .object({ members: count, pending: count, interviews: count, interviewTarget: count, openNeeds: count })
      .strict()
  })
  .strict();
export const teamReadSchema = screenReadSchema(teamPayloadSchema);

// ---- The actions of the team ----

/** POST /api/actions/add-member (partner, edit-team): a member added to the partner's team, pending until first sign-in.
    Exactly one of: nexusIdentity (a copy hosted on Nexus) or email (a local installation: the pending invitation). */
export const addMemberInputSchema = z
  .object({
    name: filledTextSchema,
    nexusIdentity: filledTextSchema.optional(),
    email: z.string().trim().email().optional(),
    teamId: idSchema,
    industries: z.array(filledTextSchema).max(10),
    role: roleSchema.optional() /* the role in the team: "member" (the default) or "partner" (a team lead) */
  })
  .strict()
  .refine(v => (v.nexusIdentity === undefined) !== (v.email === undefined), {
    message: "give exactly one of nexusIdentity or email",
    path: ["email"]
  });

/** POST /api/actions/withdraw-invitation (partner, edit-team; hardening, 9 December 2026): a pending invitation of the
    partner's own team withdrawn; its code no longer works. */
export const withdrawInvitationInputSchema = z.object({ memberId: idSchema }).strict();

/** POST /api/actions/remove-member (partner, edit-team; hardening): a signed-up member of the partner's own team removed;
    their sessions end at once, their records stay. The last administrator cannot be removed. */
export const removeMemberInputSchema = z.object({ memberId: idSchema }).strict();

/** POST /api/actions/change-role (partner, edit-team): a member of the partner's own team becomes a team lead ("partner")
    or a recruiter ("member"). The last team lead of a team keeps the role. */
export const changeRoleInputSchema = z.object({ memberId: idSchema, role: roleSchema }).strict();

/** The team's own actions, by name. */
export const TEAM_LANE_ACTIONS = {
  "add-member": {
    record: "member",
    screens: ["team", "member"],
    undoable: true,
    permission: "edit-team",
    input: addMemberInputSchema
  },
  "withdraw-invitation": {
    record: "member",
    screens: ["team", "member"],
    undoable: false,
    permission: "edit-team",
    input: withdrawInvitationInputSchema
  },
  "remove-member": {
    record: "member",
    screens: ["team", "member"],
    undoable: false,
    permission: "edit-team",
    input: removeMemberInputSchema
  },
  "change-role": {
    record: "membership",
    screens: ["team", "member"],
    undoable: false,
    permission: "edit-team",
    input: changeRoleInputSchema
  }
} as const;
