/* The people-search contract: search() and getProfile(); optional cost(), similar(), searchCriteria() and contact().
   What a connector may keep of a raw record is the rawPerson shape below and nothing else: never a gender,
   a birth date or an age (the contract test "private-part" fails when an answer carries one). Its picture, summary, total
   years, position descriptions and fit are optional: a connector gives them when its service does.
   search() takes the values of the seven sections of "Select manually", as public/app/ui/lists.ts lists them
   (SECTIONS below); the contract test "section-values" sends one value of each (of the
   places, Belgium). A value the service has no filter for ("Africa") is refused with invalid, never dropped.
   searchCriteria() takes a need's criteria themselves (CRITERIA below, as criteriaOf of server/app/routes/v3/people-search.ts
   cleans them); a connector that has it is asked through it for a need's search and a run, one without it through search().
   A page of either is a whole number, or a cursor: a text the connector named as next and gets back as page (the core keeps it
   on the server with a run or a scheduled search, never from a caller, so it must hold all the connector needs to go on, after a
   restart too). A page text the connector never names is refused with invalid, never read as page 1 (the contract test
   "page-text"). A run also gives each page RUN_PARTS; a connector may ignore them.
   Guide: docs/connectors/people-search.md. */

import { z } from "zod";
import { contract, id, maybeText, position, language } from "./_shapes.ts";

export const SECTIONS = Object.freeze(["ind", "func", "level", "csize", "ctype", "loc", "lang"]);

/** The longest texts of the optional parts below (characters), and the most checks of one person. */
export const LIMITS = Object.freeze({
  picture: 2000,
  summary: 5000,
  description: 5000,
  reason: 1000,
  label: 300,
  evidence: 1000,
  checks: 50
});
export const VERDICTS: readonly ["met", "not_met", "not_shown"] = Object.freeze(["met", "not_met", "not_shown"]);
const upTo = (n: number) => z.string().min(1).max(n);
/** One requirement (a must: the search leaves out who misses it) or preference (never leaves anyone out) of the search, judged on the
    profile: label in the service's words; not_met: the profile says otherwise; not_shown: the profile does not say. */
export const fitCheck = z
  .object({
    field: z.enum(["requirement", "preference"]),
    label: upTo(LIMITS.label),
    verdict: z.enum(VERDICTS),
    evidence: upTo(LIMITS.evidence).nullable()
  })
  .strict();
/** What the search itself judged of a person, when it judges: its score of 0 to 100, its one-line reason and its checks. The screens
    show it as the search's own, apart from the app's score; no AI step takes it and the found store does not keep it. */
export const fit = z
  .object({
    score: z.number().min(0).max(100).nullable(),
    reason: upTo(LIMITS.reason).nullable(),
    checks: z.array(fitCheck).max(LIMITS.checks)
  })
  .strict();

