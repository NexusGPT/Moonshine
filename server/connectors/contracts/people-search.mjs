/* The people-search contract: search() and getProfile(); optional cost() and similar().
   What a connector may keep of a raw record is the rawPerson shape below and nothing else: never a gender,
   a birth date or an age (the contract test "private-part" fails when an answer carries one).
   search() takes the values of the seven sections of "Select manually", as public/app/ui/lists.js lists them
   (SECTIONS below); the contract test "section-values" sends one value of each. Guide: docs/connectors/people-search.md. */

import { z } from "zod";
import { id, maybeText, position, language } from "./_shapes.mjs";

export const SECTIONS = Object.freeze(["ind", "func", "level", "csize", "ctype", "loc", "lang"]);

export const rawPerson = z.object({
  id,
  name: z.string().min(1),
  headline: maybeText,
  location: maybeText,
  url: maybeText,
  positions: z.array(position),
  education: z.array(z.object({ school: z.string(), degree: maybeText, field: maybeText }).strict()),
  skills: z.array(z.string()),
  languages: z.array(language),
}).strict();

const sectionValues = z.object(Object.fromEntries(SECTIONS.map((s) => [s, z.array(z.string().min(1)).optional()]))).strict();

export default {
  kind: "people-search",
  functions: {
    search: {
      required: true,
      input: z.object({ sections: sectionValues, keywords: z.string().optional(), page: z.number().int().min(1).optional() }).strict(),
      output: z.object({ people: z.array(rawPerson), total: z.number().int().nullable(), next: z.number().int().nullable() }).strict(),
      example: { sections: {}, keywords: "planner" },
      words: "people for the chosen values of the seven sections and the keywords; next: the next page number or null",
    },
    getProfile: {
      required: true,
      input: z.object({ id }).strict(),
      output: rawPerson,
      from: "search",
      example: async (c) => ({ id: (await c.search({ sections: {}, keywords: "planner" })).people[0].id }),
      missing: { id: "no-such-profile" },
      words: "the full profile of one person found by search(); an unknown id throws ConnectorError not-found",
    },
    cost: {
      required: false,
      input: z.object({ action: z.enum(["search", "profile", "similar"]) }).strict(),
      output: z.object({ amount: z.number().min(0), unit: z.string().min(1) }).strict(),
      example: { action: "profile" },
      words: "optional: what one action costs, in the connector's own unit word (credits, calls)",
    },
    similar: {
      required: false,
      input: z.object({ id }).strict(),
      output: z.object({ people: z.array(rawPerson) }).strict(),
      from: "search",
      example: async (c) => ({ id: (await c.search({ sections: {}, keywords: "planner" })).people[0].id }),
      words: "optional: people similar to one profile",
    },
  },
};
