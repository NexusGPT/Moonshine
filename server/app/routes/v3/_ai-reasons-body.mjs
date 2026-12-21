/* The body of the reasons route (ai-reasons.mjs) and the limits it is read with: its own module, so the route file
   stays under the size limit. The router skips this file (its name starts with "_"). */
import { z } from "zod";

export const REASONS_LIMITS = Object.freeze({
  bodyChars: 200000,
  titleChars: 200,
  criteria: 40,
  nameChars: 120,
  critTextChars: 2000,
  levels: 11,
  levelChars: 300,
  reasons: 500,
  ids: 40,
  newWords: 10,
  newChars: 200,
  reasonChars: 1000,
  texts: 3,
  added: 3,
  addChars: 600,
  whyChars: 300,
  from: 5,
  fromChars: 200,
  minReasons: 3
});

const L = REASONS_LIMITS;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);

const ID_AND_NAME = "each criterion has an id and a name";
const LEVELS_TEXTS = "levels is a short list of texts";
const CRITERIA_LIST = `need.criteria is a list of at most ${L.criteria}`;
const REASONS_LIST = `reasons is a list of 1 to ${L.reasons}`;
const REASON_KIND = 'each reason has kind "yes" or "no"';
/** @param {number} max @param {string} error */
const filledText = (max, error) =>
  z
    .string({ error })
    .max(max, { error })
    .refine(v => v.trim() !== "", { error });
/** @param {string} error */
const idsOf = error => z.array(z.string({ error }).max(80, { error }), { error }).max(L.ids, { error });
const levelText = z.string().max(L.levelChars);

/** The body of the reasons route: the need (its title and criteria) and the reasons given for each choice. */
export const reasonsBodySchema = z
  .unknown()
  .refine(isObj, { error: "the body is an object { need, reasons }", abort: true })
  .refine(b => JSON.stringify(b).length <= L.bodyChars, {
    error: `the body is at most ${L.bodyChars} characters as JSON`,
    abort: true
  })
  .pipe(
    z.looseObject({
      need: z.looseObject(
        {
          title: z.string({ error: `need.title is a text of at most ${L.titleChars} characters` }).max(L.titleChars, {
            error: `need.title is a text of at most ${L.titleChars} characters`
          }),
          criteria: z
            .array(
              z.looseObject(
                {
                  id: filledText(80, ID_AND_NAME),
                  name: filledText(L.nameChars, ID_AND_NAME),
                  kind: z.enum(["must", "nice"], { error: 'each criterion has kind "must" or "nice"' }),
                  text: z
                    .string({ error: `a criterion text is at most ${L.critTextChars} characters` })
                    .max(L.critTextChars, { error: `a criterion text is at most ${L.critTextChars} characters` })
                    .nullish(),
                  levels: z
                    .array(z.union([levelText, z.looseObject({ t: levelText.optional() })], { error: LEVELS_TEXTS }), {
                      error: LEVELS_TEXTS
                    })
                    .max(L.levels, { error: LEVELS_TEXTS })
                    .nullish()
                },
                { error: ID_AND_NAME }
              ),
              { error: CRITERIA_LIST }
            )
            .max(L.criteria, { error: CRITERIA_LIST })
            .refine(c => new Set(c.map(x => x.id)).size === c.length, { error: "two criteria share an id" })
        },
        { error: "need is an object { title, criteria }" }
      ),
      reasons: z
        .array(
          z.looseObject(
            {
              kind: z.enum(["yes", "no"], { error: REASON_KIND }),
              good: idsOf("good is a list of criterion ids").nullish(),
              weak: idsOf("weak is a list of criterion ids").nullish(),
              new: z
                .array(z.string().max(L.newChars), { error: `new is a list of at most ${L.newWords} texts` })
                .max(L.newWords, { error: `new is a list of at most ${L.newWords} texts` })
                .nullish(),
              text: z
                .string({ error: `text is at most ${L.reasonChars} characters` })
                .max(L.reasonChars, { error: `text is at most ${L.reasonChars} characters` })
                .nullish()
            },
            { error: REASON_KIND }
          ),
          { error: REASONS_LIST }
        )
        .min(1, { error: REASONS_LIST })
        .max(L.reasons, { error: REASONS_LIST })
    })
  );
/** @typedef {z.infer<typeof reasonsBodySchema>} ReasonsBody */
