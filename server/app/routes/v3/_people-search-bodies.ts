/* The request bodies of the people search routes (people-search.ts, people-run.ts), each a zod schema read with bodyOf
   (AGENTS.md rule 7). The router skips this file (its name starts with "_"). The criteria are cleaned by criteriaOf, which
   refuses nothing. */
import { z } from "zod";
import { objectOf } from "../_body.ts";

/** The highest max a run's request may name; people-run.ts exports it. */
export const RUN_MAX_LIMIT = 10000; /* The screens read the same number: window.O01RUNMAX in public/app/ui/screen-search-read.ts */
/** The most people of one full-record request; people-run.ts exports it. */
export const PERSON_IDS_MAX = 50;

const PAGE = "page is a whole number from 1";
/** The body of a search: the criteria (read by criteriaOf) and the page, 1 when absent. */
export const searchBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    page: z
      .int({ error: PAGE })
      .min(1, { error: PAGE })
      .nullish()
      .transform(p => p ?? 1)
  })
);
export type SearchBody = z.infer<typeof searchBodySchema>;

const MAX = `max is the most people this run takes: a whole number from 1 to ${RUN_MAX_LIMIT}`;
/** The body of a run's step: a new run (its criteria, max) or the next page of one (runId); max is null when absent. */
export const runBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    notShown: z.boolean({ error: "notShown is true or false" }).optional(),
    max: z
      .int({ error: MAX })
      .min(1, { error: MAX })
      .max(RUN_MAX_LIMIT, { error: MAX })
      .nullish()
      .transform(m => m ?? null)
  })
);
export type RunBody = z.infer<typeof runBodySchema>;

/** The body of a run's stop: the run, or the click key of the press that started it (its owner is checked against the database). */
export const runStopBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    runId: z.unknown().optional(),
    key: z.string({ error: "key is the click key of the press" }).optional()
  })
);

/** The body of a count: the criteria, read as the search reads them (criteriaOf). */
export const countBodySchema = z.preprocess(objectOf, z.looseObject({ criteria: z.unknown().optional() }));

const IDS = `give id, or ids: 1 to ${PERSON_IDS_MAX} ids of people of the run`;
/** The body of the full profiles of people of a run: one id, or ids (id wins when both are given). */
export const runPeopleBodySchema = z.preprocess(
  b => {
    const o = objectOf(b);
    return { ...o, ids: typeof o.id === "string" ? [o.id] : o.ids };
  },
  z.looseObject({
    ids: z
      .array(z.string({ error: IDS }).min(1, { error: IDS }), { error: IDS })
      .min(1, { error: IDS })
      .max(PERSON_IDS_MAX, { error: IDS })
  })
);

const ONE = "give the id of one person of the run";
/** The body of one person's contact details: the id of one person of the run. */
export const runPersonBodySchema = z.preprocess(
  objectOf,
  z.looseObject({ id: z.string({ error: ONE }).min(1, { error: ONE }) })
);
