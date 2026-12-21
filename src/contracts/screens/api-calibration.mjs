// Screen payloads of the api lane api-calibration: `calibration` (the pair questions) and
// `calibration-results` (what counts, who moves). Built from the shared schemas; owned by this lane.
// GET /api/screens/calibration?needId=<id> and /calibration-results?needId=<id>; with no needId,
// the caller's latest open need.
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  factorSchema,
  LEVELS,
  LEVEL_SETTERS,
  PAIR_PICKS,
  CRITERION_PRIORITIES,
  personSchema,
  markSchema,
  factorMarkSchema,
  screenReadSchema
} from "../index.mjs";

/** The need the screen calibrates. `clientName` is the client's name, or null when the need has no client. */
export const calibrationNeedSchema = z
  .object({ id: idSchema, ownerMemberId: idSchema, clientName: z.string().nullable() })
  .strict();

/** A criterion of the need, as the screens tag factors and must-haves with it. */
export const calibrationCriterionSchema = z
  .object({
    id: idSchema,
    text: z.string(),
    priority: z.enum(CRITERION_PRIORITIES),
    factor: factorSchema.nullable()
  })
  .strict();

/**
 * One person shown in a pair: the profile facts, the person's marks on each criterion (the must-haves are
 * the criteria with priority must-have) and the 8 factor marks with their basis line, in the order of FACTORS.
 */
export const calibrationPersonSchema = z
  .object({
    person: personSchema
      .pick({
        id: true,
        firstName: true,
        lastName: true,
        headline: true,
        location: true,
        languages: true,
        experiences: true,
        education: true
      })
      .strict(),
    marks: z.array(markSchema),
    factorMarks: z.array(factorMarkSchema)
  })
  .strict();

/** One question of the round: its number, the two people, the pick (null = the current question), and whether an `unsure` added it. */
export const calibrationPairSchema = z
  .object({
    number: z.number().int().positive(),
    personAId: idSchema,
    personBId: idSchema,
    pick: z.enum(PAIR_PICKS).nullable(),
    extra: z.boolean()
  })
  .strict();

/** One factor's level now. `setBy` null = no level row yet (the ranking then counts it as Important). */
export const calibrationLevelSchema = z
  .object({
    factor: factorSchema,
    importance: z.enum(LEVELS),
    setBy: z.enum(LEVEL_SETTERS).nullable()
  })
  .strict();

/** How many usable answers the fitted model agrees with; null when there is no fit. */
export const calibrationAgreementSchema = z
  .object({ agrees: z.number().int().nonnegative(), of: z.number().int().nonnegative() })
  .strict();

/**
 * `calibration`. state: `few` (under `peopleNeeded` people: "Find more people first"), `question` (the current
 * pair waits), `done` (the round is answered: the levels are fitted; the drawing's "Calibrated before").
 * counter = "Question <number> of <total>" (each `unsure` adds one question); progress = "<answered> of <needed> answered".
 */
export const calibrationPayloadSchema = z
  .object({
    need: calibrationNeedSchema,
    state: z.enum(["few", "question", "done"]),
    peopleCount: z.number().int().nonnegative(),
    peopleNeeded: z.number().int().positive(),
    counter: z.object({ number: z.number().int().nonnegative(), total: z.number().int().nonnegative() }).strict(),
    progress: z.object({ answered: z.number().int().nonnegative(), needed: z.number().int().nonnegative() }).strict(),
    unsureCount: z.number().int().nonnegative(),
    current: z.object({ personAId: idSchema, personBId: idSchema }).strict().nullable(),
    pairs: z.array(calibrationPairSchema),
    people: z.array(calibrationPersonSchema),
    criteria: z.array(calibrationCriterionSchema),
    levels: z.array(calibrationLevelSchema),
    agreement: calibrationAgreementSchema.nullable(),
    /** true when the need has too few people and the round uses practice profiles Moonshine wrote from the need (never stored people). */
    practice: z.boolean().optional(),
    /** How many practice profiles Moonshine wrote for the round (0 with no practice round). */
    practiceCount: z.number().int().nonnegative().optional(),
    lastAnswerAt: isoTimeSchema.nullable()
  })
  .strict();
export const calibrationReadSchema = screenReadSchema(calibrationPayloadSchema);

/**
 * One factor of `calibration-results`: the level now and who set it, the level the answers give it
 * (`answersSaid`, null with no fit or no answer that separates it), its share of what decided the picks
 * (0 to 100, the fitted weights summed to 100; 0 with no fit), and the criteria of the need on that factor.
 */
export const calibrationFactorSchema = calibrationLevelSchema
  .extend({
    answersSaid: z.enum(LEVELS).nullable(),
    share: z.number().int().min(0).max(100),
    informed: z.boolean(),
    criteria: z.array(calibrationCriterionSchema)
  })
  .strict();

/** A row of "Who moves": rank now, rank before any calibration (the order with no level), score, marks. */
export const calibrationMoveSchema = z
  .object({
    person: personSchema.pick({ id: true, firstName: true, lastName: true, headline: true }).strict(),
    rank: z.number().int().positive(),
    was: z.number().int().positive(),
    score: z.number().min(0).max(100).nullable(),
    marks: z.array(markSchema)
  })
  .strict();

/** `calibration-results`. fit: `fitted`, `not-enough-answers` (under 4 usable answers) or `no-signal`. */
export const calibrationResultsPayloadSchema = z
  .object({
    need: calibrationNeedSchema,
    fit: z.enum(["fitted", "not-enough-answers", "no-signal"]),
    agreement: calibrationAgreementSchema.nullable(),
    readDifferently: z.array(z.object({ personAId: idSchema, personBId: idSchema, pick: z.enum(["a", "b"]) }).strict()),
    factors: z.array(calibrationFactorSchema).length(8),
    moves: z.array(calibrationMoveSchema),
    movedCount: z.number().int().nonnegative(),
    peopleCount: z.number().int().nonnegative(),
    calibratedAt: isoTimeSchema.nullable()
  })
  .strict();
export const calibrationResultsReadSchema = screenReadSchema(calibrationResultsPayloadSchema);