export const rawPerson = z
  .object({
    id,
    name: z.string().min(1),
    headline: maybeText,
    location: maybeText,
    url: maybeText,
    /** current: whether the person holds the job today, when the service says it; else a job with no end is a current one */
    positions: z.array(
      position.extend({
        description: upTo(LIMITS.description).nullable().optional(),
        current: z.boolean().optional()
      })
    ),
    education: z.array(z.object({ school: z.string(), degree: maybeText, field: maybeText }).strict()),
    skills: z.array(z.string()),
    languages: z.array(language),
    /** The address of the person's public profile picture, https only: shown on the screens, never kept in the found store and never
      an input of an AI step (server/ai/step.ts refuses a picture field). */
    picture: z
      .string()
      .max(LIMITS.picture)
      .regex(/^https:\/\/[^\s"'<>\\]+$/)
      .optional(),
    summary: upTo(LIMITS.summary).nullable().optional(),
    totalYears: z.number().min(0).max(80).nullable().optional(),
    fit: fit.optional()
  })
  .strict();

const sectionValues = z
  .object(Object.fromEntries(SECTIONS.map(s => [s, z.array(z.string().min(1)).optional()])))
  .strict();

/** A page: a page number, or the cursor a connector named as next. */
const pageIn = z.union([z.number().int().min(1), z.string().min(1).max(200)]);
/** What a run or a scheduled search tells each page. exclude: the ids it holds or was given to leave out (a connector may leave
    them out before it pays for them; a run also leaves them out after). size: the most people the run still takes. */
/* key: the run's own key of this page, made of what its document keeps: the same each time the page is asked until it is read, so a
   connector that pays a page pays it once even when its answer was lost (the same key answers the same paid search) */
const RUN_PARTS = {
  exclude: z.array(id).max(20000).optional(),
  size: z.number().int().min(1).optional(),
  key: z
    .string()
    .min(8)
    .max(255)
    .regex(/^[\x21-\x7e]+$/)
    .optional()
};

const words = z.array(z.string());
/** One field of the criteria's fields: included and left-out values, a range, and the field's own parts. */
const criteriaField = z
  .object({
    inc: words,
    exc: words,
    range: z.tuple([z.number().nullable(), z.number().nullable()]).nullable(),
    when: z.string().optional(),
    employer: z.object({ concept: z.string() }).strict().optional(),
    groups: z.array(words).optional()
  })
  .strict();
/** A need's criteria, as criteriaOf of server/app/routes/v3/people-search.ts cleans them. */
export const CRITERIA = z
  .object({
    titles: words,
    skills: words,
    locations: words,
    companies: words,
    languages: words,
    industries: words,
    keywords: words,
    yearsMin: z.number().int().min(0).nullable(),
    fields: z.record(z.string(), criteriaField).optional()
  })
  .strict();
const pageOut = {
  people: z.array(rawPerson),
  total: z.number().int().nullable(),
  next: pageIn.nullable(),
  search: id.optional()
};
const exampleCriteria = {
  titles: ["Planner"],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};

const spec = contract({
  kind: "people-search",
  functions: {
    search: {
      required: true,
      input: z
        .object({ sections: sectionValues, keywords: z.string().optional(), page: pageIn.optional(), ...RUN_PARTS })
        .strict(),
      output: z.object(pageOut).strict(),
      example: { sections: {}, keywords: "planner" },
      words:
        "people for the chosen values of the seven sections and the keywords; next: the next page (a number, or the connector's own cursor text) or null; exclude and size: what a run tells each page (optional); search: the service's own id of the search that found them, which feedback() names (optional)"
    },
    getProfile: {
      required: true,
      input: z.object({ id }).strict(),
      output: rawPerson,
      from: "search",
      example: async (c: Searches) => ({
        id: (await c.search({ sections: {}, keywords: "planner" })).people[0].id
      }),
      missing: { id: "no-such-profile" },
      words: "the full profile of one person found by search(); an unknown id throws ConnectorError not-found"
    },
    cost: {
      required: false,
      input: z.object({ action: z.enum(["search", "profile", "similar"]) }).strict(),
      output: z.object({ amount: z.number().min(0), unit: z.string().min(1) }).strict(),
      example: { action: "profile" },
      words: "optional: what one action costs, in the connector's own unit word (credits, calls)"
    },
    contact: {
      required: false,
      input: z.object({ id }).strict(),
      output: z
        .object({ email: z.string().min(3).max(320).nullable(), phone: z.string().min(3).max(50).nullable() })
        .strict(),
      from: "search",
      example: async (c: Searches) => ({
        id: (await c.search({ sections: {}, keywords: "planner" })).people[0].id
      }),
      missing: { id: "no-such-profile" },
      words:
        "optional: the e-mail and the phone of one person found by search(), each null when none was found; it is paid, so the core asks it only on a person's own click and keeps the answer, never asking twice; an unknown id throws ConnectorError not-found"
    },
    balance: {
      required: false,
      input: z.object({}).strict(),
      output: z.object({ credits: z.number().min(0) }).strict(),
      example: {},
      words: "optional: the credits the account has left; the asking is free"
    },
    feedback: {
      required: false,
      input: z.object({ search: id, id, fits: z.boolean().nullable() }).strict(),
      output: z.object({ ok: z.literal(true) }).strict(),
      from: "search",
      example: async (c: Searches) => {
        const page = await c.search({ sections: {}, keywords: "planner" });
        return { search: page.search ?? "no-such-search", id: page.people[0].id, fits: true };
      },
      words:
        "optional: whether a person a search returned fits what was looked for (null: taken back), so the pages after it look for more like the ones who do; search: the one the page named; the asking is free"
    },
    similar: {
      required: false,
      input: z
        .object({
          id,
          ...RUN_PARTS,
          place: z.array(z.string().min(1)).optional(),
          languages: z.array(z.string().min(1)).optional()
        })
        .strict(),
      output: z.object({ people: z.array(rawPerson) }).strict(),
      from: "search",
      example: async (c: Searches) => ({
        id: (await c.search({ sections: {}, keywords: "planner" })).people[0].id
      }),
      words:
        'optional: people similar to one profile. A similar run gives each call three optional parts a connector may use or ignore (the run leaves the same people out after the call in any case): exclude, the ids the run has seen or was given to leave out; size, the most people the run still takes; place, the places a person must live in, any one of them, each as written ("Town, Country", a town or a country); languages, the languages a person must speak, any one of them. A connector refuses (invalid) more places than it can ask, never drops them'
    },
    searchCriteria: {
      required: false,
      input: z
        .object({ criteria: CRITERIA, page: pageIn.optional(), notShown: z.boolean().optional(), ...RUN_PARTS })
        .strict(),
      output: z
        .object({
          ...pageOut,
          notSearched: z
            .array(
              z
                .object({
                  id: z.string().min(1),
                  label: z.string().min(1),
                  values: words.optional(),
                  reason: z.string().min(1),
                  approximate: z.boolean().optional()
                })
                .strict()
            )
            .optional(),
          filtered: z.number().int().min(0).optional(),
          leftOutBy: z
            .array(
              z
                .object({
                  label: z.string().min(1),
                  notMet: z.number().int().min(0),
                  notShown: z.number().int().min(0)
                })
                .strict()
            )
            .optional(),
          asksNotShown: z.boolean().optional(),
          leavesOut: z.string().min(1).optional()
        })
        .strict(),
      example: { criteria: exampleCriteria, page: 1 },
      words:
        "optional: people for a need's criteria themselves, by page, as search() answers them; notSearched: the criteria the connector could not use, with why (approximate: true for one it asks only loosely, as words of its text or a nearby value); filtered: the rows of this page its own checks left out; leftOutBy: of these, the people each check left out, as not met (the profile says otherwise) and not shown (the profile does not say), in the recruiter's words (a person who missed two checks counts on both); notShown: true asks also for the people whose profile does not say one of the criteria, after the others, and asksNotShown says the connector can; leavesOut: whom the connector always leaves out, in words"
    }
  }
});
export default spec;

export type RawPerson = z.infer<typeof rawPerson>;
export type Fit = z.infer<typeof fit>;
export type FitCheck = z.infer<typeof fitCheck>;
export type Criteria = z.infer<typeof CRITERIA>;
export type CriteriaField = z.infer<typeof criteriaField>;
export type SearchInput = z.infer<typeof spec.functions.search.input>;
export type SearchPage = z.infer<typeof spec.functions.search.output>;
export type CriteriaInput = z.infer<typeof spec.functions.searchCriteria.input>;
export type CriteriaPage = z.infer<typeof spec.functions.searchCriteria.output>;
export type SimilarInput = z.infer<typeof spec.functions.similar.input>;
/** What an example is built from: the search of the connector the contract runs on. */
export type Searches = { search: (input: SearchInput) => Promise<{ people: { id: string }[]; search?: string }> };

export type PeopleSearchConnector = import("./_shapes.ts").ConnectorOf<typeof spec> & {
  /** true: a place goes to it as the recruiter wrote it. Without it a place must be one of the screens' own list: any other is left out
      of the search, and the screens name it before the search runs (public/app/ui/searches/body.ts listVal). */
  typedPlaces?: boolean;
  /** true: each page of a search counts again the people the pages before it left out, so a run says its largest filtered and leftOutBy.
      Without it a page counts its own, and a run adds them up. */
  recountsLeftOut?: boolean;
  /** true: it searches a broad role ("consultant") through the kind of its employers too (the titles criterion's employer), so the other
      titles the AI adds to that role are not needed. Without it they stay, and nothing says the search was widened. */
  employerKinds?: boolean;
};
